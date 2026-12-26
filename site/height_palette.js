export const HEIGHT_PALETTE = {
  title: "Altura geopotencial · km",
  edges: [0, 2000, 4000, 6000, 8000, 10000, 12000, 16000, 22000],
  colors: ["#173b32", "#235e45", "#318352", "#55a04a", "#90bd4b", "#bed66c", "#e1e99b", "#f4f5cf"],
  ticks: [0, 4000, 8000, 12000, 16000, 22000],
};

export function heightColor(value) {
  const { edges, colors } = HEIGHT_PALETTE;
  let i = 0;
  while (i < colors.length - 1 && value >= edges[i + 1]) i++;
  return [1, 3, 5].map((k) => parseInt(colors[i].slice(k, k + 2), 16) / 255);
}

export function paletteTable(T, v) {
  const size = 1024,
    lo = v.edges[0],
    hi = v.edges.at(-1);
  const data = new Uint8Array(size * 4);
  let i = 0;
  for (let j = 0; j < size; j++) {
    const x = lo + ((hi - lo) * j) / (size - 1);
    while (i < v.colors.length - 1 && x >= v.edges[i + 1]) i++;
    for (let c = 0; c < 3; c++)
      data[4 * j + c] = parseInt(v.colors[i].slice(1 + 2 * c, 3 + 2 * c), 16);
    data[4 * j + 3] = 255;
  }
  const texture = new T.DataTexture(data, size, 1, T.RGBAFormat, T.UnsignedByteType);
  texture.minFilter = texture.magFilter = T.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { lo, hi, texture };
}
