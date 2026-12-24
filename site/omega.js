import { createAtmosphericVolume } from "./atmospheric_volume.js?v=194";
const N = 201 * 277,
  LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100, 50];
export function decodeWindHeightOmega(buf) {
  if (buf.byteLength !== N * 8) throw Error("Longitud viento incompatible");
  const d = new DataView(buf),
    out = new Int16Array(2 * N);
  for (let row = 2 * 201; row < 4 * 201; row++) {
    let q = 0;
    for (let x = 0; x < 277; x++) {
      q = (q + d.getUint16((row * 277 + x) * 2, true)) & 65535;
      out[(row - 402) * 277 + x] = q;
    }
  }
  return out;
}
export function interpolateOmega(parts) {
  const out = new Int16Array(45 * N);
  out.fill(-32768);
  for (let l = 1; l < parts.length; l++) {
    const a = parts[l - 1],
      b = parts[l];
    for (let i = 0; i < N; i++) {
      const h0 = a[i],
        h1 = b[i],
        w0 = a[N + i],
        w1 = b[N + i];
      if (h0 === -32768 || h1 === -32768 || w0 === -32768 || w1 === -32768 || h1 <= h0) continue;
      for (let z = Math.max(0, Math.ceil(h0 / 500)); z <= Math.min(44, Math.floor(h1 / 500)); z++)
        out[z * N + i] = Math.round(w0 + ((w1 - w0) * (z * 500 - h0)) / (h1 - h0));
    }
  }
  return out;
}
export function createOmega(T, get, scene) {
  const cache = new Map();
  async function load(model, t) {
    const root = `site/assets/${model}/wind/`,
      m = await get(root + "meta.json?v=71", true);
    if (
      m.format_version !== 5 ||
      m.encoding !== "delta-row-u16-gzip" ||
      m.shape.join() !== "201,277" ||
      m.levels.join() !== LEVELS.join() ||
      m.components.join() !== "ugrdprs,vgrdprs,hgtprs,vvelprs" ||
      m.scales.join() !== "0.1,0.1,1,0.01" ||
      m.missing_value !== -32768 ||
      m.frames.length !== m.times.length ||
      t < 0 ||
      t >= m.frames.length
    )
      throw Error("Metadatos omega incompatibles");
    function one(k) {
      const key = model + ":" + m.forecast_date + ":" + k;
      if (cache.has(key)) return cache.get(key);
      const p = (async () => {
        const parts = [];
        for (let j = 0; j < LEVELS.length; j += 4) {
          parts.push(
            ...(await Promise.all(
              LEVELS.slice(j, j + 4).map((l) =>
                get(root + "pressure/" + l + "_" + m.frames[k] + "?v=71").then(
                  decodeWindHeightOmega,
                ),
              ),
            )),
          );
        }
        return interpolateOmega(parts);
      })();
      cache.set(key, p);
      p.catch(() => {
        if (cache.get(key) === p) cache.delete(key);
      });
      while (cache.size > 3) cache.delete(cache.keys().next().value);
      return p;
    }
    const [a, b] = await Promise.all([one(t), one(Math.min(t + 1, m.frames.length - 1))]);
    return { m, a, b };
  }
  return createAtmosphericVolume(T, scene, load, { prefix: "omega", scale: 0.01, colorMax: 0.5 });
}
