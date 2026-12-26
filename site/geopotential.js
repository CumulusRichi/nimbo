import { contours, lineLayer, contourLabels } from "./contours.js?v=194";

import { heightColor } from "./height_palette.js?v=194";

const NX = 277,
  NY = 201,
  N = NX * NY;
const LEVELS = [1000, 925, 850, 700, 600, 500, 400, 250, 100];
const finite = Number.isFinite;
const intervalFor = (level) => (level >= 700 ? 30 : level >= 400 ? 60 : 120);

export function decodeHeight(buffer, m) {
  if (
    buffer.byteLength !== 3 * N * 2 ||
    m.components[2] !== "hgtprs" ||
    m.scales[2] !== 1 ||
    m.missing_value !== -32768
  )
    throw Error("Altura geopotencial incompatible");
  const d = new DataView(buffer),
    out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const v = d.getInt16(2 * (2 * N + i), true);
    out[i] = v === m.missing_value ? NaN : v * m.scales[2];
  }
  return out;
}

export function createGeopotential(T, scene, $, prepareWind) {
  const maps = new Map();
  let active = [];

  async function load(model, t, c) {
    const levels = c.geopotentialLevels;
    if (
      !Array.isArray(levels) ||
      levels.length < 1 ||
      levels.length > 4 ||
      new Set(levels).size !== levels.length ||
      levels.some((l) => !LEVELS.includes(Number(l)))
    )
      throw Error("Niveles geopotenciales inválidos");
    const p = await prepareWind(model, t, levels, "horizontal");
    return {
      m: p.packs[0].m,
      packs: p.packs.map((x, i) => ({
        level: Number(levels[i]),
        a: decodeHeight(x.a, x.m),
        b: x.a === x.b ? null : decodeHeight(x.b, x.m),
      })),
    };
  }

  function getMap(level) {
    if (!maps.has(level))
      maps.set(level, {
        lines: lineLayer(T, scene, true),
        labels: contourLabels(T, scene, (v) => level + "/" + Math.round(v)),
        key: "",
        last: 0,
      });
    return maps.get(level);
  }

  function show(p) {
    const next = p?.packs || [],
      wanted = new Set(next.map((item) => item.level));
    for (const item of active) {
      const o = getMap(item.level);
      if (!wanted.has(item.level)) {
        o.lines.clear();
        o.labels.hide();
      }
      o.key = "";
    }
    active = next;
  }

  function draw(blend) {
    if (!active.length) return;
    const scale = Number($("height").value),
      mode = $("geopotentialInterval").value;
    const b = blend,
      now = performance.now();
    for (const p of active) {
      const o = getMap(p.level),
        step = mode === "auto" ? intervalFor(p.level) : Number(mode);
      const key = [scale, b, step].join(":");
      if (o.key === key || (o.key && b === o.blend && now - o.last < 150)) continue;
      o.key = key;
      o.last = now;
      o.blend = b;
      const values = new Float32Array(N),
        height = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const a = p.a[i],
          z = p.b ? p.b[i] : a;
        const v = b <= 0 ? a : b >= 1 ? z : finite(a) && finite(z) ? a + (z - a) * b : NaN;
        values[i] = v;
        height[i] = v + 20;
      }
      const r = contours(NX, NY, values, height, step, scale, heightColor);
      o.lines.set(r, 1.8);
      o.labels.show(r.labels, Math.max(6, Math.floor(24 / active.length)));
    }
  }
  return { load, show, draw };
}
