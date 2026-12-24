import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
export { contours } from "./contour_core.js?v=194";
const groups = new Set();
export function layoutContourLabels(T, camera, viewport) {
  camera.updateMatrixWorld();
  const occupied = [];
  const pt = new T.Vector3();
  for (const g of groups) {
    let count = 0;
    g.hide();
    for (const l of g.items) {
      if (count >= g.limit) break;
      pt.set(...l.position).project(camera);
      if (pt.z < -1 || pt.z > 1 || Math.abs(pt.x) > 0.94 || Math.abs(pt.y) > 0.94) continue;
      const x = ((pt.x + 1) * viewport.x) / 2,
        y = ((1 - pt.y) * viewport.y) / 2;
      const w = g.format(l.value).length * 7 + 12;
      if (occupied.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 12 && Math.abs(q.y - y) < 28))
        continue;
      occupied.push({ x, y, w });
      g.place(count++, l);
    }
  }
}
export function lineLayer(T, scene, halo = false) {
  let line = null,
    outline = null;
  const mat = new LineMaterial({
    vertexColors: true,
    linewidth: 1.5,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  });
  const border = new LineMaterial({
    color: 0xf4f8ff,
    linewidth: 2.4,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  function clear() {
    if (line) {
      scene.remove(line);
      if (outline) scene.remove(outline);
      line.geometry.dispose();
      line = outline = null;
    }
  }
  function width(v) {
    mat.linewidth = v;
    border.linewidth = v + 0.8;
  }
  return {
    clear,
    width,
    set(result, w) {
      clear();
      if (!result.positions.length) return;
      const g = new LineSegmentsGeometry();
      g.setPositions(result.positions);
      g.setColors(result.colors);
      width(w);
      if (halo) {
        outline = new LineSegments2(g, border);
        outline.renderOrder = 3;
        scene.add(outline);
      }
      line = new LineSegments2(g, mat);
      line.renderOrder = 4;
      scene.add(line);
    },
  };
}
export function contourLabels(T, scene, format, options = {}) {
  const pool = [],
    textures = new Map();
  const group = {
    items: [],
    limit: 18,
    format,
    hide() {
      for (const s of pool) s.visible = false;
    },
    place(i, l) {
      const key = format(l.value);
      if (!textures.has(key)) {
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 64;
        const ctx = c.getContext("2d");
        ctx.font = "bold 27px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = options.thermal ? 6 : 5;
        ctx.strokeStyle = "#142333";
        ctx.strokeText(key, 128, 32);
        ctx.fillStyle = "#eaf4ff";
        ctx.fillText(key, 128, 32);
        textures.set(key, new T.CanvasTexture(c));
      }
      let s = pool[i];
      if (!s) {
        s = new T.Sprite(
          new T.SpriteMaterial({
            transparent: true,
            depthTest: true,
            depthWrite: false,
            sizeAttenuation: false,
          }),
        );
        s.scale.set(0.085, 0.02125, 1);
        s.renderOrder = 5;
        scene.add(s);
        pool.push(s);
      }
      const tex = textures.get(key);
      if (s.material.map !== tex) {
        s.material.map = tex;
        s.material.needsUpdate = true;
      }
      s.position.set(l.position[0], l.position[1] + 0.08, l.position[2]);
      s.visible = true;
    },
  };
  groups.add(group);
  return {
    hide() {
      group.items = [];
      group.hide();
    },
    show(labels, limit = 18) {
      group.items = labels;
      group.limit = limit;
    },
  };
}
