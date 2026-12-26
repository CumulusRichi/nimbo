import { scalarLoader } from "./data.js?v=194";
import { contours, lineLayer, contourLabels } from "./contours.js?v=194";

const NX = 277,
  NY = 201,
  N = NX * NY,
  NZ = 45;
const LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100, 50];

function tempColor(v) {
  const mix = (a, b, f) => a.map((x, i) => x + (b[i] - x) * Math.max(0, Math.min(1, f)));
  if (v < -40) return mix([0.28, 0.15, 0.56], [0.22, 0.48, 0.83], (v + 90) / 50);
  if (v < 0) return mix([0.22, 0.48, 0.83], [0.65, 0.88, 0.95], (v + 40) / 40);
  if (v < 20) return mix([0.65, 0.88, 0.95], [0.98, 0.87, 0.49], v / 20);
  return mix([0.98, 0.87, 0.49], [0.72, 0.08, 0.2], (v - 20) / 30);
}

export function createTemperaturePressure(T, get, scene) {
  const loadTemperature = scalarLoader(get, "temperature_volume", [NZ, NY, NX]);
  const lines = lineLayer(T, scene);
  const labels = contourLabels(T, scene, (v) => v + "°", { thermal: true });
  let o = null;

  async function loadHeight(model, m, level, t) {
    const url = `site/assets/${model}/wind/pressure/${level}_${m.frames[t]}?v=71`;
    const buf = await get(url);

    if (buf.byteLength !== 4 * N * 2) throw Error("Longitud de geopotencial incorrecta");

    const src = new DataView(buf);
    const out = new Float32Array(N);

    // Tercer componente: altura geopotencial.
    for (let y = 0; y < NY; y++) {
      let q = 0;
      for (let x = 0; x < NX; x++) {
        const i = y * NX + x;
        q = (q + src.getUint16(2 * (2 * N + i), true)) & 65535;
        const h = q >= 32768 ? q - 65536 : q;
        out[i] = h === m.missing_value ? NaN : h * m.scales[2];
      }
    }
    return out;
  }

  function reconstruct(volume, heights) {
    const values = new Float32Array(N);
    values.fill(NaN);

    for (let i = 0; i < N; i++) {
      const h = heights[i];

      if (!Number.isFinite(h) || h < 0 || h > 22000) continue;

      const z = h / 500;
      const lo = Math.floor(z),
        hi = Math.min(lo + 1, NZ - 1);
      const f = z - lo;

      const a = volume[lo * N + i];
      const b = volume[hi * N + i];

      if (a === -32768) continue;
      if (f > 0 && b === -32768) continue;

      values[i] = (f === 0 ? a : a + (b - a) * f) * 0.1;
    }

    return values;
  }

  async function load(model, t, level) {
    level = Number(level);

    if (!LEVELS.includes(level)) throw Error("Nivel térmico inválido");

    const [p, m] = await Promise.all([
      loadTemperature(model, t),
      get(`site/assets/${model}/wind/meta.json?v=71`, true),
    ]);

    if (
      m.format_version !== 5 ||
      m.encoding !== "delta-row-u16-gzip" ||
      m.shape.join() !== "201,277" ||
      m.components.join() !== "ugrdprs,vgrdprs,hgtprs,vvelprs" ||
      m.scales[2] !== 1 ||
      m.missing_value !== -32768 ||
      m.forecast_date !== p.m.forecast_date ||
      m.times.join() !== p.m.times.join()
    ) {
      throw Error("Geopotencial y temperatura incompatibles");
    }

    const next = Math.min(t + 1, m.frames.length - 1);

    const [ha, hb] = await Promise.all([
      loadHeight(model, m, level, t),
      loadHeight(model, m, level, next),
    ]);

    return {
      m: p.m,
      level,
      ha,
      hb,
      a: reconstruct(p.a, ha),
      b: reconstruct(p.b, hb),
    };
  }

  function show(p) {
    if (!p) {
      lines.clear();
      labels.hide();
      if (o) {
        scene.remove(o.mesh);
        o.mesh.geometry.dispose();
        o.mesh.material.dispose();
        o = null;
      }
      return;
    }

    if (o) {
      o.p = p;
      o.key = "";
      return;
    }

    const g = new T.BufferGeometry();
    const xyz = new Float32Array(N * 3);
    const rgb = new Float32Array(N * 3);

    for (let y = 0; y < NY; y++) {
      for (let x = 0; x < NX; x++) {
        const i = y * NX + x;
        xyz[3 * i] = -69 + x * 0.5;
        xyz[3 * i + 2] = 50 - y * 0.5;
      }
    }

    g.setAttribute("position", new T.BufferAttribute(xyz, 3));
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    g.setIndex(new T.BufferAttribute(new Uint32Array((NX - 1) * (NY - 1) * 6), 1));
    g.setDrawRange(0, 0);

    const mat = new T.ShaderMaterial({
      uniforms: { opacity: { value: 0.8 } },
      vertexShader: `
    attribute vec3 color;
    varying vec3 col;
    void main(){
     col=color;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    uniform float opacity;
    varying vec3 col;
    void main(){
     gl_FragColor=vec4(col,opacity);
    }`,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });

    const mesh = new T.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    scene.add(mesh);

    o = { p, mesh, key: "", last: 0 };
  }

  function draw(blend) {
    if (!o) return;

    const $ = (id) => document.getElementById(id);
    const scale = Number($("height").value);
    const interval = Number($("thermalContourInterval").value);
    const fill = $("thermalMapFill").checked;
    const gain = Number($("thermalColorGain").value) / 100;
    const opacity = Number($("thermalMapOpacity").value) / 100;

    o.mesh.visible = fill;
    o.mesh.material.depthWrite = fill && opacity >= 0.99;
    o.mesh.material.uniforms.opacity.value = opacity;

    const b = blend;
    const key = [scale, interval, fill, b, gain].join(":");

    if (key === o.key) return;

    const now = performance.now();

    if (o.key && b === o.blend && now - o.last < 150) return;

    o.key = key;
    o.last = now;
    o.blend = b;

    const p = o.p,
      g = o.mesh.geometry;
    const pos = g.attributes.position;
    const colors = g.attributes.color;
    const values = new Float32Array(N);
    const heights = new Float32Array(N);

    let sum = 0,
      validCount = 0;

    const interpolate = (a, c) => {
      if (b <= 0) return a;
      if (b >= 1) return c;
      return Number.isFinite(a) && Number.isFinite(c) ? a + (c - a) * b : NaN;
    };

    for (let i = 0; i < N; i++) {
      values[i] = interpolate(p.a[i], p.b[i]);
      heights[i] = interpolate(p.ha[i], p.hb[i]);

      if (!Number.isFinite(values[i])) heights[i] = NaN;

      pos.setY(i, Number.isFinite(heights[i]) ? (heights[i] * scale) / 111000 : 0);

      if (Number.isFinite(values[i])) {
        sum += values[i];
        validCount++;
      }
    }

    const mean = validCount ? sum / validCount : 0;

    // Ajuste gráfico: no modifica la temperatura original.
    const mapColor = (v) => tempColor(-20 + (v + 20) * gain);

    for (let i = 0; i < N; i++) {
      const c = mapColor(Number.isFinite(values[i]) ? values[i] : mean);
      colors.setXYZ(i, ...c);
    }

    pos.needsUpdate = true;
    colors.needsUpdate = true;

    const idx = g.index.array;
    let count = 0;

    const valid = (i) => Number.isFinite(values[i]) && Number.isFinite(heights[i]);

    for (let y = 0; y < NY - 1; y++) {
      for (let x = 0; x < NX - 1; x++) {
        const a = y * NX + x,
          c = a + NX;

        if (![a, a + 1, c, c + 1].every(valid)) continue;

        idx[count++] = a;
        idx[count++] = a + 1;
        idx[count++] = c;

        idx[count++] = a + 1;
        idx[count++] = c + 1;
        idx[count++] = c;
      }
    }

    g.index.needsUpdate = true;
    g.setDrawRange(0, count);

    const elevated = heights.map((h) => h + 20);

    const result = contours(
      NX,
      NY,
      values,
      elevated,
      interval,
      scale,
      fill ? () => [0.08, 0.12, 0.17] : mapColor,
    );

    lines.set(result, 1.5);
    labels.show(result.labels, 22);
  }

  return { load, show, draw };
}

// Independent geometries and labels for each pressure surface.
export function createTemperatureMaps(T, get, scene) {
  const maps = new Map(),
    visible = new Set();

  function getMap(level) {
    if (!maps.has(level)) maps.set(level, createTemperaturePressure(T, get, scene));
    return maps.get(level);
  }

  async function load(model, t, c) {
    const packs = await Promise.all(
      c.thermalLevels.map(async (level) => ({
        level,
        pack: await getMap(level).load(model, t, level),
      })),
    );
    const m =
      packs[0]?.pack.m ||
      (await get(`site/assets/${model}/temperature_volume/meta.json?v=90`, true));
    return { m, packs };
  }

  function show(p) {
    const packs = p?.packs || [];
    const wanted = new Set(packs.map((x) => x.level));

    for (const level of visible) {
      if (!wanted.has(level)) getMap(level).show(null);
    }

    visible.clear();

    for (const { level, pack } of packs) {
      getMap(level).show(pack);
      visible.add(level);
    }
  }

  function draw(blend) {
    for (const level of visible) getMap(level).draw(blend);
  }

  return { load, show, draw };
}
