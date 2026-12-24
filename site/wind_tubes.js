// Instantaneous streamlines of (u,v,omega) in lon,lat,pressure coordinates.
// Enhanced seeding and longer integration; no synthetic twist is added.
const NX = 277,
  NY = 201,
  N = NX * NY,
  P = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100, 50],
  S = [0.1, 0.1, 1, 0.01];
const R = 6371000,
  D = 180 / Math.PI / R;
const MAX_STEPS = 128,
  REFINED_STEPS = 160,
  SIDES = 6,
  DISPLAY_STEPS = 40,
  MAX_TUBES = 1400;
const BASE_LON_SEEDS = 40,
  BASE_LAT_SEEDS = 30,
  BASE_SEED_MAX = BASE_LON_SEEDS * BASE_LAT_SEEDS * P.length;
const REFINED_TOP = 28,
  REFINED_RADII = [0, 0.45, 0.9, 1.35],
  REFINED_ANGLES = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2],
  SEED_LIMIT = 28000;
// Direct pressure bracket and bilinear interpolation; identical arithmetic to v132.
const pressureIndex = new Int8Array(1001);
for (let p = 50; p <= 1000; p++) {
  let k = 0;
  while (k + 1 < P.length && p <= P[k + 1]) k++;
  pressureIndex[p] = k;
}
function bracket(p) {
  return pressureIndex[Math.ceil(p)];
}
export function sample(a, lon, lat, p) {
  if (p > 1000 || p < 50) return null;
  const x = (lon + 144) * 2,
    y = (lat + 70) * 2;
  if (x < 0 || y < 0 || x > 276 || y > 200) return null;
  const i = Math.min(275, Math.floor(x)),
    j = Math.min(199, Math.floor(y)),
    f = x - i,
    g = y - j,
    b = j * NX + i,
    k = bracket(p),
    o = k * 4 * N,
    exact = Math.abs(p - P[k]) < 1e-7;
  const v = new Array(4),
    w = exact ? 0 : (P[k] - p) / (P[k] - P[k + 1]);
  for (let c = 0; c < 4; c++) {
    let t = o + c * N + b,
      A = a[t],
      B = a[t + 1],
      C = a[t + NX],
      E = a[t + NX + 1];
    if (A === -32768 || B === -32768 || C === -32768 || E === -32768) return null;
    const u = ((A * (1 - f) + B * f) * (1 - g) + (C * (1 - f) + E * f) * g) * S[c];
    if (exact) {
      v[c] = u;
      continue;
    }
    t += 4 * N;
    A = a[t];
    B = a[t + 1];
    C = a[t + NX];
    E = a[t + NX + 1];
    if (A === -32768 || B === -32768 || C === -32768 || E === -32768) return null;
    const z = ((A * (1 - f) + B * f) * (1 - g) + (C * (1 - f) + E * f) * g) * S[c];
    v[c] = u + (z - u) * w;
  }
  return v;
}
function advance(p, v, dt) {
  return [
    p[0] + (v[0] * D * dt) / Math.cos((p[1] * Math.PI) / 180),
    p[1] + v[1] * D * dt,
    p[2] + (v[3] * dt) / 100,
  ];
}
// v130 complete bidirectional RK2 path, without early loop termination.
export function trace(a, seed, steps = MAX_STEPS) {
  const initial = sample(a, ...seed);
  if (!initial) return null;
  function side(sign) {
    let p = seed,
      v = initial;
    const out = [];
    for (let k = 0; k < steps; k++) {
      const dt =
        sign *
        Math.min(
          1200,
          22000 / Math.max(1, Math.hypot(v[0], v[1])),
          800 / Math.max(0.001, Math.abs(v[3])),
        );
      const mid = advance(p, v, dt / 2),
        m = sample(a, ...mid);
      if (!m) break;
      const q = advance(p, m, dt),
        w = sample(a, ...q);
      if (!w) break;
      if (Math.hypot(q[0] - p[0], q[1] - p[1], (q[2] - p[2]) / 100) < 1e-7) break;
      out.push([q[0], q[1], w[2], w[3], q[2], Math.hypot(w[0], w[1])]);
      p = q;
      v = w;
    }
    return out;
  }
  const line = [
    ...side(-1).reverse(),
    [seed[0], seed[1], initial[2], initial[3], seed[2], Math.hypot(initial[0], initial[1])],
    ...side(1),
  ];
  return line.length >= 7 ? line : null;
}
// Precompute centered differences in native grid coordinates. Interpolate the
// linear derivatives, then apply metric terms and nonlinear Okubo-Weiss.
function invalidStencil(a, o, b) {
  for (let c = 2; c < 4; c++) {
    const q = o + c * N + b;
    if (
      a[q] === -32768 ||
      a[q - 1] === -32768 ||
      a[q + 1] === -32768 ||
      a[q - NX] === -32768 ||
      a[q + NX] === -32768
    )
      return true;
  }
  return false;
}
export function gradientGrid(a) {
  const g = new Float32Array(P.length * N * 4);
  g.fill(NaN);
  const L = ((R * Math.PI) / 180) * 0.5;
  for (let k = 0; k < P.length; k++) {
    const o = k * 4 * N;
    for (let j = 1; j < NY - 1; j++)
      for (let i = 1; i < NX - 1; i++) {
        const b = j * NX + i,
          u = o + b,
          v = u + N,
          ue = a[u + 1],
          uw = a[u - 1],
          un = a[u + NX],
          us = a[u - NX],
          ve = a[v + 1],
          vw = a[v - 1],
          vn = a[v + NX],
          vs = a[v - NX];
        if (
          invalidStencil(a, o, b) ||
          ue === -32768 ||
          uw === -32768 ||
          un === -32768 ||
          us === -32768 ||
          ve === -32768 ||
          vw === -32768 ||
          vn === -32768 ||
          vs === -32768 ||
          a[u] === -32768 ||
          a[v] === -32768
        )
          continue;
        const t = 4 * (k * N + b),
          s = 0.1 / (2 * L);
        g[t] = (ue - uw) * s;
        g[t + 1] = (ve - vw) * s;
        g[t + 2] = (un - us) * s;
        g[t + 3] = (vn - vs) * s;
      }
  }
  return g;
}
function gradPlane(g, k, x, y) {
  if (x < 1 || y < 1 || x >= NX - 2 || y >= NY - 2) return null;
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    h = y - j,
    b = 4 * (k * N + j * NX + i),
    row = 4 * NX,
    out = [];
  for (let c = 0; c < 4; c++) {
    const q = b + c,
      v =
        (g[q] * (1 - f) + g[q + 4] * f) * (1 - h) + (g[q + row] * (1 - f) + g[q + row + 4] * f) * h;
    if (!Number.isFinite(v)) return null;
    out.push(v);
  }
  return out;
}
function gradientAt(g, lon, lat, p) {
  const x = (lon + 144) * 2,
    y = (lat + 70) * 2;
  if (p > 1000 || p < 50) return null;
  const k = bracket(p),
    a = gradPlane(g, k, x, y);
  if (!a || Math.abs(p - P[k]) < 1e-7) return a;
  const b = gradPlane(g, k + 1, x, y);
  if (!b) return null;
  const f = (P[k] - p) / (P[k] - P[k + 1]);
  for (let i = 0; i < 4; i++) a[i] += (b[i] - a[i]) * f;
  return a;
}
function rotation(a, q) {
  const [x, y, , , p] = q,
    d = 0.5,
    lat = (y * Math.PI) / 180,
    c = Math.cos(lat),
    L = ((R * Math.PI) / 180) * d;
  const e = sample(a, x + d, y, p),
    w = sample(a, x - d, y, p),
    n = sample(a, x, y + d, p),
    s = sample(a, x, y - d, p),
    v = sample(a, x, y, p);
  if (!e || !w || !n || !s || !v) return null;
  const ux = (e[0] - w[0]) / (2 * L * c) - (v[1] * Math.tan(lat)) / R,
    vx = (e[1] - w[1]) / (2 * L * c) + (v[0] * Math.tan(lat)) / R,
    uy = (n[0] - s[0]) / (2 * L),
    vy = (n[1] - s[1]) / (2 * L);
  const z = vx - uy,
    ow = (ux - vy) ** 2 + (vx + uy) ** 2 - z * z;
  return [z * 1e5, ow * 1e10, (ux + vy) * 1e5];
}
export function rotationCached(a, g, q) {
  const [x, y, , , p] = q,
    d = gradientAt(g, x, y, p);
  if (!d) return rotation(a, q);
  const v = sample(a, x, y, p);
  if (!v) return null;
  const lat = (y * Math.PI) / 180,
    c = Math.cos(lat),
    t = Math.tan(lat) / R;
  const ux = d[0] / c - v[1] * t,
    vx = d[1] / c + v[0] * t,
    uy = d[2],
    vy = d[3],
    z = vx - uy,
    ow = (ux - vy) ** 2 + (vx + uy) ** 2 - z * z;
  return [z * 1e5, ow * 1e10, (ux + vy) * 1e5];
}
export function metrics(a, line, g = null) {
  let cyc = 0,
    anti = 0,
    fast = 0,
    vert = 0;
  for (let i = 0; i < line.length; i++) {
    const q = line[i];
    if (!Number.isFinite(q[5])) {
      const v = sample(a, q[0], q[1], q[4]);
      q[5] = v ? Math.hypot(v[0], v[1]) : 0;
    }
    const r = q.length > 7 ? q[7] : g ? rotationCached(a, g, q) : rotation(a, q);
    q[6] = r ? r[0] : null;
    q[7] = r;
    if (r && r[1] < 0 && Math.abs(q[1]) >= 5) {
      const score = Math.sqrt(-r[1]);
      if (r[0] * q[1] > 0) cyc += score;
      else anti += score;
    }
    fast += q[5];
    if (i) vert += Math.abs(line[i - 1][4] - q[4]);
  }
  const net = line[0][4] - line.at(-1)[4];
  return {
    up: Math.max(0, net),
    down: Math.max(0, -net),
    cyclone: cyc / line.length,
    rotation: anti / line.length,
    jet: fast / line.length,
    vertical: vert / Math.max(1, line.length - 1),
    length: line.length,
  };
}
function pressureLevelsAround(p) {
  const idx = Math.max(
    0,
    P.findIndex((v) => v === p),
  );
  const out = new Set([P[idx]]);
  if (idx > 0) out.add(P[idx - 1]);
  if (idx + 1 < P.length) out.add(P[idx + 1]);
  return [...out];
}
function keySeed(lon, lat, p) {
  return `${lon.toFixed(2)}:${lat.toFixed(2)}:${Math.round(p)}`;
}
const FILTERS = ["all", "up", "down", "cyclone", "rotation", "jet", "convergence", "divergence"],
  SCORES = [
    "up",
    "down",
    "cyclone",
    "rotation",
    "jet",
    "vertical",
    "length",
    "convergence",
    "divergence",
  ];
