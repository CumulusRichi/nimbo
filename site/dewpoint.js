import { createScalar2D } from "./scalar2d.js?v=194";
const colors = ["#8c510a", "#d8b365", "#f6f1de", "#5ab4ac", "#01665e"];
export const gradient = "linear-gradient(90deg," + colors.join(",") + ")";
const rgb = colors.map(
  (h) =>
    "vec3(" +
    [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(6)).join(",") +
    ")",
);
const palette =
  rgb
    .slice(0, -1)
    .map(
      (c, i) =>
        `if(x<=${((i + 1) / 4).toFixed(2)})return mix(${c},${rgb[i + 1]},clamp((x-${(i / 4).toFixed(2)})*4.,0.,1.));`,
    )
    .join("") + `return ${rgb.at(-1)};`;
export const createDewpoint = (T, get, scene, floor, mask) =>
  createScalar2D(T, get, scene, floor, mask, "dewpoint", 40, palette, -40);
