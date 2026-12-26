import { scalarLoader } from "./data.js?v=194";
import { contours, lineLayer, contourLabels } from "./contours.js?v=194";
export function createFreezingLevel(T, get, scene) {
  const load = scalarLoader(get, "freezing_level", [201, 277]);
  let o = null,
    last = -Infinity;
  const lines = lineLayer(T, scene),
    labels = contourLabels(T, scene, (v) => (v / 1000).toFixed(1) + " km");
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
      if (o.p.a === p.a && o.p.b === p.b) return;
      o.p = p;
      o.prev = "";
      o.maskKey = "";
      return;
    }
    const geom = new T.PlaneGeometry(138, 100, 276, 200);
    geom.rotateX(-Math.PI / 2);
    const gridIndex = geom.index.array.slice(),
      index = new T.BufferAttribute(new gridIndex.constructor(gridIndex.length), 1);
    index.setUsage(T.DynamicDrawUsage);
    geom.setIndex(index);
    geom.setDrawRange(0, 0);
    const mat = new T.ShaderMaterial({
      uniforms: { opacity: { value: 0.45 } },
      vertexShader: `varying float h;void main(){h=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float opacity;varying float h;void main(){gl_FragColor=vec4(vec3(.36,.73,.9),opacity);}`,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
    const mesh = new T.Mesh(geom, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
    o = { mesh, p, prev: "", maskKey: "", gridIndex };
  }

  function draw(blend) {
    if (!o) return;
    const scale = Number(document.getElementById("height").value),
      opacity = Number(document.getElementById("freezeOpacity").value) / 100,
      b = blend,
      key = scale + ":" + b;
    o.mesh.material.uniforms.opacity.value = opacity;
    if (key === o.prev) return;
    const now = performance.now();
    if (o.prev && b === o.blend && now - last < 150) return;
    last = now;
    o.prev = key;
    o.blend = b;
    const g = o.mesh.geometry,
      pos = g.attributes.position,
      n = 201 * 277,
      heights = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = o.p.a[i],
        c = o.p.b[i];
      heights[i] =
        b <= 0
          ? a === -32768
            ? NaN
            : 100 * a
          : b >= 1
            ? c === -32768
              ? NaN
              : 100 * c
            : a === -32768 || c === -32768
              ? NaN
              : 100 * (a * (1 - b) + c * b);
    }
    const maskKey = b <= 0 ? "a" : b >= 1 ? "b" : "ab";
    if (o.maskKey !== maskKey) {
      o.maskKey = maskKey;
      const idx = g.index.array,
        src = o.gridIndex,
        valid = (i) => Number.isFinite(heights[(200 - Math.floor(i / 277)) * 277 + (i % 277)]);
      let count = 0;
      for (let k = 0; k < src.length; k += 3)
        if (valid(src[k]) && valid(src[k + 1]) && valid(src[k + 2])) {
          idx[count++] = src[k];
          idx[count++] = src[k + 1];
          idx[count++] = src[k + 2];
        }
      g.index.needsUpdate = true;
      g.setDrawRange(0, count);
    }
    for (let i = 0; i < pos.count; i++) {
      const j = (200 - Math.floor(i / 277)) * 277 + (i % 277);
      pos.setY(i, Number.isFinite(heights[j]) ? (heights[j] * scale) / 111000 : 0);
    }
    pos.needsUpdate = true;
    const r = contours(277, 201, heights, heights, 500, scale, () => [0.48, 0.82, 0.98]);
    lines.set(r, 1.3);
    labels.show(r.labels, 35);
  }
  return { load, show, draw };
}
