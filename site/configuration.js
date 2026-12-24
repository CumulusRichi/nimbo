export const TUBE_COLORS = {
  omega: [0.1, 2, 0.1, 0.5],
  vort: [2, 40, 2, 10],
  div: [2, 40, 2, 10],
  speed: [15, 90, 15, 60],
};

export const TUBE_FILTERS = {
  all: ["Sin umbral", 0, 1, 0],
  up: ["Ascenso neto · hPa", 200, 5, 30],
  down: ["Descenso neto · hPa", 200, 5, 30],
  rotation: ["Rotación anticiclónica · 10⁻⁵ s⁻¹", 20, 0.5, 2],
  cyclone: ["Rotación ciclónica · 10⁻⁵ s⁻¹", 20, 0.5, 2],
  jet: ["Rapidez media · m/s", 100, 1, 30],
  convergence: ["Convergencia media · 10⁻⁵ s⁻¹", 40, 0.5, 2],
  divergence: ["Divergencia media · 10⁻⁵ s⁻¹", 40, 0.5, 2],
};

const ids = `
pwatMin precipitationMin baseOpacity pressureFill
tempColorGain tempSmooth tempContours
dewpointColorGain dewpointContours
surfaceWindMin surfaceLength surfaceSpeed coverage
freezeOpacity cloudMin cloudOpacity cloudElevation
isentropicColor isentropicOpacity isentropicContours isentropicWind
isentropicSpeed
geopotentialInterval geopotentialWind geopotentialSpeed
pressureWindMin pressureLength pressureSpeed
thermalMapOpacity thermalColorGain thermalContourInterval thermalMapFill
windRepresentation tubeFilter tubeThreshold tubeColor tubeColorMax tubeDensity tubeFlow
windMin length speed
rhRepresentation rhDensity rhBottom rhTop
thermalRepresentation thermalDensity thermalBottom thermalTop
vortRepresentation vortMin vortDensity vortSignSlider
advRepresentation advMin advDensity advSign
omegaMin omegaDensity omegaSign
terrain borders regionalCapitals maxVolumeQuality height showIsobars
`
  .trim()
  .split(/\s+/);

const levelClasses = {
  pressure: "pressureLevel",
  thermal: "thermalLevel",
  seed: "seedLevel",
  isentropic: "isentropicLevel",
  geopotential: "geopotentialLevel",
};

const layerAttrs = {
  "2d": "layer2d",
  "2.5d": "layer25d",
  "3d": "layer3d",
};

const speedIds = ["speed", "surfaceSpeed", "pressureSpeed", "isentropicSpeed", "geopotentialSpeed"];
const heightValues = [10, 30, 60, 100, 200, 500];
const own = (o, k) => Object.hasOwn(o, k);

function fail(path) {
  throw Error("Valor no válido: " + path);
}

function object(o, path, keys) {
  if (!o || typeof o !== "object" || Array.isArray(o)) fail(path);
  for (const k of Object.keys(o)) {
    if (!keys.includes(k)) fail(path + "." + k);
  }
  return o;
}

function numeric(v, min, max, step, path) {
  if (
    typeof v !== "number" ||
    !Number.isFinite(v) ||
    v < min - 1e-8 ||
    v > max + 1e-8 ||
    Math.abs((v - min) / step - Math.round((v - min) / step)) > 1e-7
  )
    fail(path);
  return v;
}

function vector(v, path) {
  if (
    !Array.isArray(v) ||
    v.length !== 3 ||
    v.some((x) => typeof x !== "number" || !Number.isFinite(x) || Math.abs(x) > 10000)
  )
    fail(path);
  return [...v];
}

