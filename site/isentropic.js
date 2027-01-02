import { scalarLoader } from "./data.js?v=194";
import { contours, lineLayer, contourLabels } from "./contours.js?v=194";

import { HEIGHT_PALETTE, paletteTable } from "./height_palette.js?v=194";

const NX = 277,
  NY = 201,
  N = NX * NY,
  NZ = 45;
function sampled(edges, anchors) {
  return edges.slice(0, -1).map((lo, i) => {
    const x = i === 0 ? edges[0] : i === edges.length - 2 ? edges.at(-1) : (lo + edges[i + 1]) / 2;
    let j = 0;
    while (j < anchors.length - 2 && x > anchors[j + 1][0]) j++;
    const [a, c] = anchors[j],
      [b, d] = anchors[j + 1],
      t = (x - a) / (b - a);
    return (
      "#" +
      [1, 3, 5]
        .map((k) =>
          Math.round(
            parseInt(c.slice(k, k + 2), 16) * (1 - t) + parseInt(d.slice(k, k + 2), 16) * t,
          )
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  });
}
const rhEdges = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const windEdges = [0, 5, 10, 20, 30, 40, 50, 60];
const palettes = {
  rh: {
    title: "Humedad relativa · %",
    edges: rhEdges,
    colors: sampled(rhEdges, [
      [0, "#b86b26"],
      [50, "#e8d44d"],
      [80, "#19bfa6"],
      [100, "#6133e0"],
    ]),
    ticks: [0, 20, 40, 60, 80, 100],
  },
  p: {
    title: "Presión · hPa",
    edges: [50, 100, 200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 900, 1000],
    colors: [
      "#49466d",
      "#59577c",
      "#626b8e",
      "#6884a0",
      "#759aab",
      "#87a9b0",
      "#9ab8b5",
      "#b0c4b9",
      "#c7ccb6",
      "#d9c9a7",
      "#d1b491",
      "#c19b7d",
      "#aa8069",
    ],
    ticks: [50, 300, 500, 700, 1000],
  },
  h: HEIGHT_PALETTE,
  speed: {
    title: "Rapidez · m/s",
    edges: windEdges,
    colors: sampled(windEdges, [
      [0, "#67e8fa"],
      [20, "#66e6a8"],
      [40, "#f8e16a"],
      [60, "#fb7655"],
    ]),
    ticks: [0, 10, 20, 30, 40, 50, 60],
  },
};
const pct = (x, lo, hi) => (100 * (x - lo)) / (hi - lo);

export const ISENTROPIC_LEGENDS = Object.fromEntries(
  Object.entries(palettes).map(([k, v]) => {
    const lo = v.edges[0],
      hi = v.edges.at(-1);
    const stops = v.colors.flatMap((c, i) => [
      c + " " + pct(v.edges[i], lo, hi) + "%",
      c + " " + pct(v.edges[i + 1], lo, hi) + "%",
    ]);
    const ticks = v.ticks.map((x) => [
      k === "h" ? String(x / 1000) : k === "speed" && x === 60 ? "60+" : String(x),
      pct(x, lo, hi),
    ]);
    return [
      k,
      { title: v.title, ticks, gradient: "linear-gradient(90deg," + stops.join(",") + ")" },
    ];
  }),
);

function textureTables(T) {
  return Object.fromEntries(Object.entries(palettes).map(([k, v]) => [k, paletteTable(T, v)]));
}
const finite = Number.isFinite;
const lerp = (a, b, f) =>
  f <= 0 ? a : f >= 1 ? b : finite(a) && finite(b) ? a + (b - a) * f : NaN;

export function createIsentropic(T, get, scene, $, loadWind, makeWind) {
  const loadT = scalarLoader(get, "temperature_volume", [NZ, NY, NX]),
    loadRH = scalarLoader(get, "rh", [NZ, NY, NX]);
  const cache = new Map(),
    pending = new Map(),
    tables = textureTables(T);
  let worker = null,
    serial = 0,
    wind = null,
    windPack = null,
    pack = null,
    lastStep = 0,
    acc = 0;

  function frame(model, m, k, temperature, humidity, windBuffer, thetas) {
    const key = (theta) => [model, m.forecast_date, k, theta].join(":");
    const missing = thetas.filter((theta) => !cache.has(key(theta)));
    if (missing.length) {
      if (!worker) {
        worker = new Worker(new URL("./isentropic_worker.js?v=194", import.meta.url), {
          type: "module",
        });
        worker.onmessage = ({ data }) => {
          const j = pending.get(data.id);
          if (!j) return;
          pending.delete(data.id);
          data.error ? j.reject(Error(data.error)) : j.resolve(data.result);
        };
        worker.onerror = (e) => {
          const old = worker;
          worker = null;
          old.terminate();
          for (const j of pending.values()) j.reject(Error(e.message || "Error isentrópico"));
          pending.clear();
        };
      }
      const id = ++serial;
      const job = new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        try {
          worker.postMessage({ id, temperature, humidity, wind: windBuffer, thetas: missing });
        } catch (e) {
          pending.delete(id);
          reject(e);
        }
      });
      missing.forEach((theta, i) => {
        const k = key(theta),
          p = job.then((results) => results[i]);
        cache.set(k, p);
        p.catch(() => {
          if (cache.get(k) === p) cache.delete(k);
        });
      });
    }
    const result = thetas.map((theta) => cache.get(key(theta)));
    thetas.forEach((theta, i) => {
      const k = key(theta);
      cache.delete(k);
      cache.set(k, result[i]);
    });
    while (cache.size > 16) cache.delete(cache.keys().next().value);
    return Promise.all(result);
  }

  async function load(model, t, c) {
    const thetas = c.isentropicLevels;
    if (
      !Array.isArray(thetas) ||
      thetas.length < 1 ||
      thetas.length > 4 ||
      new Set(thetas).size !== thetas.length ||
      thetas.some((x) => !Number.isInteger(x) || x < 280 || x > 380 || x % 5)
    )
      throw Error("Niveles isentrópicos inválidos");
    const m = await get("site/assets/" + model + "/temperature_volume/meta.json?v=90", true);
    if (!Array.isArray(m.times) || t < 0 || t >= m.times.length)
      throw Error("Plazo isentrópico inválido");
    const next = Math.min(t + 1, m.times.length - 1);
    const cached = (k) =>
      thetas.map((theta) => cache.get([model, m.forecast_date, k, theta].join(":")));
    let aa = cached(t),
      bb = cached(next);
    if (aa.some((x) => !x) || bb.some((x) => !x)) {
      const [temp, rh, w] = await Promise.all([
        loadT(model, t),
        loadRH(model, t),
        loadWind(model, t),
      ]);
      for (const x of [rh.m, w.m]) {
        if (x.forecast_date !== temp.m.forecast_date || x.times.join() !== temp.m.times.join())
          throw Error("Corridas isentrópicas incompatibles");
      }
      aa = frame(model, m, t, temp.a, rh.a, w.a, thetas);
      bb = next === t ? aa : frame(model, m, next, temp.b, rh.b, w.b, thetas);
    } else {
      aa = Promise.all(aa);
      bb = Promise.all(bb);
    }
    const [a, b] = await Promise.all([aa, bb]);
    return { m, model, t, surfaces: thetas.map((theta, i) => ({ theta, a: a[i], b: b[i] })) };
  }

  function clearWind() {
    if (windPack) {
      wind.clear();
      windPack = null;
    }
  }

  function surface() {
    const lines = lineLayer(T, scene, false),
      labels = contourLabels(T, scene, (v) => v + " hPa");
    let o = null;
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
        o.p = p;
        o.key = "";
        return;
      }
      const g = new T.BufferGeometry(),
        xyz = new Float32Array(N * 3);
      for (let y = 0; y < NY; y++)
        for (let x = 0; x < NX; x++) {
          const i = y * NX + x;
          xyz[3 * i] = -69 + x * 0.5;
          xyz[3 * i + 2] = 50 - y * 0.5;
        }
      g.setAttribute("position", new T.BufferAttribute(xyz, 3));
      g.setAttribute("bandValue", new T.BufferAttribute(new Float32Array(N), 1));
      g.setAttribute("bandValid", new T.BufferAttribute(new Float32Array(N), 1));
      g.setIndex(new T.BufferAttribute(new Uint32Array((NX - 1) * (NY - 1) * 6), 1));
      g.setDrawRange(0, 0);
      const mat = new T.ShaderMaterial({
        uniforms: { opacity: { value: 0.65 }, palette: { value: tables.p.texture } },
        vertexShader:
          "attribute float bandValue,bandValid;varying float vValue,vValid;void main(){vValue=bandValue;vValid=bandValid;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader:
          "uniform float opacity;uniform sampler2D palette;varying float vValue,vValid;void main(){float x=(clamp(vValue,0.,1.)*1023.+.5)/1024.;vec3 c=vValid>.999?texture2D(palette,vec2(x,.5)).rgb:vec3(.45);gl_FragColor=vec4(c,opacity);}",
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      });
      const mesh = new T.Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      scene.add(mesh);
      o = { p, mesh, key: "", last: 0, blend: 0, valid: 0 };
    }

    function draw(blend, limit) {
      if (!o) return;
      const now = performance.now(),
        scale = +$("height").value,
        b = blend;
      const field = $("isentropicColor").value,
        iso = $("isentropicContours").checked;
      const opacity = +$("isentropicOpacity").value / 100;
      o.mesh.material.uniforms.opacity.value = opacity;
      o.mesh.visible = opacity > 0;
      const key = [scale, b, field, iso, limit].join(":");

      if (key !== o.key && (!o.key || b !== o.blend || now - o.last >= 150)) {
        o.key = key;
        o.last = now;
        o.blend = b;
        const g = o.mesh.geometry,
          pos = g.attributes.position,
          values = g.attributes.bandValue,
          mask = g.attributes.bandValid;
        const h = new Float32Array(N),
          pressure = new Float32Array(N),
          table = tables[field];
        o.mesh.material.uniforms.palette.value = table.texture;
        const a = o.p.a,
          z = o.p.b;
        let valid = 0;
        for (let i = 0; i < N; i++) {
          const height = (h[i] = lerp(a.h[i], z.h[i], b));
          pressure[i] = lerp(a.p[i], z.p[i], b);
          const value = lerp(a[field][i], z[field][i], b);
          pos.setY(i, finite(height) ? (height * scale) / 111000 : 0);
          if (finite(height)) valid++;
          values.setX(i, finite(value) ? (value - table.lo) / (table.hi - table.lo) : 0);
          mask.setX(i, finite(value) ? 1 : 0);
        }
        const idx = g.index.array;
        let n = 0;
        for (let y = 0; y < NY - 1; y++)
          for (let x = 0; x < NX - 1; x++) {
            const i = y * NX + x,
              j = i + NX;
            if (!finite(h[i]) || !finite(h[i + 1]) || !finite(h[j]) || !finite(h[j + 1])) continue;
            idx[n++] = i;
            idx[n++] = i + 1;
            idx[n++] = j;
            idx[n++] = i + 1;
            idx[n++] = j + 1;
            idx[n++] = j;
          }
        pos.needsUpdate = values.needsUpdate = mask.needsUpdate = g.index.needsUpdate = true;
        g.setDrawRange(0, n);
        o.valid = valid;
        if (iso) {
          const r = contours(
            NX,
            NY,
            pressure,
            h.map((v) => v + 60),
            50,
            scale,
            () => [0.025, 0.035, 0.05],
          );
          lines.set(r, 2.1);
          labels.show(r.labels, limit);
        } else {
          lines.clear();
          labels.hide();
        }
      }

      return o.blend;
    }
    return {
      show,
      draw,
      info: () =>
        o ? o.p.theta + " K: " + o.valid.toLocaleString("es-PE") + " puntos válidos" : "",
    };
  }

  const slots = [];
  function show(p) {
    const keep = !!(
      p &&
      windPack &&
      p.model === windPack.model &&
      p.m.forecast_date === windPack.m.forecast_date &&
      (p.t === windPack.t || p.t === windPack.t + 1) &&
      p.surfaces.map((x) => x.theta).join() === windPack.surfaces.map((x) => x.theta).join()
    );
    if (!keep) {
      clearWind();
      lastStep = 0;
      acc = 0;
    }
    pack = p;
    const surfaces = p?.surfaces || [];
    while (slots.length < surfaces.length) slots.push(surface());
    slots.forEach((s, i) => s.show(surfaces[i] || null));
    if (!p) $("isentropicStatus").textContent = "";
  }

  function draw(blend) {
    if (!pack) return;
    const count = pack.surfaces.length;
    const limit = Math.floor(24 / count);
    const b = slots[0].draw(blend, limit);
    for (let i = 1; i < count; i++) slots[i].draw(blend, limit);
    const status =
      " · " +
      slots
        .slice(0, count)
        .map((s) => s.info())
        .join(" | ");
    if ($("isentropicStatus").textContent !== status) $("isentropicStatus").textContent = status;
    if (!$("isentropicWind").checked) {
      clearWind();
      lastStep = 0;
      acc = 0;
      return;
    }
    if (windPack !== pack) {
      const reset = !windPack;
      wind = wind || makeWind();
      wind.show(
        {
          vol: null,
          levels: pack.surfaces.map((p) => String(p.theta)),
          model: pack.model,
          n: Math.floor((matchMedia("(max-width:700px)").matches ? 800 : 1500) / count),
          packs: pack.surfaces.map((p) => ({
            m: {
              shape: [NY, NX],
              components: ["u", "v", "h"],
              scales: [0.1, 0.1, 1],
              missing_value: -32768,
            },
            a: p.a.flow.buffer,
            b: p.b.flow.buffer,
          })),
        },
        reset,
      );
      windPack = pack;
    }
    const now = performance.now(),
      elapsed = lastStep ? Math.min(0.1, (now - lastStep) / 1000) : 1 / 30;
    lastStep = now;
    acc = Math.min(0.1, acc + elapsed);
    const steps = Math.min(2, Math.floor((acc + 1e-9) * 30));
    for (let i = 0; i < steps; i++) wind.step(b, 1 / 30);
    acc = Math.max(0, acc - steps / 30);
    wind.draw(b);
    wind.updateView(now);
  }
  return {
    load,
    show,
    draw,
    diagnostics: () =>
      pack
        ? "Isentrópica " +
          pack.surfaces.map((p) => p.theta).join(" / ") +
          " K · reconstrucción 500 m"
        : "",
  };
}