function topBy(lines, key, n = REFINED_TOP) {
  return [...lines]
    .filter((l) => l.score[key] > 0)
    .sort(
      (a, b) =>
        b.score[key] - a.score[key] ||
        b.score.vertical + b.score.length - (a.score.vertical + a.score.length),
    )
    .slice(0, n);
}
// v130 seed distribution, full-path scoring and refinement. Compact each
// candidate immediately: its full-path metrics remain available for ranking.
export function buildLines(buf) {
  const a = new Int16Array(buf);
  if (a.length !== 13 * 4 * N) throw Error("Volumen de viento incompatible");
  const started = performance.now(),
    g = gradientGrid(a),
    lines = [],
    seen = new Set();
  let seedCount = 0,
    baseCount = 0,
    refinedCount = 0;
  function addSeed(lon, lat, p, refined = false) {
    if (seedCount >= SEED_LIMIT || lon < -144 || lon > -6 || lat < -70 || lat > 30) return;
    const key = keySeed(lon, lat, p);
    if (seen.has(key)) return;
    seen.add(key);
    seedCount++;
    const seed = [lon, lat, p],
      line = trace(a, seed, refined ? REFINED_STEPS : MAX_STEPS);
    if (!line) return;
    const score = metrics(a, line, g),
      part = displayPart({ seed, line }),
      points = new Float32Array(part.length * 8);
    let divSum = 0,
      divCount = 0;
    for (let i = 0; i < part.length; i++) {
      for (let j = 0; j < 7; j++) points[8 * i + j] = part[i][j] === null ? NaN : part[i][j];
      const d = part[i][7]?.[2] ?? NaN;
      points[8 * i + 7] = d;
      if (Number.isFinite(d)) {
        divSum += d;
        divCount++;
      }
    }
    const mean = divCount >= Math.ceil(part.length / 2) ? divSum / divCount : 0;
    score.convergence = Math.max(0, -mean);
    score.divergence = Math.max(0, mean);
    lines.push({ seed, score, points });
    if (refined) refinedCount++;
    else baseCount++;
  }
  for (let j = 0; j < BASE_LAT_SEEDS; j++)
    for (let i = 0; i < BASE_LON_SEEDS; i++)
      for (let k = 0; k < P.length; k++) {
        const lon = -144 + ((i + 0.22 + ((j + k) % 4) * 0.16) * 138) / BASE_LON_SEEDS,
          lat = -70 + ((j + 0.22 + ((i + 2 * k) % 4) * 0.16) * 100) / BASE_LAT_SEEDS;
        addSeed(lon, lat, P[k]);
      }
  const anchors = [
    ...new Set([
      ...topBy(lines, "cyclone"),
      ...topBy(lines, "rotation"),
      ...topBy(lines, "up"),
      ...topBy(lines, "down"),
      ...topBy(lines, "jet"),
    ]),
  ];
  for (const anchor of anchors) {
    const [lon, lat, p] = anchor.seed;
    for (const level of pressureLevelsAround(p))
      for (const r of REFINED_RADII) {
        if (r === 0) {
          addSeed(lon, lat, level, true);
          continue;
        }
        for (const ang of REFINED_ANGLES)
          addSeed(
            lon + (r * Math.cos(ang)) / Math.max(0.35, Math.cos((lat * Math.PI) / 180)),
            lat + r * Math.sin(ang),
            level,
            true,
          );
      }
    if (seedCount >= SEED_LIMIT) break;
  }
  const divAnchors = [
    ...new Set([...topBy(lines, "convergence", 8), ...topBy(lines, "divergence", 8)]),
  ];
  for (const anchor of divAnchors) {
    const [lon, lat, p] = anchor.seed;
    for (const ang of REFINED_ANGLES)
      addSeed(
        lon + (0.45 * Math.cos(ang)) / Math.max(0.35, Math.cos((lat * Math.PI) / 180)),
        lat + 0.45 * Math.sin(ang),
        p,
        true,
      );
  }
  const groups = FILTERS.map((filter) => [filter, selectLines(lines, filter, 100, 0)]),
    keep = new Set();
  for (const [filter, selected] of groups)
    for (const l of selected) {
      (l.filters ??= []).push(filter);
      keep.add(l);
    }
  return {
    lines: [...keep],
    seedCount,
    baseCount,
    refinedCount,
    extendedCount: lines.length,
    calcMs: Math.round(performance.now() - started),
  };
}
export function selectLines(lines, filter, density, threshold) {
  const limit = Math.max(1, Math.round((MAX_TUBES * density) / 100));
  const ranked = lines
    .filter(
      (l) =>
        (!l.filters || l.filters.includes(filter)) &&
        (filter === "all" || (l.score[filter] > 0 && l.score[filter] >= threshold)),
    )
    .slice();
  if (filter === "convergence" || filter === "divergence")
    ranked.sort((a, b) => b.score[filter] - a.score[filter] || b.score.length - a.score.length);
  else if (filter !== "all")
    ranked.sort(
      (a, b) =>
        b.score[filter] * 3 +
          b.score.vertical * 0.02 +
          b.score.length * 0.03 -
          (a.score[filter] * 3 + a.score.vertical * 0.02 + a.score.length * 0.03) ||
        b.score.length + b.score.vertical - (a.score.length + a.score.vertical),
    );
  else
    ranked.sort((a, b) => a.seed[1] - b.seed[1] || a.seed[0] - b.seed[0] || a.seed[2] - b.seed[2]);
  const out = [],
    bins = new Map();
  const dxy = 1.0,
    dp = 40;
  for (const l of ranked) {
    const [x, y, p] = l.seed,
      ix = Math.floor(x / dxy),
      iy = Math.floor(y / dxy),
      ip = Math.floor(p / dp);
    let close = false;
    for (let dx = -1; dx <= 1 && !close; dx++)
      for (let dy = -1; dy <= 1 && !close; dy++)
        for (let dz = -1; dz <= 1 && !close; dz++) {
          const bucket = bins.get((ix + dx) * 65536 + (iy + dy) * 256 + ip + dz) || [];
          close = bucket.some(
            (o) => Math.hypot(o.seed[0] - x, o.seed[1] - y) < dxy && Math.abs(o.seed[2] - p) < dp,
          );
        }
    if (close) continue;
    const key = ix * 65536 + iy * 256 + ip;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(l);
    out.push(l);
    if (filter !== "all" && out.length >= limit) break;
  }
  if (filter === "all" && out.length > limit)
    return Array.from(
      { length: limit },
      (_, i) => out[Math.floor(((i + 0.5) * out.length) / limit)],
    );
  return out;
}
const neg = [
    [229, 231, 235],
    [178, 244, 227],
    [34, 207, 181],
    [0, 135, 124],
  ],
  pos = [
    [229, 231, 235],
    [248, 228, 176],
    [238, 179, 75],
    [199, 122, 19],
  ];
