// Marching squares: conservative four-corner validity, asymptotic saddle choice.
export function contours(nx, ny, values, heights, interval, scale, color) {
  const positions = [],
    colors = [],
    labels = [],
    valuesOut = [];
  let lastLabel = new Map(),
    colorCache = new Map();
  const point = (x, y, z) => [
    -69 + (x * 138) / (nx - 1),
    (z * scale) / 111000,
    50 - (y * 100) / (ny - 1),
  ];
  for (let y = 0; y < ny - 1; y++)
    for (let x = 0; x < nx - 1; x++) {
      const ids = [y * nx + x, y * nx + x + 1, (y + 1) * nx + x + 1, (y + 1) * nx + x],
        v = ids.map((i) => values[i]),
        h = ids.map((i) => heights[i]);
      if (!v.every(Number.isFinite) || !h.every(Number.isFinite)) continue;
      const min = Math.min(...v),
        max = Math.max(...v);
      if (min === max) continue;
      for (let c = Math.ceil(min / interval) * interval; c <= max; c += interval) {
        const e = [],
          xy = [
            [x, y],
            [x + 1, y],
            [x + 1, y + 1],
            [x, y + 1],
          ];
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          if (v[i] <= c === v[j] <= c) continue;
          const f = (c - v[i]) / (v[j] - v[i]);
          e.push(
            point(
              xy[i][0] + f * (xy[j][0] - xy[i][0]),
              xy[i][1] + f * (xy[j][1] - xy[i][1]),
              h[i] + f * (h[j] - h[i]),
            ),
          );
        }
        if (e.length !== 2 && e.length !== 4) continue;
        const pairs =
          e.length === 2
            ? [[0, 1]]
            : (v[0] - c) * (v[2] - c) - (v[1] - c) * (v[3] - c) >= 0
              ? [
                  [0, 1],
                  [2, 3],
                ]
              : [
                  [0, 3],
                  [1, 2],
                ];
        if (!colorCache.has(c)) colorCache.set(c, color(c));
        const rgb = colorCache.get(c);
        for (const [i, j] of pairs) {
          positions.push(...e[i], ...e[j]);
          valuesOut.push(c);
          colors.push(...rgb, ...rgb);
          const p = e[i].map((v, k) => (v + e[j][k]) / 2),
            k = c + ":" + Math.floor((p[0] + 69) / 22) + ":" + Math.floor((p[2] + 50) / 22);
          if (!lastLabel.has(k)) {
            lastLabel.set(k, true);
            labels.push({ value: c, position: p, color: rgb });
          }
        }
      }
    }
  return { positions, colors, labels, values: valuesOut };
}