export function initConfiguration({
  $,
  camera,
  controls,
  speeds,
  bands,
  getLayers,
  setLayers,
  stop,
  finish,
}) {
  const el = (id) => $(id === "height" ? "heightSlider" : id);

  const boxes = (k) => [...document.querySelectorAll("." + levelClasses[k])];

  const read = (id) => {
    const e = el(id);
    if (id === "height") return heightValues[+e.value];
    if (speedIds.includes(id)) return speeds[+e.value];
    return e.type === "checkbox" ? e.checked : e.type === "range" ? +e.value : e.value;
  };

  const capture = () => ({
    version: 1,
    layers: getLayers(),
    controls: Object.fromEntries(ids.map((id) => [id, read(id)])),
    levels: Object.fromEntries(
      Object.keys(levelClasses).map((k) => [
        k,
        boxes(k)
          .filter((e) => e.checked)
          .map((e) => +e.value),
      ]),
    ),
    bands: Object.fromEntries(Object.entries(bands).map(([k, b]) => [k, b.read()])),
    camera: {
      position: camera.position.toArray(),
      target: controls.target.toArray(),
    },
    theme: document.documentElement.dataset.theme === "light" ? "light" : "dark",
  });

  function validate(input) {
    object(input, "configuración", [
      "version",
      "layers",
      "controls",
      "levels",
      "bands",
      "camera",
      "theme",
    ]);

    if (input.version !== 1) fail("version (se requiere 1)");

    if (input.controls && typeof input.controls === "object" && !Array.isArray(input.controls)) {
      const old = { ...input.controls },
        legacy = old.isentropicLevel;
      if (Object.hasOwn(old, "isentropicLevel")) {
        if (!["string", "number"].includes(typeof legacy)) fail("controls.isentropicLevel");
        if (!input.levels || !Object.hasOwn(input.levels, "isentropic")) {
          input = { ...input, levels: { ...input.levels, isentropic: [Number(legacy)] } };
        }
      }
      delete old.isentropicLevel;
      delete old.isentropicWindMin;
      delete old.isentropicLength;
      delete old.geopotentialFill;
      delete old.geopotentialOpacity;
      input = { ...input, controls: old };
    }
    const current = capture();

    const layers = object(
      own(input, "layers") ? input.layers : {},
      "layers",
      Object.keys(layerAttrs),
    );

    const values = object(own(input, "controls") ? input.controls : {}, "controls", ids);

    const levels = object(
      own(input, "levels") ? input.levels : {},
      "levels",
      Object.keys(levelClasses),
    );

    const bandValues = object(own(input, "bands") ? input.bands : {}, "bands", Object.keys(bands));

    const view = object(own(input, "camera") ? input.camera : {}, "camera", ["position", "target"]);

    for (const [k, v] of Object.entries(layers)) {
      const allowed = [
        "none",
        ...[...document.querySelectorAll("[data-" + layerAttrs[k] + "]")].map(
          (b) => b.dataset[layerAttrs[k]],
        ),
      ];
      if (!allowed.includes(v)) fail("layers." + k);
    }

    for (const [k, v] of Object.entries(levels)) {
      const allowed = boxes(k).map((e) => +e.value);
      if (
        !Array.isArray(v) ||
        v.some((x) => !allowed.includes(x)) ||
        new Set(v).size !== v.length ||
        (["isentropic", "geopotential"].includes(k) && (v.length < 1 || v.length > 4))
      )
        fail("levels." + k);
    }

    for (const [id, v] of Object.entries(values)) {
      const e = el(id),
        path = "controls." + id;

      if (id === "height" || speedIds.includes(id)) {
        if (!(id === "height" ? heightValues : speeds).includes(v)) fail(path);
      } else if (e.type === "checkbox") {
        if (typeof v !== "boolean") fail(path);
      } else if (e.tagName === "SELECT") {
        if (typeof v !== "string" || ![...e.options].some((o) => o.value === v && !o.disabled))
          fail(path);
      } else if (e.type === "range") {
        let min = +e.min,
          max = +e.max,
          step = +(e.step || 1);

        if (id === "tubeThreshold") {
          const cfg =
            TUBE_FILTERS[
              own(values, "tubeFilter") ? values.tubeFilter : current.controls.tubeFilter
            ];
          if (!cfg) fail("controls.tubeFilter");
          [min, max, step] = [0, cfg[1], cfg[2]];
        }

        if (id === "tubeColorMax") {
          const cfg =
            TUBE_COLORS[own(values, "tubeColor") ? values.tubeColor : current.controls.tubeColor];
          if (!cfg) fail("controls.tubeColor");
          [min, max, step] = cfg;
        }

        numeric(v, min, max, step, path);
      } else fail(path);
    }

    const merged = { ...current.controls, ...values };

    for (const p of ["rh", "thermal"]) {
      if (merged[p + "Bottom"] >= merged[p + "Top"]) fail("intervalo vertical " + p);
    }

    const nextBands = {};

    for (const [p, v] of Object.entries(bandValues)) {
      object(v, "bands." + p, ["layer", "iso"]);

      const b = bands[p],
        n = { ...current.bands[p], ...v };

      numeric(n.layer, b.min, b.max - b.width, b.width, "bands." + p + ".layer");
      numeric(n.iso, b.min, b.max, 1, "bands." + p + ".iso");

      nextBands[p] = n;
    }

    const nextView = { ...current.camera, ...view };
    let cameraView = null;

    if (Object.keys(view).length) {
      const pos = vector(nextView.position, "camera.position");
      const target = vector(nextView.target, "camera.target");

      const d = Math.hypot(...pos.map((v, i) => v - target[i]));

      if (
        d < controls.minDistance - 1e-5 ||
        d > controls.maxDistance + 1e-5 ||
        (pos[1] - target[1]) / d < Math.cos(controls.maxPolarAngle) - 1e-5
      )
        fail("camera");

      cameraView = { pos, target };
    }

    if (own(input, "theme") && !["dark", "light"].includes(input.theme)) fail("theme");

    return {
      layers,
      values,
      levels,
      nextBands,
      view: cameraView,
      theme: input.theme,
    };
  }

  function notify(id, type) {
    el(id).dispatchEvent(new Event(type));
  }

  async function apply(input) {
    const c = validate(input);

    stop();

    setLayers({ ...getLayers(), ...c.layers });

    for (const [k, v] of Object.entries(c.levels)) {
      for (const e of boxes(k)) e.checked = v.includes(+e.value);
    }

    const values = c.values;

    const first = [
      "tubeFilter",
      "tubeColor",
      "rhRepresentation",
      "thermalRepresentation",
      "vortRepresentation",
      "advRepresentation",
    ];

    for (const id of first) {
      if (own(values, id) && read(id) !== values[id]) {
        el(id).value = values[id];
        notify(id, "change");
      }
    }

    const pairs = ["rhBottom", "rhTop", "thermalBottom", "thermalTop"];
    const deferred = [...first, ...pairs, "terrain"];

    for (const [id, v] of Object.entries(values)) {
      if (deferred.includes(id)) continue;

      const e = el(id);

      if (e.type === "checkbox") e.checked = v;
      else if (id === "height") e.value = heightValues.indexOf(v);
      else if (speedIds.includes(id)) e.value = speeds.indexOf(v);
      else e.value = String(v);

      if (id !== "windRepresentation") {
        notify(id, e.type === "range" ? "input" : "change");
      }
    }

    for (const id of pairs) {
      if (own(values, id)) el(id).value = String(values[id]);
    }

    for (const p of ["rh", "thermal"]) {
      if (own(values, p + "Bottom") || own(values, p + "Top")) {
        notify(p + "Bottom", "input");
      }
    }

    for (const [p, v] of Object.entries(c.nextBands)) {
      bands[p].write(v);
    }

    if (own(values, "terrain") && read("terrain") !== values.terrain) {
      el("terrain").value = values.terrain;
      notify("terrain", "change");
    }

    if (c.theme && document.documentElement.dataset.theme !== c.theme) {
      $("themeToggle").click();
    }

    if (c.view) {
      const damping = controls.enableDamping;

      controls.enableDamping = false;
      controls.update();

      camera.position.fromArray(c.view.pos);
      controls.target.fromArray(c.view.target);
      controls.update();

      controls.enableDamping = damping;
    }

    await finish();
  }

  const dialog = $("configDialog");
  const text = $("configText");
  const error = $("configError");
  const submit = $("configApply");

  let noticeTimer;

  function notice(msg) {
    const e = $("configNotice");
    e.textContent = msg;
    e.hidden = false;

    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      e.hidden = true;
    }, 3000);
  }

  function open(copy, content = "") {
    $("configTitle").textContent = copy ? "Copiar configuración" : "Cargar configuración";
    text.readOnly = copy;
    text.value = content;
    text.placeholder = copy ? "" : "Pega el JSON de NIMBO";
    submit.hidden = copy;
    error.textContent = "";

    dialog.showModal();
    text.focus();

    if (copy) text.select();
  }

  $("copyConfig").disabled = $("loadConfig").disabled = false;

  $("copyConfig").onclick = async () => {
    const json = JSON.stringify(capture(), null, 2);

    try {
      await navigator.clipboard.writeText(json);
      notice("Configuración copiada");
    } catch {
      open(true, json);
    }
  };

  $("loadConfig").onclick = () => open(false);
  $("configClose").onclick = () => dialog.close();

  submit.onclick = async () => {
    if (submit.disabled) return;

    try {
      if (text.value.length > 65536) throw Error("Configuración demasiado extensa");

      let input;
      try {
        input = JSON.parse(text.value);
      } catch {
        throw Error("JSON incorrecto");
      }

      submit.disabled = true;

      await apply(input);

      dialog.close();
      notice("Configuración aplicada");
    } catch (e) {
      error.textContent = e.message;
    } finally {
      submit.disabled = false;
    }
  };
}