function palette(w, max = 2) {
  const p = w < 0 ? neg : pos,
    t = Math.min(1, Math.abs(w) / max),
    x = t < 0.25 ? t * 4 : t < 0.5 ? 1 + (t - 0.25) * 4 : 2 + (t - 0.5) * 2,
    i = Math.min(2, Math.floor(x)),
    f = x - i;
  return p[i].map((v, k) => (v + (p[i + 1][k] - v) * f) / 255);
}
function tubePalette(q, mode, max) {
  if (mode === "div") {
    if (!Number.isFinite(q[7])) return [0.5, 0.5, 0.5];
    const palette =
        q[7] < 0
          ? [
              [229, 231, 235],
              [103, 169, 207],
              [33, 102, 172],
            ]
          : [
              [229, 231, 235],
              [239, 138, 98],
              [178, 24, 43],
            ],
      v = 2 * Math.min(1, Math.abs(q[7]) / max),
      i = Math.min(1, Math.floor(v));
    return palette[i].map((a, k) => (a + (palette[i + 1][k] - a) * (v - i)) / 255);
  }
  if (mode === "omega") return palette(q[3], max);
  if (mode === "vort") {
    if (!Number.isFinite(q[6])) return [0.5, 0.5, 0.5];
    const p =
        q[6] < 0
          ? [
              [229, 231, 235],
              [154, 172, 239],
              [83, 91, 200],
              [53, 37, 143],
            ]
          : [
              [229, 231, 235],
              [239, 169, 182],
              [216, 58, 89],
              [153, 13, 56],
            ],
      v = Math.min(1, Math.abs(q[6]) / max),
      x = v < 0.25 ? v * 4 : v < 0.5 ? 1 + (v - 0.25) * 4 : 2 + (v - 0.5) * 2,
      i = Math.min(2, Math.floor(x));
    return p[i].map((a, k) => (a + (p[i + 1][k] - a) * (x - i)) / 255);
  }
  const p = [
      [0.404, 0.91, 0.98],
      [0.4, 0.902, 0.659],
      [0.973, 0.882, 0.416],
      [0.984, 0.463, 0.333],
    ],
    v = Math.min(3, q[5] / (max / 3)),
    i = Math.min(2, Math.floor(v));
  return p[i].map((a, k) => a + (p[i + 1][k] - a) * (v - i));
}
// Compact, versioned cache packet: only the visible portion of each retained
// line is stored; convergence/divergence describe this visible part.
const MAGIC = 0x4e543138,
  HEADER = 9;
