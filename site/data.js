import { cachedResponse, noteMetadata } from "./preload.js?v=194";
// Shared byte-bounded caches, even when modules import with different version queries.
const store = (globalThis[Symbol.for("nimbo.data.v115")] ??= {
  metadata: new Map(),
  raw: new Map(),
  decoded: new Map(),
  pending: new Map(),
  dp: new Map(),
  rawBytes: 0,
  decodedBytes: 0,
  fetchMs: 0,
  unzipMs: 0,
  decodeMs: 0,
  hits: 0,
  misses: 0,
});
const RAW_LIMIT = 32 * 1024 * 1024,
  DECODE_LIMIT = 48 * 1024 * 1024;
function hit(map, key) {
  if (!map.has(key)) return undefined;
  const x = map.get(key);
  map.delete(key);
  map.set(key, x);
  return x;
}
function save(map, key, value, counter, limit) {
  if (value.byteLength > limit) return;
  if (map.has(key)) store[counter] -= map.get(key).byteLength;
  map.delete(key);
  map.set(key, value);
  store[counter] += value.byteLength;
  while (store[counter] > limit) {
    const k = map.keys().next().value;
    store[counter] -= map.get(k).byteLength;
    map.delete(k);
  }
}
export async function get(url, json = false) {
  if (json && store.metadata.has(url)) {
    const m = store.metadata.get(url);
    noteMetadata(url, m);
    return m;
  }
  if (!json) {
    const b = hit(store.raw, url);
    if (b) {
      store.hits++;
      return b;
    }
  }
  if (store.pending.has(url)) return store.pending.get(url);
  store.misses++;
  const p = (async () => {
    const t = performance.now(),
      local = !json && (await cachedResponse(url)),
      r = local || (await fetch(url));
    store.lastSource = local ? "caché local" : "red/HTTP";
    if (!r.ok) throw Error(`${r.status}: ${url}`);
    if (json) {
      const m = await r.json();
      store.metadata.set(url, m);
      noteMetadata(url, m);
      return m;
    }
    let b = await r.arrayBuffer();
    store.fetchMs = performance.now() - t;
    const start = performance.now(),
      h = new Uint8Array(b, 0, Math.min(2, b.byteLength));
    if (h[0] === 31 && h[1] === 139)
      b = await new Response(
        new Response(b).body.pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
    store.unzipMs = performance.now() - start;
    save(store.raw, url, b, "rawBytes", RAW_LIMIT);
    return b;
  })();
  store.pending.set(url, p);
  try {
    return await p;
  } finally {
    store.pending.delete(url);
  }
}
get.diagnostics = () =>
  `Último binario: ${store.lastSource || "red/HTTP"} ${Math.round(store.fetchMs)} ms · gzip ${Math.round(store.unzipMs)} ms · delta ${Math.round(store.decodeMs)} ms\nCaché datos: ${((store.rawBytes + store.decodedBytes) / 1048576).toFixed(1)} MiB · ${store.hits} aciertos`;
export function scalarLoader(get, field, shape, scale = 0.1) {
  const n = shape.reduce((a, b) => a * b),
    nx = shape.at(-1);
  async function load(model, t) {
    const base = `site/assets/${model}/${field}/`,
      m = await get(base + "meta.json?v=90", true);
    if (
      m.shape.join() !== shape.join() ||
      m.scale !== scale ||
      m.missing !== -32768 ||
      m.encoding !== "delta-row-u16-gzip" ||
      t < 0 ||
      t >= m.times.length
    )
      throw Error("Metadatos " + field + " incompatibles");
    async function read(k) {
      const key = base + String(k).padStart(3, "0") + ".bin.gz?v=90";
      const cached = hit(store.decoded, key);
      if (cached) {
        store.hits++;
        return cached;
      }
      if (store.dp.has(key)) return store.dp.get(key);
      const p = get(key).then((buf) => {
        const start = performance.now();
        if (buf.byteLength !== n * 2) throw Error("Longitud " + field + " incorrecta");
        const d = new DataView(buf),
          out = new Int16Array(n);
        for (let i = 0; i < n; i += nx) {
          let q = 0;
          for (let j = 0; j < nx; j++) {
            q = (q + d.getUint16((i + j) * 2, true)) & 65535;
            out[i + j] = q;
          }
        }
        store.decodeMs = performance.now() - start;
        save(store.decoded, key, out, "decodedBytes", DECODE_LIMIT);
        return out;
      });
      store.dp.set(key, p);
      try {
        return await p;
      } finally {
        store.dp.delete(key);
      }
    }
    const next = Math.min(t + 1, m.times.length - 1);
    const [a, b] = await Promise.all([read(t), read(next)]);
    return { m, a, b };
  }
  return load;
}
