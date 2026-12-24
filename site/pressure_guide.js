// A single ISA reference ruler anchored to a world-space corner of the domain.
// Heights are approximate geopotential metres, not model isobaric surfaces.
export function createPressureGuide(T, camera, $) {
  const svg = $("isobarGuide"),
    ns = "http://www.w3.org/2000/svg";
  const levels = [
    [1000, 111],
    [925, 762],
    [850, 1457],
    [700, 3012],
    [600, 4206],
    [500, 5574],
    [400, 7185],
    [300, 9164],
    [250, 10363],
    [200, 11784],
    [150, 13608],
    [100, 16180],
    [50, 20576],
  ];
  const corners = [
      [-69, -50],
      [-69, 50],
      [69, -50],
      [69, 50],
    ],
    v = new T.Vector3();
  let previous = -1,
    lastKey = "",
    lastUpdate = -Infinity;
  function element(tag, attrs, text) {
    const el = document.createElementNS(ns, tag);
    for (const [k, val] of Object.entries(attrs)) el.setAttribute(k, String(val));
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function update(force = false) {
    if (!$("showIsobars").checked) {
      if (!svg.hasAttribute("hidden")) {
        svg.setAttribute("hidden", "");
        lastKey = "";
        previous = -1;
      }
      return;
    }
    const now = performance.now();
    if (!force && now - lastUpdate < 32) return;
    lastUpdate = now;
    if (svg.hasAttribute("hidden")) svg.removeAttribute("hidden");
    const rect = svg.getBoundingClientRect(),
      w = rect.width,
      h = rect.height,
      scale = Number($("height").value) / 111000;
    if (!w || !h) return;
    camera.updateMatrixWorld();
    const obstacles = [
      "heightControl",
      "legendStack",
      "forecastStamp",
      "mapLoading",
      "error",
      "badge",
    ]
      .map((id) => $(id))
      .filter((el) => el && !el.hidden && el.getClientRects().length && el.textContent.trim())
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          l: r.left - rect.left - 6,
          r: r.right - rect.left + 6,
          t: r.top - rect.top - 6,
          b: r.bottom - rect.top + 6,
        };
      })
      .filter((r) => r.r > r.l + 12 && r.b > r.t + 12);
    const key = [
      w,
      h,
      scale,
      ...camera.matrixWorld.elements,
      ...camera.projectionMatrix.elements,
      ...obstacles.flatMap((r) => [r.l, r.r, r.t, r.b]),
    ]
      .map((n) => n.toFixed(4))
      .join(",");
    if (key === lastKey) return;
    lastKey = key;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    function project(x, y, z) {
      v.set(x, y, z).project(camera);
      return { x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2, z: v.z };
    }
    const visible = (p) =>
      p.z >= -1 && p.z <= 1 && p.x > 5 && p.x < w - 5 && p.y > 5 && p.y < h - 5;
    const blocked = (p, side = 0) =>
      obstacles.some(
        (r) =>
          p.x + (side < 0 ? -42 : -4) < r.r &&
          p.x + (side > 0 ? 42 : 4) > r.l &&
          p.y + 7 > r.t &&
          p.y - 7 < r.b,
      );
    const center = project(0, 0, 0),
      candidates = [];
    for (let i = 0; i < corners.length; i++) {
      const [x, z] = corners[i],
        base = project(x, 0.045, z),
        top = project(x, 20576 * scale, z),
        side = base.x < center.x ? -1 : 1;
      const ticks = levels.map(([p, m]) => ({ p, ...project(x, m * scale, z) }));
      const good = ticks.filter(
        (t) =>
          visible(t) &&
          !blocked(t, side) &&
          t.x + (side < 0 ? -42 : 42) > 4 &&
          t.x + (side < 0 ? -42 : 42) < w - 4,
      );
      const score =
        good.length * 10 +
        (visible(base) ? 12 : 0) +
        (visible(top) ? 8 : 0) +
        (Math.abs(base.x - center.x) / Math.max(w, 1)) * 20 +
        (i === previous ? 3 : 0);
      // Reject corners that would cross the legends or controls.
      if (!good.length || [base, top, ...ticks].some((t) => visible(t) && blocked(t))) continue;
      candidates.push({ i, base, top, side, ticks, good, score });
    }
    candidates.sort((a, b) => b.score - a.score);
    const c = candidates[0];
    svg.replaceChildren();
    if (!c) return;
    previous = c.i;
    const frag = document.createDocumentFragment();
    frag.append(element("line", { x1: c.base.x, y1: c.base.y, x2: c.top.x, y2: c.top.y }));
    const labels = [];
    for (const t of c.ticks) {
      if (!visible(t) || blocked(t)) continue;
      frag.append(element("line", { x1: t.x - 3, y1: t.y, x2: t.x + 3, y2: t.y }));
      if (!c.good.includes(t) || labels.some((p) => Math.hypot(p.x - t.x, p.y - t.y) < 15))
        continue;
      labels.push(t);
      frag.append(
        element(
          "text",
          { x: t.x + c.side * 6, y: t.y + 3, "text-anchor": c.side < 0 ? "end" : "start" },
          t.p,
        ),
      );
    }
    if (visible(c.top) && !blocked({ x: c.top.x, y: c.top.y - 13 }, c.side))
      frag.append(
        element(
          "text",
          { x: c.top.x + c.side * 5, y: c.top.y - 11, "text-anchor": c.side < 0 ? "end" : "start" },
          "hPa ≈",
        ),
      );
    svg.append(frag);
  }
  return { update };
}