function displayPart(l) {
  const mid = l.line.findIndex(
    (q) => q[0] === l.seed[0] && q[1] === l.seed[1] && q[4] === l.seed[2],
  );
  return l.line.slice(
    Math.max(0, mid - DISPLAY_STEPS),
    Math.min(l.line.length, mid + DISPLAY_STEPS + 1),
  );
}
export function packLines(result) {
  const lines = result.lines,
    parts = lines.map((l) => l.points),
    n = lines.length,
    np = parts.reduce((s, p) => s + p.length / 8, 0),
    buf = new ArrayBuffer(4 * (HEADER + n + 1 + n * 3 + n * SCORES.length + n + np * 8)),
    head = new Uint32Array(buf, 0, HEADER);
  head.set([
    MAGIC,
    n,
    np,
    result.seedCount,
    result.baseCount,
    result.refinedCount,
    result.extendedCount,
    result.calcMs,
    0,
  ]);
  let o = HEADER * 4;
  const offsets = new Uint32Array(buf, o, n + 1);
  o += offsets.byteLength;
  const seeds = new Float32Array(buf, o, n * 3);
  o += seeds.byteLength;
  const scores = new Float32Array(buf, o, n * SCORES.length);
  o += scores.byteLength;
  const masks = new Uint32Array(buf, o, n);
  o += masks.byteLength;
  const points = new Float32Array(buf, o, np * 8);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const l = lines[i];
    offsets[i] = k;
    seeds.set(l.seed, 3 * i);
    scores.set(
      SCORES.map((key) => l.score[key]),
      i * SCORES.length,
    );
    masks[i] = l.filters.reduce((m, f) => m | (1 << FILTERS.indexOf(f)), 0);
    points.set(parts[i], k * 8);
    k += parts[i].length / 8;
  }
  offsets[n] = k;
  return buf;
}
export function unpackLines(buf, validateOnly = false) {
  if (!(buf instanceof ArrayBuffer) || buf.byteLength < HEADER * 4)
    throw Error("Caché tubular inválida");
  const h = new Uint32Array(buf, 0, HEADER),
    n = h[1],
    np = h[2];
  if (
    h[0] !== MAGIC ||
    n > MAX_TUBES * FILTERS.length ||
    np > n * 81 ||
    buf.byteLength !== 4 * (HEADER + n + 1 + n * 3 + n * SCORES.length + n + np * 8)
  )
    throw Error("Caché tubular incompatible");
  let o = HEADER * 4;
  const offsets = new Uint32Array(buf, o, n + 1);
  o += offsets.byteLength;
  const seeds = new Float32Array(buf, o, n * 3);
  o += seeds.byteLength;
  const scores = new Float32Array(buf, o, n * SCORES.length);
  o += scores.byteLength;
  const masks = new Uint32Array(buf, o, n);
  o += masks.byteLength;
  const points = new Float32Array(buf, o, np * 8),
    lines = [];
  for (let i = 0; i < n; i++) {
    if (offsets[i] > offsets[i + 1] || offsets[i + 1] > np || offsets[i + 1] - offsets[i] > 81)
      throw Error("Índice tubular inválido");
    if (!validateOnly)
      lines.push({
        i,
        seed: Array.from(seeds.subarray(3 * i, 3 * i + 3)),
        score: Object.fromEntries(SCORES.map((s, j) => [s, scores[i * SCORES.length + j]])),
        filters: FILTERS.filter((_, j) => masks[i] & (1 << j)),
      });
  }
  if (offsets[n] !== np) throw Error("Puntos tubulares incompletos");
  return {
    lines,
    offsets,
    points,
    seedCount: h[3],
    baseCount: h[4],
    refinedCount: h[5],
    extendedCount: h[6],
    calcMs: h[7],
  };
}
const unit = (x, y, z) => {
  const n = Math.hypot(x, y, z);
  return n > 1e-10 ? [x / n, y / n, z / n] : [1, 0, 0];
};
export function makeGeometry(buf, s) {
  const { lines, offsets, points } = unpackLines(buf),
    selected = selectLines(lines, s.filter, s.density, s.threshold);
  let nv = 0,
    ni = 0;
  for (const l of selected) {
    const n = offsets[l.i + 1] - offsets[l.i];
    if (n >= 2) {
      nv += n * SIDES;
      ni += (n - 1) * SIDES * 6;
    }
  }
  const positions = new Float32Array(nv * 3),
    normals = new Float32Array(nv * 3),
    colors = new Float32Array(nv * 3),
    flow = new Float32Array(nv * 2),
    indices = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  let vertex = 0,
    index = 0,
    visible = 0;
  const tubes = [];
  const sy = s.height / 111000,
    radius = s.width / 100;
  const cos = Array.from({ length: SIDES }, (_, i) => Math.cos((2 * Math.PI * i) / SIDES)),
    sin = Array.from({ length: SIDES }, (_, i) => Math.sin((2 * Math.PI * i) / SIDES));
  for (const l of selected) {
    const start = offsets[l.i],
      n = offsets[l.i + 1] - start;
    if (n < 2) continue;
    visible++;
    const base = vertex;
    let mid = -1;
    for (let i = 0; i < n; i++) {
      const j = (start + i) * 8;
      if (points[j] === l.seed[0] && points[j + 1] === l.seed[1] && points[j + 4] === l.seed[2]) {
        mid = i;
        break;
      }
    }
    tubes.push({ id: keySeed(...l.seed), base, n, mid });
    let normal = null,
      arc = ((l.i * 0.61803398875) % 1) * 2.4;
    for (let i = 0; i < n; i++) {
      const j = (start + i) * 8,
        prev = (start + Math.max(0, i - 1)) * 8,
        next = (start + Math.min(n - 1, i + 1)) * 8,
        x = points[j] + 75,
        y = points[j + 2] * sy,
        z = -20 - points[j + 1],
        t = unit(
          points[next] - points[prev],
          (points[next + 2] - points[prev + 2]) * sy,
          points[prev + 1] - points[next + 1],
        );
      if (i)
        arc += Math.hypot(
          points[j] - points[prev],
          (points[j + 2] - points[prev + 2]) * sy,
          points[j + 1] - points[prev + 1],
        );
      if (!normal) normal = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let dot = normal[0] * t[0] + normal[1] * t[1] + normal[2] * t[2],
        nx = normal[0] - dot * t[0],
        ny = normal[1] - dot * t[1],
        nz = normal[2] - dot * t[2];
      if (Math.hypot(nx, ny, nz) < 1e-8) {
        normal = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        dot = normal[0] * t[0] + normal[1] * t[1] + normal[2] * t[2];
        nx = normal[0] - dot * t[0];
        ny = normal[1] - dot * t[1];
        nz = normal[2] - dot * t[2];
      }
      normal = unit(nx, ny, nz);
      const binormal = unit(
        t[1] * normal[2] - t[2] * normal[1],
        t[2] * normal[0] - t[0] * normal[2],
        t[0] * normal[1] - t[1] * normal[0],
      );
      const q = points.subarray(j, j + 8),
        c = tubePalette(q, s.color, s.colorMax),
        r = radius * Math.min(1, 0.65 + i * 0.35, 0.12 + (n - 1 - i) * 0.23);
      for (let k = 0; k < SIDES; k++) {
        const nx = normal[0] * cos[k] + binormal[0] * sin[k],
          ny = normal[1] * cos[k] + binormal[1] * sin[k],
          nz = normal[2] * cos[k] + binormal[2] * sin[k],
          v = 3 * vertex++;
        positions[v] = x + nx * r;
        positions[v + 1] = y + ny * r;
        positions[v + 2] = z + nz * r;
        normals[v] = nx;
        normals[v + 1] = ny;
        normals[v + 2] = nz;
        colors[v] = c[0];
        colors[v + 1] = c[1];
        colors[v + 2] = c[2];
        flow[2 * (vertex - 1)] = arc;
        flow[2 * (vertex - 1) + 1] = r;
      }
      if (i)
        for (let k = 0; k < SIDES; k++) {
          const a = base + (i - 1) * SIDES + k,
            b = base + (i - 1) * SIDES + ((k + 1) % SIDES),
            c = base + i * SIDES + k,
            d = base + i * SIDES + ((k + 1) % SIDES);
          indices.set([a, b, c, b, d, c], index);
          index += 6;
        }
    }
  }
  return { positions, normals, colors, flow, indices, visible, tubes };
}

