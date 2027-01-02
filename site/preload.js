// Explicit, disk-backed preloading. Never decode or upload forecast textures here.
const NAME = "nimbo-forecast-v118",
  MAX_BYTES = 256 * 1024 * 1024;
const cycles = new Map(),
  downloads = new Map();
let cachePromise;
export const available = () =>
  typeof globalThis.caches !== "undefined" && globalThis.isSecureContext !== false;
function cache() {
  if (!cachePromise)
    cachePromise = caches.open(NAME).catch((e) => {
      cachePromise = null;
      throw e;
    });
  return cachePromise;
}
function modelOf(url) {
  return /\/site\/assets\/(ifs|gfs)\//.exec(new URL(url, globalThis.location.href).pathname)?.[1];
}
export function noteMetadata(url, m) {
  const model = modelOf(url);
  if (model && m?.forecast_date) cycles.set(model, String(m.forecast_date));
}
function storageKey(url) {
  const cycle = cycles.get(modelOf(url));
  if (!cycle || !new URL(url, location.href).pathname.endsWith(".bin.gz")) return null;
  const u = new URL(url, location.href);
  u.searchParams.set("__nimbo_cycle", cycle);
  return u.href;
}
export async function cachedResponse(url) {
  if (!available()) return null;
  const k = storageKey(url);
  if (!k) return null;
  try {
    if (downloads.has(k)) await downloads.get(k).catch(() => {});
    return (await (await cache()).match(k)) || null;
  } catch {
    return null;
  }
}
const check = (signal) => {
  if (signal?.aborted) throw new DOMException("Precarga cancelada", "AbortError");
};
// Metadata and file naming must match the production loaders exactly.
export async function forecastPlan(c, get, signal) {
  const root = `site/assets/${c.model}/`,
    products = [];
  async function meta(path, version) {
    check(signal);
    const url = root + path + "meta.json?v=" + version,
      m = await get(url, true);
    noteMetadata(url, m);
    check(signal);
    if (!m?.forecast_date || !Array.isArray(m.times) || !m.times.length)
      throw Error("Metadatos de precarga incompletos");
    return m;
  }
  async function scalar(path) {
    const m = await meta(path, 90);
    products.push({ m, urls: (i) => [root + path + String(i).padStart(3, "0") + ".bin.gz?v=90"] });
  }
  if (c.layer2D === "temperature") {
    const m = await meta("", 80);
    if (!m.binary_file) throw Error("Binario T2m no definido");
    products.push({ m, urls: () => [root + m.binary_file + "?v=80"] });
  } else if (c.layer2D !== "none" && c.layer2D !== "wind10m") await scalar(c.layer2D + "/");

  if (c.layer25D === "isentropic") {
    await scalar("temperature_volume/");
    await scalar("rh/");
  } else if (c.layer25D === "temperature_pressure" && c.thermalLevels.length)
    await scalar("temperature_volume/");
  else if (["freezing_level", "cloud_cover"].includes(c.layer25D)) await scalar(c.layer25D + "/");

  if (c.layer3D === "temperature3d") await scalar("temperature_volume/");
  else if (!["none", "wind", "omega"].includes(c.layer3D)) await scalar(c.layer3D + "/");

  const windLevels = new Set();

  if (c.layer2D === "wind10m") windLevels.add("10m");
  if (c.layer25D === "wind_pressure") for (const l of c.pressureLevels) windLevels.add(String(l));
  if (c.layer25D === "temperature_pressure")
    for (const l of c.thermalLevels) windLevels.add(String(l));
  if (c.layer25D === "geopotential")
    for (const l of c.geopotentialLevels) windLevels.add(String(l));

  const fullWind =
    c.layer25D === "isentropic" ||
    c.layer3D === "omega" ||
    (c.layer3D === "wind" && (c.windRepresentation === "tubes" || c.seedLevels.length > 0));

  if (fullWind || windLevels.size) {
    const m = await meta("wind/", 71);

    if (!Array.isArray(m.frames) || m.frames.length !== m.times.length) {
      throw Error("Plazos de viento incompatibles");
    }

    if (fullWind) for (const l of m.levels) windLevels.add(String(l));

    products.push({
      m,
      urls: (i) =>
        [...windLevels].map(
          (l) =>
            root +
            "wind/" +
            (l === "10m" ? "surface/" : "pressure/" + l + "_") +
            m.frames[i] +
            "?v=71",
        ),
    });
  }
  if (!products.length) throw Error("Selecciona al menos una capa o nivel");
  const first = products[0].m;
  if (
    products.some(
      ({ m }) => m.forecast_date !== first.forecast_date || m.times.join() !== first.times.join(),
    )
  )
    throw Error("Capas de corridas distintas");
  const frames = first.times.map((_, i) => [...new Set(products.flatMap((p) => p.urls(i)))]);
  return { frames, urls: [...new Set(frames.flat())], cycle: first.forecast_date };
}
async function sizeOf(r) {
  const n = Number(r.headers.get("x-nimbo-size"));
  return Number.isFinite(n) && n > 0 ? n : (await r.arrayBuffer()).byteLength;
}
export async function preloadForecast(
  plan,
  { signal, onProgress = () => {}, concurrency = 3 } = {},
) {
  if (!available()) throw Error("Caché persistente no disponible en este navegador");
  const disk = await cache(),
    keys = new Map(plan.urls.map((url) => [url, storageKey(url)]));
  if ([...keys.values()].some((k) => !k)) throw Error("No se pudo identificar la corrida");
  const wanted = new Set(keys.values()),
    done = new Set();
  let bytes = 0,
    networkBytes = 0,
    next = 0,
    used = 0;
  const spare = [];
  // Keep overlapping files and earlier combinations if space allows; remove old runs of this model.
  for (const request of await disk.keys()) {
    check(signal);
    const r = await disk.match(request);
    if (!r) continue;
    const size = await sizeOf(r),
      u = new URL(request.url),
      model = modelOf(request.url);
    if (model && cycles.has(model) && u.searchParams.get("__nimbo_cycle") !== cycles.get(model)) {
      await disk.delete(request);
      continue;
    }
    used += size;
    if (!wanted.has(request.url)) spare.push({ request, size });
  }
  const report = () =>
    onProgress({
      done: plan.frames.filter((f) => f.every((u) => done.has(u))).length,
      total: plan.frames.length,
      files: done.size,
      fileTotal: plan.urls.length,
      bytes,
      networkBytes,
    });
  report();
  // Serialize only the cache writes/eviction; network remains concurrent.
  let writeQueue = Promise.resolve();
  function save(k, body) {
    const job = writeQueue.then(async () => {
      check(signal);
      while (used + body.byteLength > MAX_BYTES && spare.length) {
        const x = spare.shift();
        if (await disk.delete(x.request)) used -= x.size;
      }
      if (used + body.byteLength > MAX_BYTES)
        throw Error("La selección supera el límite local de 256 MiB");
      await disk.put(
        k,
        new Response(body, {
          headers: {
            "content-type": "application/octet-stream",
            "x-nimbo-size": String(body.byteLength),
          },
        }),
      );
      used += body.byteLength;
    });
    writeQueue = job.catch(() => {});
    return job;
  }
  const controller = new AbortController(),
    cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  async function one(url) {
    check(controller.signal);
    const k = keys.get(url);
    let r = await disk.match(k),
      size;
    if (r) {
      size = await sizeOf(r);
    } else {
      const p = (async () => {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw Error(`${res.status}: ${url}`);
        const body = await res.arrayBuffer();
        if (!body.byteLength) throw Error("Binario vacío: " + url);
        check(controller.signal);
        await save(k, body);
        return body.byteLength;
      })();
      downloads.set(k, p);
      try {
        size = await p;
        networkBytes += size;
      } finally {
        if (downloads.get(k) === p) downloads.delete(k);
      }
    }
    check(controller.signal);
    done.add(url);
    bytes += size;
    report();
  }
  async function worker() {
    while (next < plan.urls.length) {
      check(controller.signal);
      const url = plan.urls[next++];
      try {
        await one(url);
      } catch (e) {
        controller.abort();
        throw e;
      }
    }
  }
  try {
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(concurrency, plan.urls.length) }, worker),
    );
    const failure =
      results.find((r) => r.status === "rejected" && r.reason?.name !== "AbortError") ||
      results.find((r) => r.status === "rejected");
    if (failure) throw failure.reason;
    check(signal);
    for (const k of wanted)
      if (!(await disk.match(k))) throw Error("El navegador retiró un campo de la caché");
    return { bytes, networkBytes, total: plan.frames.length };
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