// Morph visual de las trayectorias de dos plazos originales.
const clampRing = (l, d) => Math.max(0, Math.min(l.n - 1, l.mid + d));
function ringCenter(g, l, d) {
  const k = (l.base + clampRing(l, d) * SIDES) * 3,
    j = k + 3 * (SIDES / 2);
  return [0, 1, 2].map((i) => (g.positions[k + i] + g.positions[j + i]) * 0.5);
}
function compatibleTube(a, x, b, y, s) {
  if (x.mid < 0 || y.mid < 0) return false;
  const left = Math.max(x.mid, y.mid),
    right = Math.max(x.n - 1 - x.mid, y.n - 1 - y.mid);
  const close = (d) => {
    const p = ringCenter(a, x, d),
      q = ringCenter(b, y, d);
    return (
      Math.hypot(p[0] - q[0], p[2] - q[2]) <= 6 &&
      (Math.abs(p[1] - q[1]) * 111000) / Math.max(1, s.height) <= 4000
    );
  };
  for (let d = -left; d <= right; d += 4) if (!close(d)) return false;
  if (!close(right) || !close(0)) return false;
  const p = ringCenter(a, x, -1),
    q = ringCenter(a, x, 1),
    r = ringCenter(b, y, -1),
    z = ringCenter(b, y, 1);
  return (
    (q[0] - p[0]) * (z[0] - r[0]) + (q[1] - p[1]) * (z[1] - r[1]) + (q[2] - p[2]) * (z[2] - r[2]) >
    0
  );
}
function ringShift(a, x, b, y) {
  let best = -Infinity,
    shift = 0;
  for (let k = 0; k < SIDES; k++) {
    let dot = 0;
    for (let j = 0; j < SIDES; j++) {
      const u = 3 * (x.base + x.mid * SIDES + j),
        v = 3 * (y.base + y.mid * SIDES + ((j + k) % SIDES));
      for (let c = 0; c < 3; c++) dot += a.normals[u + c] * b.normals[v + c];
    }
    if (dot > best) {
      best = dot;
      shift = k;
    }
  }
  return shift;
}
export function morphGeometry(a, b, s, limit) {
  const other = new Map(b.tubes.map((x) => [x.id, x])),
    plan = [];
  let matched = 0,
    nv = 0,
    ni = 0;
  function add(x, y) {
    const both = !!(x && y),
      left = both ? Math.max(x.mid, y.mid) : 0,
      right = both ? Math.max(x.n - 1 - x.mid, y.n - 1 - y.mid) : (x || y).n - 1;
    const n = left + right + 1,
      shift = both ? ringShift(a, x, b, y) : 0;
    plan.push({ x, y, left, n, shift });
    nv += n * SIDES;
    ni += (n - 1) * SIDES * 6;
  }
  for (const x of a.tubes) {
    const y = other.get(x.id);
    if (y && compatibleTube(a, x, b, y, s)) {
      other.delete(x.id);
      add(x, y);
      matched++;
    } else add(x, null);
  }
  for (const y of other.values()) add(null, y);
  if (!matched || nv * 96 + ni * 4 > limit) return null;
  const g = {
    positions: new Float32Array(nv * 3),
    normals: new Float32Array(nv * 3),
    colors: new Float32Array(nv * 3),
    flow: new Float32Array(nv * 2),
    positionsB: new Float32Array(nv * 3),
    normalsB: new Float32Array(nv * 3),
    colorsB: new Float32Array(nv * 3),
    flowB: new Float32Array(nv * 2),
    fade: new Float32Array(nv * 2),
    indices: new (nv > 65535 ? Uint32Array : Uint16Array)(ni),
    visible: plan.length,
    matched,
  };
  let v = 0,
    ii = 0;
  for (const { x, y, left, n, shift } of plan) {
    const base = v,
      both = !!(x && y);
    for (let i = 0; i < n; i++) {
      const ia = x ? (both ? clampRing(x, i - left) : i) : 0,
        ib = y ? (both ? clampRing(y, i - left) : i) : 0;
      for (let k = 0; k < SIDES; k++) {
        const u = x ? x.base + ia * SIDES + k : y.base + ib * SIDES + k;
        const z = y ? y.base + ib * SIDES + ((k + shift) % SIDES) : u;
        const ga = x ? a : b,
          gb = y ? b : a;
        for (const name of ["positions", "normals", "colors", "flow"]) {
          const d = name === "flow" ? 2 : 3;
          for (let c = 0; c < d; c++) {
            g[name][d * v + c] = ga[name][d * u + c];
            g[name + "B"][d * v + c] = gb[name][d * z + c];
          }
        }
        g.fade[2 * v] = x ? 1 : 0;
        g.fade[2 * v + 1] = y ? 1 : 0;
        v++;
      }
      if (i)
        for (let k = 0; k < SIDES; k++) {
          const p = base + (i - 1) * SIDES + k,
            q = base + (i - 1) * SIDES + ((k + 1) % SIDES),
            r = base + i * SIDES + k,
            z = base + i * SIDES + ((k + 1) % SIDES);
          g.indices.set([p, q, r, q, z, r], ii);
          ii += 6;
        }
    }
  }
  return g;
}

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope)
  self.onmessage = (e) => {
    const { id, type, buf, settings } = e.data;
    try {
      if (type === "morph") {
        const a = makeGeometry(buf, settings),
          b = makeGeometry(e.data.next, settings),
          g = morphGeometry(a, b, settings, e.data.limit);
        const next = e.data.refreshNext ? b : null;
        const transfer = [
          ...(g
            ? Object.values(g)
                .filter(ArrayBuffer.isView)
                .map((x) => x.buffer)
            : []),
          ...(next
            ? Object.values(next)
                .filter(ArrayBuffer.isView)
                .map((x) => x.buffer)
            : []),
        ];
        self.postMessage({ id, g, next }, transfer);
      } else if (type === "geometry") {
        const g = makeGeometry(buf, settings);
        self.postMessage({ id, g }, [
          g.positions.buffer,
          g.normals.buffer,
          g.colors.buffer,
          g.flow.buffer,
          g.indices.buffer,
        ]);
      } else {
        const packet = packLines(buildLines(buf));
        self.postMessage({ id, packet }, [packet]);
      }
    } catch (err) {
      self.postMessage({ id, error: err.message });
    }
  };
// Bounded worker pool; explicit full-forecast preparation uses the adaptive slot count.
function pool(max) {
  let seq = 0;
  const slots = [],
    queue = [];
  function pump() {
    while (queue.length) {
      let slot = slots.find((s) => !s.job);
      if (!slot) {
        if (slots.length >= max) return;
        slot = { worker: null, job: null };
        try {
          slot.worker = new Worker(new URL("./wind_tubes.js?v=194", import.meta.url), {
            type: "module",
          });
        } catch (e) {
          queue.shift().reject(e);
          continue;
        }
        slots.push(slot);
        slot.worker.onmessage = (e) => {
          const j = slot.job;
          if (!j || j.id !== e.data.id) return;
          slot.job = null;
          e.data.error ? j.reject(Error(e.data.error)) : j.resolve(e.data);
          pump();
        };
        slot.worker.onerror = (e) => {
          const j = slot.job;
          slot.job = null;
          slot.worker.terminate();
          slots.splice(slots.indexOf(slot), 1);
          j?.reject(Error(e.message || "Worker tubular no disponible"));
          pump();
        };
      }
      const j = queue.shift();
      slot.job = j;
      try {
        slot.worker.postMessage({ id: j.id, ...j.data }, j.transfer);
      } catch (e) {
        slot.job = null;
        j.reject(e);
      }
    }
  }
  return (data, transfer = []) =>
    new Promise((resolve, reject) => {
      queue.push({ id: ++seq, data, transfer, resolve, reject });
      pump();
    });
}
const CACHE_NAME = "nimbo-tubes-v137",
  CACHE_MAX = 768 * 1024 * 1024;
function localStore() {
  let diskPromise,
    writeQueue = Promise.resolve(),
    inventory = null,
    used = 0;
  const disk = () => {
    if (!diskPromise)
      diskPromise = globalThis.caches
        ? caches.open(CACHE_NAME)
        : Promise.reject(Error("Caché tubular no disponible"));
    return diskPromise;
  };
  const url = (model, m, t) => {
    const u = new URL("site/assets/" + model + "/wind/tubes-cache", location.href);
    u.searchParams.set("cycle", String(m.forecast_date));
    u.searchParams.set("frame", String(t));
    return u.href;
  };
  const cycleOf = (url) => {
    const u = new URL(url);
    return u.pathname + "?cycle=" + u.searchParams.get("cycle");
  };
  const serial = (fn) => {
    const p = writeQueue.then(fn);
    writeQueue = p.catch(() => {
      inventory = null;
    });
    return p;
  };
  async function index(d) {
    if (inventory) return;
    const map = new Map();
    let bytes = 0;
    for (const req of await d.keys()) {
      const r = await d.match(req);
      if (!r) continue;
      const size = Number(r.headers.get("x-nimbo-size")) || 0;
      map.set(req.url, size);
      bytes += size;
    }
    inventory = map;
    used = bytes;
  }
  async function remove(d, k) {
    await d.delete(k);
    used -= inventory.get(k) || 0;
    inventory.delete(k);
  }
  return {
    url,
    async read(k) {
      try {
        const d = await disk(),
          r = await d.match(k);
        if (!r) return null;
        const b = await r.arrayBuffer();
        unpackLines(b, true);
        return b;
      } catch {
        try {
          await serial(async () => {
            const d = await disk();
            await index(d);
            await remove(d, k);
          });
        } catch {}
        return null;
      }
    },
    save(k, buf) {
      return serial(async () => {
        const d = await disk();
        await index(d);
        if (await d.match(k)) return;
        if (inventory.has(k)) {
          used -= inventory.get(k);
          inventory.delete(k);
        }
        for (const other of inventory.keys()) {
          if (used + buf.byteLength <= CACHE_MAX) break;
          if (cycleOf(other) !== cycleOf(k)) await remove(d, other);
        }
        if (used + buf.byteLength > CACHE_MAX) throw Error("La caché de tubos supera 768 MiB");
        await d.put(
          k,
          new Response(buf, {
            headers: {
              "content-type": "application/octet-stream",
              "x-nimbo-size": String(buf.byteLength),
            },
          }),
        );
        inventory.set(k, buf.byteLength);
        used += buf.byteLength;
      });
    },
    prune(k) {
      return serial(async () => {
        const d = await disk();
        await index(d);
        for (const other of inventory.keys())
          if (cycleOf(other) !== cycleOf(k)) await remove(d, other);
      });
    },
    async has(k) {
      return !!(await (await disk()).match(k));
    },
  };
}
// Reserve logical cores for the UI and geometry worker; conservative RAM cap.
export function integrationSlots(nav = {}) {
  const cores = Number(nav.hardwareConcurrency) || 2,
    ram = Number(nav.deviceMemory) || 0;
  const cpu = Math.max(1, Math.floor(cores / 2));
  const mem = ram >= 8 ? 6 : ram >= 4 ? 2 : ram > 0 ? 1 : 2;
  return Math.max(1, Math.min(6, cpu, mem));
}
export function createWindTubes(T, scene, $, loadVolume, windMeta) {
  const cpuSlots = integrationSlots(typeof navigator !== "undefined" ? navigator : {}),
    integrate = pool(cpuSlots),
    meshWorker = pool(1),
    store = localStore(),
    memory = new Map(),
    pending = new Map();
  let mesh = null,
    current = null,
    staged = null,
    gkey = "",
    requested = "",
    changeSince = 0,
    meshPending = false,
    lastError = "",
    diskWarning = "";
  const mat = new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    depthWrite: true,
    uniforms: {
      flowPhase: { value: 0 },
      showFlow: { value: 1 },
      tubeBlend: { value: 0 },
      tubeAlpha: { value: 1 },
      tubeMorph: { value: 0 },
    },
    vertexShader: `attribute vec2 flow,flowB,fadeAB;attribute vec3 positionB,normalB,colorB;
 uniform float tubeBlend,tubeAlpha,tubeMorph;varying float vFade;varying vec3 vC,vN,vView;varying vec2 vFlow;
 void main(){vec4 mv=modelViewMatrix*vec4(mix(position,positionB,tubeBlend),1.);
 vC=mix(color,colorB,tubeBlend);vN=normalize(normalMatrix*mix(normal,normalB,tubeBlend));vView=-mv.xyz;
 vFlow=mix(flow,flowB,tubeBlend);vFade=(tubeMorph>.5?mix(fadeAB.x,fadeAB.y,tubeBlend):1.)*tubeAlpha;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform float flowPhase,showFlow;varying float vFade;varying vec3 vC,vN,vView;varying vec2 vFlow;
 void main(){if(vFade<=0.|| (vFade<1.&&fract(dot(floor(gl_FragCoord.xy),vec2(.754877666,.569840296)))>=vFade))discard;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float light=.65+.35*max(0.,dot(n,normalize(vec3(-.4,.6,1.))));vec3 c=vC*light;if(showFlow>.5){float facing=max(0.,dot(n,normalize(vView)));float lateral=sqrt(max(0.,1.-facing*facing));float along=abs(fract(vFlow.x/2.4-flowPhase+.5)-.5)*2.4;float shape=length(vec2(along/max(.001,vFlow.y*.68),lateral/.68));float mark=(1.-smoothstep(.72,1.,shape))*step(.001,facing);float lum=dot(c,vec3(.2126,.7152,.0722));vec3 bead=mix(vec3(.06,.09,.13),vec3(1.),1.-smoothstep(.50,.75,lum));c=mix(c,bead,mark);}gl_FragColor=vec4(c,1.);}`,
  });
  mat.defaultAttributeValues.fadeAB = [1, 1];
  const morphMat = mat.clone(),
    nextMat = mat.clone();
  morphMat.uniforms.tubeMorph.value = 1;
  morphMat.defaultAttributeValues.fadeAB = [1, 1];
  nextMat.defaultAttributeValues.fadeAB = [1, 1];
  let transition = null,
    transitionJob = null,
    transitionFailed = null;
  function remember(k, b) {
    memory.delete(k);
    memory.set(k, b);
    while (memory.size > 3) memory.delete(memory.keys().next().value);
    return b;
  }
  async function packet(model, t, strict = false) {
    const m = await windMeta(model);
    if (t < 0 || t >= m.frames.length) throw Error("Plazo inválido");
    const k = store.url(model, m, t);
    let b = memory.get(k);
    if (b) remember(k, b);
    else {
      if (!pending.has(k)) {
        const p = (async () => {
          const disk = await store.read(k);
          if (disk) return remember(k, disk);
          const pack = await loadVolume(model, t, false);
          if (pack.m.forecast_date !== m.forecast_date)
            throw Error("Corrida de viento cambió durante cálculo");
          const copy = pack.a.slice(0),
            r = await integrate({ type: "integrate", buf: copy }, [copy]);
          return remember(k, r.packet);
        })();
        pending.set(k, p);
        p.finally(() => {
          if (pending.get(k) === p) pending.delete(k);
        }).catch(() => {});
      }
      b = await pending.get(k);
    }
    try {
      await store.save(k, b);
      diskWarning = "";
    } catch (e) {
      diskWarning = e.message;
      if (strict) throw e;
    }
    return { m, buf: b, k };
  }
  const settings = () => ({
    height: +$("height").value,
    width: 12,
    filter: $("tubeFilter").value,
    density: +$("tubeDensity").value,
    threshold: +$("tubeThreshold").value,
    color: $("tubeColor").value,
    colorMax: +$("tubeColorMax").value,
  });
  const key = (s) => JSON.stringify(s);
  async function build(buf, s) {
    return (await meshWorker({ type: "geometry", buf, settings: s })).g;
  }
  async function load(model, t) {
    const p = await packet(model, t),
      s = settings();
    return { ...p, model, t, g: await build(p.buf, s), gkey: key(s) };
  }
  async function precalculate(model, count, { signal, onProgress = () => {} } = {}) {
    const m = await windMeta(model);
    if (count !== m.frames.length) throw Error("Cantidad de plazos tubular incompatible");
    const check = () => {
      if (signal?.aborted) throw new DOMException("Precarga cancelada", "AbortError");
    };
    check();
    await store.prune(store.url(model, m, 0));
    let next = 0,
      done = 0,
      failed = false;
    onProgress({ done, total: count });
    async function run() {
      try {
        while (next < count && !failed) {
          check();
          const t = next++;
          await packet(model, t, true);
          done++;
          onProgress({ done, total: count });
        }
      } catch (e) {
        failed = true;
        throw e;
      }
    }
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(cpuSlots, count) }, run),
    );
    const fail = results.find((r) => r.status === "rejected");
    if (fail) throw fail.reason;
    check();
    for (let t = 0; t < count; t++) {
      check();
      if (!(await store.has(store.url(model, m, t))))
        throw Error("El navegador retiró un plazo de tubos de la caché");
    }
    return { total: count };
  }
  function asGeometry(data) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(data.positions, 3));
    g.setAttribute("normal", new T.BufferAttribute(data.normals, 3));
    g.setAttribute("color", new T.BufferAttribute(data.colors, 3));
    g.setAttribute("flow", new T.BufferAttribute(data.flow, 2));
    g.setIndex(new T.BufferAttribute(data.indices, 1));
    for (const [name, d] of [
      ["position", 3],
      ["normal", 3],
      ["color", 3],
      ["flow", 2],
    ]) {
      const src =
        name === "position"
          ? "positions"
          : name === "normal"
            ? "normals"
            : name === "color"
              ? "colors"
              : "flow";
      g.setAttribute(
        name + "B",
        data[src + "B"] ? new T.BufferAttribute(data[src + "B"], d) : g.getAttribute(name),
      );
    }
    if (data.fade) g.setAttribute("fadeAB", new T.BufferAttribute(data.fade, 2));
    g.computeBoundingSphere();
    return g;
  }
  function swap(g, visible) {
    if (mesh) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    mesh = new T.Mesh(g, mat);
    mesh.renderOrder = 3;
    mesh.userData.visibleTubes = visible;
    scene.add(mesh);
  }
  function clearTransition() {
    if (transition) {
      scene.remove(transition.mesh);
      if (transition.morph) transition.mesh.geometry.dispose();
      transition = null;
    }
    if (mesh) mesh.visible = true;
    mat.uniforms.tubeAlpha.value = 1;
  }
  function clearWarm() {
    clearTransition();
    transitionFailed = null;
    if (staged) staged.g.dispose();
    staged = null;
  }
  function showTransition(blend) {
    if (mesh) mesh.visible = true;
    mat.uniforms.tubeAlpha.value = 1;
    if (!transition) return;
    const o = transition.mesh;
    o.visible = blend > 0;
    if (!o.visible) return;
    if (transition.morph) {
      if (mesh) mesh.visible = false;
      morphMat.uniforms.tubeBlend.value = blend;
    } else {
      if (mesh) mesh.visible = blend < 1;
      mat.uniforms.tubeAlpha.value = 1 - blend;
      nextMat.uniforms.tubeAlpha.value = blend;
    }
  }
  function transitionState() {
    if (
      !current ||
      !staged ||
      staged.p.model !== current.model ||
      staged.p.t !== current.t + 1 ||
      staged.p.m.forecast_date !== current.m.forecast_date
    )
      return "unavailable";
    const s = settings(),
      k = key(s);
    if (transition?.key === k) return "ready";
    if (transitionFailed === k || (lastError && gkey !== k)) return "unavailable";
    if (transitionJob || gkey !== k) return "pending";
    const job = { a: current, b: staged, k };
    transitionJob = job;
    const limit = (matchMedia("(max-width:700px)").matches ? 40 : 96) * 1024 * 1024;
    meshWorker({
      type: "morph",
      buf: current.buf,
      next: staged.p.buf,
      settings: s,
      limit,
      refreshNext: staged.k !== k,
    })
      .then(({ g, next }) => {
        if (
          current !== job.a ||
          staged !== job.b ||
          key(settings()) !== k ||
          gkey !== k ||
          $("timeMode").value !== "continuous"
        )
          return;
        clearTransition();
        if (next) {
          const geometry = asGeometry(next);
          staged.g.dispose();
          staged.g = geometry;
          staged.k = k;
          staged.visible = next.visible;
          staged.p.g = next;
          staged.p.gkey = k;
        }
        const o = new T.Mesh(g ? asGeometry(g) : staged.g, g ? morphMat : nextMat);
        o.renderOrder = 3;
        o.frustumCulled = false;
        o.visible = false;
        scene.add(o);
        transition = { mesh: o, morph: !!g, key: k, matched: g?.matched || 0 };
      })
      .catch((e) => {
        if (
          current !== job.a ||
          staged !== job.b ||
          key(settings()) !== k ||
          $("timeMode").value !== "continuous"
        )
          return;
        console.warn("Transición tubular:", e);
        clearTransition();
        if (staged.k === k) {
          const o = new T.Mesh(staged.g, nextMat);
          o.renderOrder = 3;
          o.visible = false;
          o.frustumCulled = false;
          scene.add(o);
          transition = { mesh: o, morph: false, key: k, matched: 0 };
        } else transitionFailed = k;
      })
      .finally(() => {
        if (transitionJob === job) transitionJob = null;
      });
    return "pending";
  }
  function warm(p) {
    clearWarm();
    staged = { p, k: p.gkey, g: asGeometry(p.g), visible: p.g.visible };
  }
  function show(p) {
    clearTransition();
    transitionFailed = null;
    if (!p) {
      if (mesh) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        mesh = null;
      }
      current = null;
      clearWarm();
      gkey = requested = "";
      return;
    }
    current = p;
    gkey = p.gkey;
    requested = "";
    changeSince = performance.now();
    if (staged?.p === p) {
      swap(staged.g, staged.visible);
      staged = null;
    } else {
      clearWarm();
      swap(asGeometry(p.g), p.g.visible);
    }
    lastError = "";
  }
  function draw(blend = 0) {
    if (!current) return;
    const phase = (performance.now() * 0.00025) % 1,
      flow = $("tubeFlow").checked ? 1 : 0;
    for (const m of [mat, morphMat, nextMat]) {
      m.uniforms.flowPhase.value = phase;
      m.uniforms.showFlow.value = flow;
    }
    if ($("timeMode").value === "native") {
      if (transition) clearTransition();
      transitionFailed = null;
    } else showTransition(blend);
    const s = settings(),
      k = key(s);
    if (k === gkey) {
      requested = "";
      return;
    }
    if (k !== requested) {
      requested = k;
      changeSince = performance.now();
      lastError = "";
    }
    if (meshPending || performance.now() - changeSince < 100 || lastError) return;
    const p = current;
    meshPending = true;
    build(p.buf, s)
      .then((data) => {
        if (current !== p || key(settings()) !== k) return;
        swap(asGeometry(data), data.visible);
        gkey = k;
        requested = "";
      })
      .catch((e) => {
        if (current === p && key(settings()) === k) {
          lastError = e.message;
          console.warn("Geometría tubular:", e);
        }
      })
      .finally(() => {
        meshPending = false;
      });
  }
  return {
    load,
    show,
    draw,
    warm,
    clearWarm,
    precalculate,
    transitionState,
    diagnostics: () => {
      if (!current) return [];
      const h = new Uint32Array(current.buf, 0, HEADER);
      return [
        `${mesh?.userData.visibleTubes || 0} tubos · ${mesh?.geometry.index.count / 3 || 0} triángulos · ${h[1]} líneas retenidas`,
        `Semillas ${h[3]} · extensión ${h[6]} · integración ${h[7]} ms (al calcular) · workers máx. ${cpuSlots}`,
        ...(transition
          ? [
              transition.morph
                ? "Transición visual · " + transition.matched + " tubos emparejados"
                : "Transición visual · desvanecimiento",
            ]
          : transitionJob
            ? ["Preparando transición visual…"]
            : []),
        ...(meshPending ? ["Actualizando geometría…"] : []),
        ...(lastError ? [lastError] : []),
        ...(diskWarning ? ["Caché tubular: " + diskWarning] : []),
      ];
    },
  };
}
