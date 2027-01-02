import { createGeopotential } from "./geopotential.js?v=194";
import { initConfiguration, TUBE_FILTERS, TUBE_COLORS } from "./configuration.js?v=194";
import { createIsentropic, ISENTROPIC_LEGENDS } from "./isentropic.js?v=194";
import { initTheme } from "./theme.js?v=194";
import { initMobileUI } from "./mobile_ui.js?v=195";
import { createThermalMapControls } from "./temperature_pressure_ui.js?v=194";
import * as THREE from "three";
import { createPressureGuide } from "./pressure_guide.js?v=194";
import { createScene } from "./scene.js?v=194";
import { initTerrain } from "./terrain.js?v=194";
import { landMask } from "./landmask.js?v=194";
import { get } from "./data.js?v=194";
import { available as preloadAvailable, forecastPlan, preloadForecast } from "./preload.js?v=194";
import { createTemperature } from "./temperature.js?v=194";
import { createMSLP } from "./mslp.js?v=194";
import { createRH } from "./rh.js?v=194";
import { createPrecipitation, gradient as ppGradient } from "./precipitation.js?v=194";
import { createPWAT, gradient as pwGradient } from "./pwat.js?v=194";
import { createDewpoint, gradient as dewGradient } from "./dewpoint.js?v=194";
import { createTemperature3D } from "./temperature3d.js?v=194";
import { createTemperatureMaps } from "./temperature_pressure.js?v=194";
import { createTemperatureAdvection } from "./temperature_advection.js?v=194";
import { createOmega } from "./omega.js?v=194";
import { createWindTubes } from "./wind_tubes.js?v=194";
import { createCloudCover } from "./cloud_cover.js?v=194";
import { createVorticity } from "./vorticity.js?v=194";
import { createFreezingLevel } from "./freezing_level.js?v=194";
import { layoutContourLabels } from "./contours.js?v=194";
import { createWind, LEVELS, WIND_SPEEDS } from "./wind.js?v=194";
import { createGeography, createBorders } from "./geography.js?v=194";
import { createVolumeRenderer } from "./volume_resolution.js?v=194";
async function start() {
  const $ = (id) => document.getElementById(id);
  $("tempContours").checked = false;
  $("regionalCapitals").checked = false;
  $("borders").checked = true;
  $("maxVolumeQuality").checked = false;

  let starting = true;
  function startupProgress(value, text) {
    if (!starting) return;
    $("startupProgress").value = value;
    $("startupPercent").textContent = value + " %";
    $("startupText").textContent = text;
  }
  const yieldUI = () => new Promise((resolve) => setTimeout(resolve, 30));
  startupProgress(5, "Inicializando entorno gráfico");
  await yieldUI();
  $("togglePanel").onclick = () => {
    const hidden = $("panel").classList.toggle("collapsed");
    $("togglePanel").setAttribute("aria-expanded", String(!hidden));
  };
  for (const b of document.querySelectorAll("[data-model]"))
    b.onclick = () => {
      for (const x of document.querySelectorAll("[data-model]"))
        x.setAttribute("aria-pressed", String(x === b));
      $("model").value = b.dataset.model;
      $("model").dispatchEvent(new Event("change"));
    };
  for (const [attr, id] of [["terrain", "terrain"]]) {
    const buttons = document.querySelectorAll(`[data-${attr}]`);
    for (const b of buttons)
      b.onclick = () => {
        if ($(id).value === b.dataset[attr]) return;
        for (const x of buttons) x.setAttribute("aria-pressed", String(x === b));
        $(id).value = b.dataset[attr];
        $(id).dispatchEvent(new Event("change"));
      };
  }
  const W = 138,
    H = 100,
    X = (lon) => lon + 75,
    Z = (lat) => -20 - lat,
    STEP = 1 / 30;

  for (const [id, cls] of [
    ["levels", "seedLevel"],
    ["pressureLevels", "pressureLevel"],
    ["geopotentialLevels", "geopotentialLevel"],
  ]) {
    for (const level of LEVELS) {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = cls;
      box.value = level;
      box.checked = level === (cls === "geopotentialLevel" ? "500" : "925");
      label.append(box, level);
      $(id).append(label);
    }
  }
  for (let k = 280; k <= 380; k += 5) {
    const label = document.createElement("label"),
      box = document.createElement("input");
    box.type = "checkbox";
    box.className = "isentropicLevel";
    box.value = k;
    box.checked = k === 320;
    label.append(box, String(k));
    $("isentropicLevels").append(label);
  }
  const { scene, renderer, camera, controls, floor } = createScene($, W, H, X, Z);
  const volumeRenderer = createVolumeRenderer(THREE, renderer, scene, camera);
  const geography = createGeography($, scene, camera, renderer, floor, get);

  // Static double outline outside the domain; no additional textures or animation.
  for (const [margin, color, opacity] of [
    [0.08, 0x7c95a7, 0.85],
    [0.65, 0x324b60, 0.7],
  ]) {
    const x = W / 2 + margin,
      z = H / 2 + margin;
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-x, 0.045, -z),
      new THREE.Vector3(x, 0.045, -z),
      new THREE.Vector3(x, 0.045, z),
      new THREE.Vector3(-x, 0.045, z),
    ]);
    scene.add(
      new THREE.LineLoop(
        geometry,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
      ),
    );
  }

  const viewport = new THREE.Vector2();
  if (matchMedia("(max-width: 700px)").matches) renderer.setPixelRatio(1);
  initTheme(THREE, scene);
  initMobileUI();
  await yieldUI();
  await initTerrain($, scene, floor, W, H, get, startupProgress);
  startupProgress(76, "Preparando entorno meteorológico");
  await yieldUI();
  const mask = await landMask(THREE);
  const borders = createBorders($, scene, floor, mask);
  borders.update(true);
  const temperature = createTemperature(THREE, get, scene, floor, mask),
    pressure = createMSLP(THREE, get, scene, floor, mask),
    humidity = createRH(THREE, get, scene);
  const windEngines = Object.fromEntries(
    [
      ["surface", "surface"],
      ["pressure", "pressure"],
      ["volume", ""],
      ["geopotential", "geopotential"],
    ].map(([kind, prefix]) => {
      const controls = (id) =>
        prefix === "geopotential" && id === "windMin"
          ? { value: 0 }
          : prefix === "geopotential" && id === "length"
            ? { value: 30 }
            : $(
                prefix && ["windMin", "length", "speed"].includes(id)
                  ? prefix + id[0].toUpperCase() + id.slice(1)
                  : id,
              );
      return [kind, createWind({ get, scene, renderer, camera, viewport, $: controls })];
    }),
  );
  const extra2D = {
    precipitation: createPrecipitation(THREE, get, scene, floor, mask),
    pwat: createPWAT(THREE, get, scene, floor, mask),
    dewpoint: createDewpoint(THREE, get, scene, floor, mask),
  };
  const isentropic = createIsentropic(THREE, get, scene, $, windEngines.volume.loadVolume, () =>
    createWind({
      get,
      scene,
      renderer,
      camera,
      viewport,
      renderOrder: 5,
      $: (id) =>
        id === "windMin"
          ? { value: 0 }
          : id === "length"
            ? { value: 30 }
            : id === "speed"
              ? $("isentropicSpeed")
              : $(id),
    }),
  );
  const extra25D = {
    isentropic,
    geopotential: createGeopotential(THREE, scene, $, windEngines.geopotential.prepare),
    freezing_level: createFreezingLevel(THREE, get, scene),
    cloud_cover: createCloudCover(THREE, get, scene, floor),
    temperature_pressure: createTemperatureMaps(THREE, get, scene),
  };
  const extra3D = {
    temperature3d: createTemperature3D(THREE, get, scene),
    vorticity: createVorticity(THREE, get, scene),
    temperature_advection: createTemperatureAdvection(THREE, get, scene),
    omega: createOmega(THREE, get, scene),
  };
  const windTubes = createWindTubes(
    THREE,
    scene,
    $,
    windEngines.volume.loadVolume,
    windEngines.volume.windMeta,
  );
  let layer2D = "temperature",
    layer25D = "wind_pressure",
    layer3D = "none";
  const pressureGuide = createPressureGuide(THREE, camera, $);
  function setLegend(kind, title, ticks, note = "") {
    const layer2D = kind === "layer2D",
      layer25D = kind === "layer25D";
    $(layer25D ? "surfaceTitle" : layer2D ? "baseTitle" : "atmosTitle").textContent = title;
    const el = $(layer25D ? "surfaceText" : layer2D ? "baseText" : "legendText");
    el.replaceChildren(
      ...ticks.map((t, i) => {
        const s = document.createElement("span");
        s.textContent = Array.isArray(t) ? t[0] : t;
        s.style.left = `${Array.isArray(t) ? t[1] : (100 * i) / (ticks.length - 1)}%`;
        return s;
      }),
    );
    $(layer25D ? "surfaceNote" : layer2D ? "baseNote" : "atmosNote").textContent = note;
  }
  // Keep the currently committed scene visible while the next pair is prepared.
  let previous2D = null,
    previous25D = null,
    previous3D = null,
    shown = null,
    prepared = null,
    shownInit = null;
  let generation = 0,
    busy = false,
    playing = false,
    frameIndex = 0,
    clock = 0,
    times = [],
    last = performance.now(),
    acc = 0,
    frames = 0,
    fpsTime = last;
  let playLast = performance.now();
  const volumeQualities = [48, 64, 96, 128],
    volumeScales = [0.6, 0.75, 0.85, 1],
    lightStrides = [8, 6, 4, 4];
  let volumeQuality = 3,
    volumeKey = "",
    slowSamples = 0,
    fastSamples = 0,
    lastMaximum = false;
  const cpuSurfaces = new Set([
    "isentropic",
    "geopotential",
    "temperature_pressure",
    "freezing_level",
  ]);
  let surfaceShown = null,
    surfaceBlend = 0,
    surfaceLast = -Infinity,
    surfaceInterval = 150;
  const FRAME_MS = 1600;
  let lastDiag = 0,
    lastLabels = 0,
    lastReadout = 0,
    seekTimer;
  function parseInit(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    const iso = value.trim().replace(" ", "T");
    const utc = /Z$|[+-]\d{2}:?\d{2}$/i.test(iso) ? iso : iso + "Z";
    const ms = Date.parse(utc);
    return Number.isFinite(ms) ? ms : null;
  }
  function fmtDate(ms) {
    return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  }
  let stampKey = "";
  function paintStamp(blend) {
    const has = shown && shownInit !== null && Number.isFinite(times[frameIndex]);
    const minutes = has
      ? Math.round(
          (times[frameIndex] +
            (times[Math.min(frameIndex + 1, times.length - 1)] - times[frameIndex]) * blend) *
            60,
        )
      : null;
    const k = JSON.stringify([has ? shown.model : null, has ? shownInit : null, minutes]);
    if (k === stampKey) return;
    stampKey = k;
    $("forecastModel").textContent = has
      ? shown.model === "ifs"
        ? "ECMWF IFS"
        : "NOAA GFS"
      : "Sin campos activos";
    $("forecastInit").textContent = has
      ? "Análisis: " + fmtDate(shownInit) + " UTC"
      : "Análisis: —";
    $("forecastValid").textContent = has
      ? "Válido UTC: " + fmtDate(shownInit + minutes * 60000)
      : "Válido UTC: —";
    $("forecastLocal").textContent = has
      ? "Válido Hora Local: " + fmtDate(shownInit + minutes * 60000 - 5 * 3600000)
      : "Válido Hora Local: —";
  }
  function syncPlay() {
    const b = $("play");
    b.innerHTML = playing ? "Ⅱ <span>Pausar</span>" : "▶ <span>Reproducir</span>";
    b.setAttribute("aria-pressed", String(playing));
    b.setAttribute("aria-label", playing ? "Pausar pronóstico" : "Reproducir pronóstico");
  }
  function stop() {
    playing = false;
    playLast = performance.now();
    syncPlay();
  }
  function timeTicks() {
    const el = $("timeTicks");
    if (!times.length) {
      el.replaceChildren();
      return;
    }
    const indexes = [
      0,
      Math.round((times.length - 1) / 4),
      Math.round((times.length - 1) / 2),
      Math.round((3 * (times.length - 1)) / 4),
      times.length - 1,
    ];
    el.replaceChildren(
      ...indexes.map((i) => {
        const s = document.createElement("span");
        s.textContent = "+" + times[i] + " h";
        return s;
      }),
    );
  }
  function selectedLevels(cls) {
    return [...document.querySelectorAll("." + cls + ":checked")].map((x) => x.value);
  }

  function snapshot(t) {
    const windRepresentation = layer3D === "wind" ? $("windRepresentation").value : "particles";

    return {
      t,
      model: $("model").value,
      layer2D,
      layer25D,
      layer3D,
      windRepresentation,
      pressureLevels: layer25D === "wind_pressure" ? selectedLevels("pressureLevel") : [],
      thermalLevels:
        layer25D === "temperature_pressure" ? selectedLevels("thermalLevel").map(Number) : [],
      isentropicLevels:
        layer25D === "isentropic" ? selectedLevels("isentropicLevel").map(Number) : [],
      geopotentialLevels: layer25D === "geopotential" ? selectedLevels("geopotentialLevel") : [],
      geopotentialWind: layer25D === "geopotential" && $("geopotentialWind").checked,
      seedLevels:
        layer3D === "wind" && windRepresentation === "particles" ? selectedLevels("seedLevel") : [],
    };
  }

  function windRequests(c) {
    const out = [];

    if (c.layer2D === "wind10m") out.push(["surface", ["10m"], "horizontal"]);

    if (c.layer25D === "wind_pressure" && c.pressureLevels.length) {
      out.push(["pressure", c.pressureLevels, "horizontal"]);
    }

    if (c.layer25D === "geopotential" && c.geopotentialWind && c.geopotentialLevels.length) {
      out.push(["geopotential", c.geopotentialLevels, "horizontal"]);
    }
    if (c.layer3D === "wind" && c.windRepresentation === "particles" && c.seedLevels.length) {
      out.push(["volume", c.seedLevels, "3d"]);
    }

    return out;
  }

  function hasData(c) {
    return (
      !!c &&
      (c.layer2D !== "none" ||
        ["cloud_cover", "freezing_level", "isentropic"].includes(c.layer25D) ||
        c.thermalLevels.length > 0 ||
        c.geopotentialLevels.length > 0 ||
        windRequests(c).length > 0 ||
        (c.layer3D !== "none" && (c.layer3D !== "wind" || c.windRepresentation === "tubes")))
    );
  }
  const key = (c) => JSON.stringify(c);
  const selectionKey = (c) => key({ ...c, t: 0 });
  let preloadTask = null,
    preloadReady = null;
  function syncPreload() {
    const b = $("preloadForecast");
    const active = !!preloadTask,
      c = snapshot(0),
      activeData = hasData(c);
    b.disabled = !preloadAvailable() || (!active && (busy || !shown || !activeData));
    b.textContent = active
      ? "✕ Cancelar"
      : preloadReady === selectionKey(c)
        ? "✓ Precargado"
        : "↓ Precargar";
    b.setAttribute(
      "aria-label",
      active ? "Cancelar precarga" : "Precargar todo el pronóstico de las capas seleccionadas",
    );
    b.title = preloadAvailable()
      ? c.layer3D === "wind" && c.windRepresentation === "tubes"
        ? "Descarga los datos y calcula los tubos de todos los plazos; usa caché local"
        : "Descarga los plazos de las capas activas; usa espacio local del navegador"
      : "Caché persistente no disponible";
    $("play").disabled = active || !activeData;
  }
  function invalidatePreload(c) {
    const k = selectionKey(c);
    if (preloadTask && preloadTask.key !== k) {
      preloadTask.controller.abort();
      $("preloadText").textContent = "Cancelando precarga anterior…";
    }
    if (preloadReady && preloadReady !== k) {
      preloadReady = null;
      if (!preloadTask) $("preloadText").textContent = "";
    }
    syncPreload();
  }
  $("preloadForecast").onclick = async () => {
    if (preloadTask) {
      preloadTask.controller.abort();
      $("preloadText").textContent = "Cancelando…";
      return;
    }
    if (busy || !shown) return;
    stop();
    const c = snapshot(0),
      k = selectionKey(c),
      controller = new AbortController();
    const task = { key: k, controller };
    preloadTask = task;
    preloadReady = null;
    syncPreload();
    $("preloadProgress").hidden = false;
    $("preloadProgress").removeAttribute("value");
    $("preloadText").textContent = "Comprobando archivos…";
    try {
      const plan = await forecastPlan(c, get, controller.signal);
      const result = await preloadForecast(plan, {
        signal: controller.signal,
        concurrency: matchMedia("(max-width:700px)").matches ? 2 : 3,
        onProgress: (p) => {
          if (controller.signal.aborted) return;
          const bar = $("preloadProgress");
          bar.max = p.fileTotal;
          bar.value = p.files;
          $("preloadText").textContent =
            `${p.done}/${p.total} plazos · ${p.files}/${p.fileTotal} archivos · ${(p.bytes / 1048576).toFixed(1)} MiB`;
        },
      });
      if (selectionKey(snapshot(0)) !== k || controller.signal.aborted)
        throw new DOMException("Precarga cancelada", "AbortError");
      if (c.layer3D === "wind" && c.windRepresentation === "tubes") {
        const bar = $("preloadProgress");
        bar.max = result.total;
        bar.value = 0;
        $("preloadText").textContent =
          `Datos ${result.total}/${result.total} · Tubos 0/${result.total}`;
        await windTubes.precalculate(c.model, result.total, {
          signal: controller.signal,
          onProgress: (p) => {
            if (controller.signal.aborted) return;
            bar.max = p.total;
            bar.value = p.done;
            $("preloadText").textContent =
              `Datos ${result.total}/${result.total} · Tubos ${p.done}/${p.total}`;
          },
        });
        if (selectionKey(snapshot(0)) !== k || controller.signal.aborted)
          throw new DOMException("Precarga cancelada", "AbortError");
      }
      preloadReady = k;
      $("preloadText").textContent =
        c.layer3D === "wind" && c.windRepresentation === "tubes"
          ? `✓ Datos y tubos ${result.total}/${result.total} preparados`
          : `✓ ${result.total}/${result.total} plazos en caché · ${(result.networkBytes / 1048576).toFixed(1)} MiB nuevos`;
    } catch (e) {
      $("preloadText").textContent =
        e.name === "AbortError"
          ? "Precarga cancelada · se conservan los archivos guardados"
          : "Precarga incompleta: " + e.message;
    } finally {
      if (preloadTask === task) {
        preloadTask = null;
        $("preloadProgress").hidden = true;
        syncPreload();
        warm();
      }
    }
  };

  function module2D(c) {
    return c.layer2D === "temperature"
      ? temperature
      : c.layer2D === "mslp"
        ? pressure
        : extra2D[c.layer2D];
  }
  function module3D(c) {
    return !c
      ? null
      : c.layer3D === "rh"
        ? humidity
        : c.layer3D === "wind" && c.windRepresentation === "tubes"
          ? windTubes
          : extra3D[c.layer3D];
  }
  function prepare(c) {
    const job = { key: key(c), done: 0, total: 0, ready: false, error: null, ms: 0 };
    const started = performance.now();

    const track = (fn) => {
      job.total++;
      return Promise.resolve()
        .then(fn)
        .then((p) => {
          job.done++;
          return p;
        });
    };

    const bm = module2D(c),
      sm = extra25D[c.layer25D],
      am = module3D(c);

    const winds = windRequests(c).map(([id, levels, mode]) =>
      track(async () => {
        const p = await windEngines[id].prepare(c.model, c.t, levels, mode);
        if (id === "geopotential")
          p.n = Math.floor((matchMedia("(max-width:700px)").matches ? 800 : 1500) / levels.length);
        return [id, p];
      }),
    );

    job.promise = Promise.all([
      bm ? track(() => bm.load(c.model, c.t)) : null,
      sm ? track(() => sm.load(c.model, c.t, c)) : null,
      am ? track(() => am.load(c.model, c.t, c)) : null,
      Promise.all(winds),
    ])
      .then(([bp, sp, rh, wp]) => {
        const metas = [
          bp?.m,
          sp?.m,
          rh?.m,
          ...wp.flatMap(([, p]) => [p.vol?.m, ...p.packs.map((x) => x.m)]),
        ].filter(Boolean);

        if (
          metas.some(
            (m) =>
              m.forecast_date !== metas[0].forecast_date ||
              m.times.join() !== metas[0].times.join(),
          )
        ) {
          throw Error("Capas de corridas distintas");
        }

        job.ready = true;
        job.ms = performance.now() - started;

        return { bp, sp, rh, wp, metas };
      })
      .catch((e) => {
        job.error = e;
        throw e;
      });

    job.promise.catch(() => {});
    return job;
  }
  let loadingJob = null,
    loadingSince = 0;
  function paintLoad() {
    const j = loadingJob,
      active = busy;
    $("player").setAttribute("aria-busy", String(active));
    syncPreload();
    $("loadProgress").hidden = !active;
    $("mapLoading").hidden = !active || performance.now() - loadingSince < 180;
    if (!active) return;
    const count = j?.total || 0,
      done = j?.done || 0;
    for (const id of ["loadProgress", "mapProgress"]) {
      const p = $(id);
      p.max = Math.max(1, count);
      if (count) p.value = done;
      else p.removeAttribute("value");
    }
    const text = count ? `Cargando capas ${done}/${count}…` : "Preparando campos…";
    $("status").textContent = text;
    $("mapLoadingText").textContent = text;
    $("mapLoadingDetail").textContent = shown
      ? "Se mantiene el último plazo disponible"
      : "Preparando la escena inicial";
  }
  // One look-ahead only. Compressed preloading is unchanged; this queue stages GPU textures.
  function clearWarm() {
    for (const mod of [
      temperature,
      pressure,
      humidity,
      ...Object.values(extra2D),
      ...Object.values(extra25D),
      ...Object.values(extra3D),
      windTubes,
      ...Object.values(windEngines),
    ])
      mod.clearWarm?.();
  }
  function warm() {
    if (starting || preloadTask || !shown || busy || document.hidden || !hasData(shown)) return;
    const max = Number($("time").max),
      c = snapshot(shown.t >= max ? 0 : shown.t + 1);
    if (key({ ...c, t: shown.t }) !== key(shown)) return;
    if (prepared?.key === key(c)) return;
    clearWarm();
    const job = (prepared = prepare(c));
    job.gpuReady = false;
    job.tasks = null;
    job.promise
      .then(({ bp, sp, rh, wp }) => {
        if (prepared !== job) return;
        const tasks = [];
        for (const [mod, p] of [
          [module2D(c), bp],
          [extra25D[c.layer25D], sp],
          [module3D(c), rh],
        ])
          if (mod?.warm && p) tasks.push(() => mod.warm(p, renderer));
        for (const [id, p] of wp) tasks.push(...windEngines[id].warmTasks(p));
        job.tasks = tasks;
        job.gpuReady = !tasks.length;
      })
      .catch((e) => {
        if (prepared === job && !job.error) {
          console.warn("Preparación GPU no disponible", e);
          clearWarm();
          job.tasks = [];
          job.gpuReady = true;
        }
      });
  }
  function advanceWarm() {
    const job = prepared;
    if (!job || busy || preloadTask || document.hidden || !job.ready || job.gpuReady || !job.tasks)
      return;
    try {
      const task = job.tasks.shift();
      if (task) task();
      job.gpuReady = !job.tasks.length;
    } catch (e) {
      console.warn("Preparación GPU: se usará la carga normal", e);
      clearWarm();
      job.tasks = [];
      job.gpuReady = true;
    }
  }

  async function update() {
    clearTimeout(seekTimer);
    const started = performance.now(),
      token = ++generation,
      c = snapshot(Number($("time").value));
    busy = true;
    loadingSince = started;
    invalidatePreload(c);
    $("error").textContent = "";
    const reuse = prepared?.key === key(c) && !prepared.error;
    if (!reuse) clearWarm();
    const job = reuse ? prepared : prepare(c);
    prepared = null;
    loadingJob = job;
    $("bufferStatus").textContent = "";
    paintLoad();
    let applying = false;
    try {
      const { bp, sp, rh, wp, metas } = await job.promise;
      if (token !== generation) return;
      applying = true;
      if (previous2D !== c.layer2D) {
        temperature.hide();
        pressure.show(null);
        for (const v of Object.values(extra2D)) v.show(null);
      }
      if (previous25D !== c.layer25D) {
        for (const v of Object.values(extra25D)) v.show(null);
      }
      if (previous3D !== c.layer3D || shown?.windRepresentation !== c.windRepresentation) {
        humidity.show(null);
        for (const v of Object.values(extra3D)) v.show(null);
        windTubes.show(null);
      }
      const applyStart = performance.now();
      if (c.layer2D === "temperature") temperature.show(bp);
      else module2D(c)?.show(bp);
      extra25D[c.layer25D]?.show(sp);
      module3D(c)?.show(rh);
      const windPacks = new Map(wp);
      const resetWind =
        !shown || c.model !== shown.model || (c.t !== frameIndex && c.t !== frameIndex + 1);

      for (const [id, engine] of Object.entries(windEngines)) {
        const pack = windPacks.get(id);
        if (pack) engine.show(pack, resetWind);
        else engine.clear();
      }
      previous2D = c.layer2D;
      previous25D = c.layer25D;
      previous3D = c.layer3D;
      shown = c;
      shownInit = parseInit(metas[0]?.forecast_date);
      frameIndex = c.t;
      const oldTimes = times;
      times = metas[0]?.times ?? times;
      if (times.length) {
        $("time").max = times.length - 1;
        if (oldTimes !== times && oldTimes.join() !== times.join()) timeTicks();
      }
      clock = 0;
      playLast = performance.now();
      lastLabels = -Infinity;
      paintStamp(0);
      const applyMs = performance.now() - applyStart;
      $("status").textContent =
        `${c.model.toUpperCase()} · ${Math.round(performance.now() - started)} ms · escena ${Math.round(applyMs)} ms`;
    } catch (e) {
      if (token === generation) {
        if (applying) {
          temperature.hide();
          pressure.show(null);
          humidity.show(null);
          for (const v of [
            ...Object.values(extra2D),
            ...Object.values(extra25D),
            ...Object.values(extra3D),
            windTubes,
          ])
            v.show(null);
          for (const engine of Object.values(windEngines)) engine.clear();
          shown = null;
          shownInit = null;
          previous2D = previous25D = previous3D = null;
          paintStamp(0);
        }
        $("error").textContent =
          e.message + (shown ? " · Se mantiene el último campo disponible" : "");
        $("status").textContent = "Campos no disponibles";
        stop();
      }
    } finally {
      if (token === generation) {
        busy = false;
        loadingJob = null;
        paintLoad();
        if (shown && key(shown) === key(c)) warm();
      }
    }
  }
  function syncWindRepresentation() {
    const tube = layer3D === "wind" && $("windRepresentation").value === "tubes";
    $("tubeControls").hidden = !tube;
    $("timeMode").querySelector('option[value="continuous"]').disabled = false;
  }
  const windGradient = "linear-gradient(90deg,#67e8fa,#66e6a8,#f8e16a,#fb7655)";
  const thermalGradient =
    "linear-gradient(90deg,#47268f,#387ad4 35.714%,#a6e0f2 64.286%,#fade7d 78.571%,#b81a33)";
  const vortGradient =
    "linear-gradient(90deg,#35258f,#535bc8 25%,#9aacef 37.5%,#e5e7eb 50%,#efa9b6 62.5%,#d83a59 75%,#990d38)";
  const omegaGradient =
    "linear-gradient(90deg,#00877c,#22cfb5 25%,#b2f4e3 37.5%,#e5e7eb 50%,#f8e4b0 62.5%,#eeb34b 75%,#c77a13)";
  const thermalTicks = [
    ["−90", 0],
    ["−40", 35.714],
    ["0", 64.286],
    ["20", 78.571],
    ["50", 100],
  ];

  function toggleGroup(selector, visible) {
    for (const el of document.querySelectorAll(selector)) el.hidden = !visible;
  }

  function contrastTicks(values, center, id) {
    const gain = Number($(id).value) / 100;
    return values.map((v) =>
      String(Math.round((center + (v - center) / gain) * 10) / 10).replace("-", "−"),
    );
  }
  function legend(kind, gradient, title, ticks, note = "") {
    $(
      kind === "layer2D" ? "baseGradient" : kind === "layer25D" ? "surfaceGradient" : "legend",
    ).style.background = gradient;
    setLegend(kind, title, ticks, note);
  }

  function windLegend(kind, title, note = "") {
    legend(kind, windGradient, title, ["0", "20", "40", "60+"], note);
  }

  function ui() {
    syncWindRepresentation();

    toggleGroup(".baseOnly", !["none", "wind10m"].includes(layer2D));
    toggleGroup(".tempOnly", layer2D === "temperature");
    toggleGroup(".dewpointOnly", layer2D === "dewpoint");
    toggleGroup(".pressureOnly", layer2D === "mslp");
    toggleGroup(".pwatOnly", layer2D === "pwat");
    toggleGroup(".precipitationOnly", layer2D === "precipitation");
    toggleGroup(".surfaceWindOnly", layer2D === "wind10m");

    toggleGroup(".freezeOnly", layer25D === "freezing_level");
    toggleGroup(".cloudOnly", layer25D === "cloud_cover");
    toggleGroup(".pressureWindOnly", layer25D === "wind_pressure");
    $("thermalMapControls").hidden = layer25D !== "temperature_pressure";
    toggleGroup(".isentropicOnly", layer25D === "isentropic");
    toggleGroup(".geopotentialOnly", layer25D === "geopotential");
    const countGeo = selectedLevels("geopotentialLevel").length;
    for (const e of document.querySelectorAll(".geopotentialLevel"))
      e.disabled = !e.checked && countGeo >= 4;
    $("geopotentialWindControls").hidden = !$("geopotentialWind").checked;
    const countIso = selectedLevels("isentropicLevel").length;
    for (const e of document.querySelectorAll(".isentropicLevel"))
      e.disabled = !e.checked && countIso >= 4;
    $("isentropicWindControls").hidden = !$("isentropicWind").checked;

    toggleGroup(".windOnly", layer3D === "wind");
    toggleGroup(
      ".particleOnly",
      layer3D === "wind" && $("windRepresentation").value === "particles",
    );
    toggleGroup(".rhOnly", layer3D === "rh");

    for (const k of Object.keys(extra3D)) {
      toggleGroup(`[data-controls="${k}"]`, layer3D === k);
    }

    $("graphicHint").hidden = layer2D !== "none" || layer25D !== "none" || layer3D !== "none";
    $("baseLegend").hidden = layer2D === "none";
    $("surfaceLegend").hidden = layer25D === "none";
    $("atmosLegend").hidden = layer3D === "none";

    switch (layer2D) {
      case "temperature":
        legend(
          "layer2D",
          "linear-gradient(90deg,#323895,#426cb0,#659bc8,#91c4de,#bde2ee,#e5f5ee,#ffffbe,#fee597,#fcba74,#f98e52,#eb5a3a,#cf2827,#a00125)",
          "Temperatura a 2 m · °C",
          contrastTicks([-20, -10, 0, 10, 20, 30, 40], 10, "tempColorGain"),
          $("tempContours").checked ? "Isotermas cada 2 °C" : "",
        );
        break;

      case "mslp":
        legend(
          "layer2D",
          "linear-gradient(90deg,#3059a6,#f2dea1,#a6303d)",
          "Presión MSL · hPa",
          ["980", "990", "1000", "1010", "1020", "1030", "1040"],
          "Isobaras cada 2 hPa",
        );
        break;

      case "precipitation":
        legend(
          "layer2D",
          ppGradient,
          "Precipitación desde inicio · mm",
          ["0", "10", "20", "30", "40", "50+"],
          "Saturación cromática desde 50 mm",
        );
        break;

      case "dewpoint":
        legend(
          "layer2D",
          dewGradient,
          "Punto de rocío a 2 m · °C",
          contrastTicks([-40, -20, 0, 20, 40], 0, "dewpointColorGain"),
          $("dewpointContours").checked ? "Isolíneas cada 2 °C" : "",
        );
        break;

      case "pwat":
        legend(
          "layer2D",
          pwGradient,
          "Agua precipitable parcial · mm",
          [
            ["0", 0],
            ["20", 200 / 7],
            ["40", 400 / 7],
            ["50", 500 / 7],
            ["60", 600 / 7],
            ["70+", 100],
          ],
          "Integración de niveles disponibles",
        );
        break;

      case "wind10m":
        windLegend("layer2D", "Viento a 10 m · m/s", "Partículas horizontales");
        break;
    }

    switch (layer25D) {
      case "geopotential": {
        const l = ISENTROPIC_LEGENDS.h;
        legend(
          "layer25D",
          l.gradient,
          l.title,
          l.ticks,
          selectedLevels("geopotentialLevel").join(" / ") + " hPa · etiquetas: hPa / gpm",
        );
        break;
      }

      case "isentropic": {
        const l = ISENTROPIC_LEGENDS[$("isentropicColor").value];
        legend(
          "layer25D",
          l.gradient,
          selectedLevels("isentropicLevel").join(" / ") + " K · " + l.title,
          l.ticks,
          "Superficie isentrópica aproximada · " +
            ($("isentropicContours").checked ? "isobaras cada 50 hPa" : "sin isobaras"),
        );
        break;
      }

      case "freezing_level":
        legend(
          "layer25D",
          "#62b9df",
          "Isoterma 0 °C · km",
          [],
          "Membrana · curvas cada 500 m · altura geopotencial",
        );
        break;

      case "cloud_cover":
        legend(
          "layer25D",
          "linear-gradient(90deg,#182333,#fff)",
          $("model").value === "gfs" ? "Nubosidad total estimada · %" : "Nubosidad total · %",
          ["0", "25", "50", "75", "100"],
          "Altura gráfica; GFS: estimación experimental",
        );
        break;

      case "wind_pressure":
        windLegend("layer25D", "Viento isobárico · m/s", "Flujo horizontal · altura geopotencial");
        break;

      case "temperature_pressure": {
        const gain = Number($("thermalColorGain").value) / 100;

        const ticks = [-90, -40, 0, 20, 50].map((v, i) => [
          String(Number((-20 + (v + 20) / gain).toFixed(1))),
          [0, 35.714, 64.286, 78.571, 100][i],
        ]);

        legend(
          "layer25D",
          thermalGradient,
          "Temperatura isobárica · °C",
          ticks,
          gain !== 1
            ? "Contraste común · extremos saturados"
            : "Mapa isobárico · altura geopotencial",
        );
        break;
      }
    }

    switch (layer3D) {
      case "rh":
        legend(
          "atmos",
          "linear-gradient(90deg,#b86b26,#e8d44d 50%,#19bfa6 80%,#6133e0)",
          "Humedad relativa · %",
          ["0", "20", "40", "60", "80", "100"],
        );
        break;

      case "temperature3d":
        legend(
          "atmos",
          thermalGradient,
          "Temperatura atmosférica · °C",
          thermalTicks,
          $("thermalRepresentation").value === "iso"
            ? "Isosuperficie térmica"
            : "Volumen · altura geopotencial",
        );
        break;

      case "vorticity":
        legend(
          "atmos",
          vortGradient,
          "Vorticidad relativa · 10⁻⁵ s⁻¹",
          ["−40", "−20", "0", "20", "40"],
          ($("vortRepresentation").value === "iso" ? "Isosuperficies ± umbral · " : "Volumen · ") +
            "Índigo: negativa · Carmesí: positiva",
        );
        break;

      case "temperature_advection":
        legend(
          "atmos",
          "linear-gradient(90deg,#2126ab,#91d6fa,#a1aab3,#fdd378,#ba1930)",
          "Advección horizontal de temperatura · °C/h",
          ["−3", "−1.5", "0", "+1.5", "+3"],
          ($("advRepresentation").value === "iso" ? "Isosuperficies ± umbral · " : "Volumen · ") +
            "Azul: fría · Naranja/rojo: cálida",
        );
        break;

      case "omega":
        legend(
          "atmos",
          omegaGradient,
          "Omega · Pa/s",
          ["−0.5", "−0.25", "0", "+0.25", "+0.5"],
          "Turquesa: ascenso · Ámbar: descenso",
        );
        break;

      case "wind": {
        if ($("windRepresentation").value === "particles") {
          windLegend("atmos", "Viento 3D · m/s", "Partículas U,V,ω · niveles de origen");
          break;
        }

        const c = $("tubeColor").value,
          m = +$("tubeColorMax").value;
        const ticks = ["−" + m, "−" + m / 2, "0", "+" + m / 2, "+" + m];

        if (c === "omega") {
          legend(
            "atmos",
            omegaGradient,
            "Omega · Pa/s",
            ticks,
            "Tubos U,V,ω · colores saturados en extremos",
          );
        } else if (c === "vort") {
          legend(
            "atmos",
            vortGradient,
            "Vorticidad · 10⁻⁵ s⁻¹",
            ticks,
            "Gris: diagnóstico no disponible · extremos saturados",
          );
        } else if (c === "div") {
          legend(
            "atmos",
            "linear-gradient(90deg,#2166ac,#67a9cf,#e5e7eb,#ef8a62,#b2182b)",
            "Divergencia horizontal · 10⁻⁵ s⁻¹",
            ticks,
            "Azul: convergencia · Rojo: divergencia · Gris: sin diagnóstico",
          );
        } else {
          legend(
            "atmos",
            windGradient,
            "Rapidez del viento · m/s",
            ["0", String(m / 3), String((2 * m) / 3), m + "+"],
            "Tubos U,V,ω",
          );
        }

        break;
      }
    }

    const name2D = {
      temperature: "Temperatura 2 m",
      mslp: "Presión MSL",
      precipitation: "Precipitación",
      pwat: "Agua precipitable",
      dewpoint: "Punto de rocío 2 m",
      wind10m: "Viento 10 m",
    }[layer2D];

    const name25D = {
      freezing_level: "Isoterma 0 °C",
      cloud_cover: "Nubosidad",
      temperature_pressure: "Temperatura isobárica",
      isentropic: "Temperatura potencial · " + selectedLevels("isentropicLevel").join(" / ") + " K",
      geopotential: "Altura geopotencial",
      wind_pressure: "Viento isobárico",
    }[layer25D];

    const name3D = {
      wind: $("windRepresentation").value === "tubes" ? "Tubos U,V,ω" : "Partículas U,V,ω",
      rh: "Humedad relativa",
      temperature3d: "Temperatura 3D",
      vorticity: "Vorticidad",
      temperature_advection: "Advección térmica",
      omega: "Omega",
    }[layer3D];

    $("badge").textContent =
      [name2D, name25D, name3D].filter(Boolean).join(" · ") || "Sin campos activos";

    syncIsobarGuide();
  }

  createThermalMapControls(
    $("thermalMapControls"),
    LEVELS,
    () => {
      stop();
      ui();
      update();
    },
    ui,
  );
  for (const [attr, selected, set] of [
    ["layer2d", () => layer2D, (v) => (layer2D = v)],
    ["layer25d", () => layer25D, (v) => (layer25D = v)],
    ["layer3d", () => layer3D, (v) => (layer3D = v)],
  ])
    for (const b of document.querySelectorAll(`[data-${attr}]`))
      b.onclick = () => {
        stop();
        const next = selected() === b.dataset[attr] ? "none" : b.dataset[attr];
        set(next);
        for (const x of document.querySelectorAll(`[data-${attr}]`))
          x.setAttribute("aria-pressed", String(x.dataset[attr] === next));
        ui();
        update();
      };
  $("rhMin").oninput = () => {
    $("rhMinValue").value = $("rhMin").value;
  };
  ui();

  for (const e of document.querySelectorAll(".isentropicLevel"))
    e.onchange = () => {
      const count = selectedLevels("isentropicLevel").length;
      if (count < 1 || count > 4) {
        e.checked = !e.checked;
        return;
      }
      stop();
      ui();
      if (layer25D === "isentropic") update();
    };
  for (const id of ["isentropicColor", "isentropicContours", "isentropicWind"]) $(id).onchange = ui;
  for (const e of document.querySelectorAll(".geopotentialLevel"))
    e.onchange = () => {
      const count = selectedLevels("geopotentialLevel").length;
      if (count < 1 || count > 4) {
        e.checked = !e.checked;
        return;
      }
      stop();
      ui();
      if (layer25D === "geopotential") update();
    };
  $("geopotentialWind").onchange = () => {
    stop();
    ui();
    if (layer25D === "geopotential") update();
  };
  $("isentropicOpacity").oninput = () => {
    $("isentropicOpacityValue").value = $("isentropicOpacity").value;
  };
  $("tempContours").onchange = ui;
  $("dewpointContours").checked = false;
  $("dewpointContours").onchange = ui;
  $("pwatMin").style.background = pwGradient;
  $("precipitationMin").style.background = ppGradient.replace(
    /([0-9.]+)%/g,
    (_, v) => Number(v) / 12 + "%",
  );
  $("windRepresentation").onchange = () => {
    stop();
    ui();
    update();
  };
  for (const id of ["tubeDensity", "tubeThreshold"])
    $(id).oninput = () => {
      $(id + "Value").value = $(id).value;
    };
  $("tubeColor").onchange = () => {
    const e = $("tubeColorMax"),
      c = $("tubeColor").value,
      vals = TUBE_COLORS[c];
    [e.min, e.max, e.step, e.value] = vals;
    $("tubeColorMaxValue").value = e.value;
    ui();
  };
  $("tubeColorMax").oninput = () => {
    $("tubeColorMaxValue").value = $("tubeColorMax").value;
    ui();
  };
  $("tubeFilter").onchange = () => {
    const f = $("tubeFilter").value,
      e = $("tubeThreshold"),
      cfg = TUBE_FILTERS[f];
    $("tubeThresholdLabel").textContent = cfg[0];
    e.max = cfg[1];
    e.step = cfg[2];
    e.value = cfg[3];
    e.disabled = f === "all";
    $("tubeThresholdValue").value = e.value;
  };
  $("model").onchange = () => {
    stop();
    ui();
    update();
  };
  $("time").oninput = () => {
    stop();
    clearTimeout(seekTimer);
    ++generation;
    busy = true;
    loadingJob = null;
    loadingSince = performance.now();
    paintLoad();
    seekTimer = setTimeout(update, 90);
  };
  document.querySelectorAll(".seedLevel,.pressureLevel").forEach(
    (e) =>
      (e.onchange = () => {
        stop();
        ui();
        update();
      }),
  );
  for (const id of [
    "length",
    "windMin",
    "surfaceLength",
    "surfaceWindMin",
    "pressureLength",
    "pressureWindMin",
    "rhDensity",
    "pwatMin",
    "precipitationMin",
    "vortMin",
    "vortDensity",
    "freezeOpacity",
    "thermalDensity",
    "thermalTop",
    "advMin",
    "advDensity",
    "omegaMin",
    "omegaDensity",
    "cloudMin",
    "cloudOpacity",
    "cloudElevation",
  ]) {
    $(id).oninput = () => {
      $(id + "Value").value = $(id).value;
    };
  }
  for (const id of [
    "speed",
    "surfaceSpeed",
    "pressureSpeed",
    "isentropicSpeed",
    "geopotentialSpeed",
  ]) {
    const el = $(id);
    const sync = () => {
      const speed = WIND_SPEEDS[Number(el.value)];
      $(id + "Value").value = speed;
      el.setAttribute("aria-valuetext", speed + "×");
    };
    el.oninput = sync;
    sync();
  }
  function syncDiscrete() {
    const sign = $("vortSignSlider"),
      label = { "-1": "Negativo", 0: "Ambos", 1: "Positivo" }[sign.value];
    $("vortSign").value = sign.value;
    $("vortSignValue").value = label;
    sign.setAttribute("aria-valuetext", label);
    $("vortMin").closest(".vortThreshold").dataset.sign = sign.value;
  }
  $("vortSignSlider").oninput = syncDiscrete;
  syncDiscrete();
  function syncNewIso() {
    const thermalIso = $("thermalRepresentation").value === "iso";
    $("thermalIsoControl").hidden = !thermalIso;
    $("thermalVolumeControl").hidden = thermalIso;
    $("rhThresholdLabel").textContent =
      $("rhRepresentation").value === "iso" ? "Humedad de isosuperficie" : "Humedad mínima";
    $("advThresholdLabel").textContent =
      $("advRepresentation").value === "iso" ? "Magnitud de isosuperficie" : "Magnitud mínima";
    $("thermalIsoValue").value = $("thermalIso").value;
  }
  for (const id of ["rhRepresentation", "thermalRepresentation", "advRepresentation"])
    $(id).onchange = () => {
      syncNewIso();
      ui();
    };
  $("thermalIso").oninput = () => {
    $("thermalIsoValue").value = $("thermalIso").value;
  };
  syncNewIso();
  $("vortRepresentation").onchange = () => {
    $("vortThresholdLabel").textContent =
      $("vortRepresentation").value === "iso" ? "Magnitud de isosuperficie" : "Magnitud mínima";
    ui();
  };

  function syncThermal(changed) {
    const a = $("thermalMin"),
      b = $("thermalMax");
    if (+a.value >= +b.value) {
      if (changed === a) a.value = +b.value - 1;
      else b.value = +a.value + 1;
    }
    const lo = +a.value,
      hi = +b.value;
    $("thermalRangeValue").value = `${lo} a ${hi} °C`;
    $("thermalSelected").style.left = ((lo + 90) / 140) * 100 + "%";
    $("thermalSelected").style.right = ((50 - hi) / 140) * 100 + "%";
    a.setAttribute("aria-valuetext", lo + " °C");
    b.setAttribute("aria-valuetext", hi + " °C");
  }
  for (const id of ["thermalMin", "thermalMax"]) $(id).oninput = () => syncThermal($(id));
  syncThermal();
  for (const [prefix, labels] of [
    ["adv", ["Fría", "Ambas", "Cálida"]],
    ["omega", ["Ascenso", "Ambos", "Descenso"]],
  ]) {
    const e = $(prefix + "Sign");
    const sync = () => {
      const label = labels[+e.value + 1];
      $(prefix + "SignValue").value = label;
      e.setAttribute("aria-valuetext", label);
      $(prefix + "Min").closest(".signedThreshold").dataset.sign = e.value;
    };
    e.oninput = sync;
    sync();
  }
  $("heightSlider").oninput = () => {
    const h = [10, 30, 60, 100, 200, 500][+$("heightSlider").value];
    $("height").value = String(h);
    $("heightValue").value = h + "×";
    $("heightSlider").setAttribute("aria-valuetext", h + " veces");
    $("height").dispatchEvent(new Event("change"));
  };

  function syncFullscreen() {
    const active = !!document.fullscreenElement;
    const b = $("fullscreen");
    b.setAttribute("aria-pressed", String(active));
    b.setAttribute("aria-label", active ? "Salir de pantalla completa" : "Pantalla completa");
    b.title = b.getAttribute("aria-label");
    b.querySelector("span").textContent = b.title;
  }
  function syncIsobarGuide() {
    pressureGuide.update(true);
  }
  $("showIsobars").onchange = syncIsobarGuide;
  $("fullscreen").disabled =
    !document.fullscreenEnabled || !document.documentElement.requestFullscreen;
  $("fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (e) {
      console.warn("Pantalla completa no disponible", e);
    }
  };
  document.addEventListener("fullscreenchange", syncFullscreen);
  syncFullscreen();
  function stepTime(delta) {
    stop();
    const el = $("time");
    el.value = Math.max(0, Math.min(Number(el.max), Number(el.value) + delta));
    update();
  }
  $("prevTime").onclick = () => stepTime(-1);
  $("nextTime").onclick = () => stepTime(1);
  $("timeMode").onchange = () => {
    clock = 0;
    playLast = performance.now();
  };
  $("play").onclick = () => {
    if (preloadTask) return;
    playing = !playing;
    playLast = performance.now();
    if (playing) {
      if (!busy && (!shown || key(snapshot(Number($("time").value))) !== key(shown))) update();
      else warm();
    }
    syncPlay();
  };
  document.addEventListener("visibilitychange", () => {
    last = playLast = performance.now();
    acc = 0;
    if (!document.hidden) warm();
  });
  for (const id of ["baseOpacity"])
    $(id).oninput = () => {
      $(id + "Value").value = $(id).value;
    };
  $("tempSmooth").oninput = () => {
    $("tempSmoothValue").value = $("tempSmooth").value;
  };
  for (const id of ["tempColorGain", "dewpointColorGain"])
    $(id).oninput = () => {
      $(id + "Value").value = $(id).value;
      ui();
    };
  function resize() {
    const v = $("view");
    renderer.setSize(v.clientWidth, v.clientHeight, false);
    viewport.set(v.clientWidth, v.clientHeight);
    camera.aspect = v.clientWidth / v.clientHeight;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe($("view"));
  resize();
  renderer.setAnimationLoop((now) => {
    if (document.hidden || starting) return;
    const current = performance.now(),
      elapsed = Math.max(0, Math.min(0.12, (current - last) / 1000)),
      playElapsed = Math.max(0, current - playLast);
    last = playLast = current;
    const tubular =
      shown?.layer3D === "wind" &&
      shown.windRepresentation === "tubes" &&
      $("timeMode").value === "continuous" &&
      frameIndex < Number($("time").max);
    const tubeState =
      tubular && !busy && (playing || clock > 0)
        ? prepared?.error
          ? "unavailable"
          : !prepared?.gpuReady
            ? "pending"
            : windTubes.transitionState()
        : "idle";
    if (playing && !busy && !document.hidden && hasData(shown)) {
      const playbackSpeed = Number($("playbackSpeed").value);
      if (tubeState !== "pending") {
        clock = Math.min(FRAME_MS, clock + playElapsed * playbackSpeed);
      }
      if (clock >= FRAME_MS) {
        const max = Number($("time").max),
          next = frameIndex >= max ? 0 : frameIndex + 1;
        if (prepared?.key !== key(snapshot(next))) warm();
        // Do not advance the timeline until the prepared next scene can be committed.
        if (prepared?.key === key(snapshot(next)) && (prepared.gpuReady || prepared.error)) {
          $("time").value = next;
          update();
        }
      }
    }

    const blend =
      $("timeMode").value === "native" ||
      tubeState === "unavailable" ||
      frameIndex >= Number($("time").max)
        ? 0
        : Math.min(1, clock / FRAME_MS);
    if (now - lastReadout >= 100) {
      lastReadout = now;
      paintStamp(blend);
      if (busy) paintLoad();
      if (times.length && times[frameIndex] !== undefined) {
        const h =
            times[frameIndex] +
            (times[Math.min(frameIndex + 1, times.length - 1)] - times[frameIndex]) * blend,
          minutes = Math.round(h * 60);
        $("hour").textContent =
          `+${String(Math.floor(minutes / 60)).padStart(3, "0")}:${String(minutes % 60).padStart(2, "0")} h`;
        $("validTime").textContent = busy
          ? "Cargando plazo"
          : blend > 0 && blend < 1
            ? tubular
              ? "Transición visual"
              : "Interpolado"
            : "Original";
      }
      if (!busy && shown) {
        $("bufferStatus").textContent =
          tubeState === "pending" && prepared?.gpuReady
            ? "Preparando transición…"
            : tubeState === "unavailable"
              ? "Sin transición · originales"
              : prepared?.gpuReady
                ? "Siguiente listo"
                : prepared && !prepared.error
                  ? prepared.ready
                    ? "Preparando GPU…"
                    : shown.layer3D === "wind" && shown.windRepresentation === "tubes"
                      ? "Preparando tubos…"
                      : "Precargando…"
                  : "";
      }
    }
    const draw2D = shown?.layer2D,
      draw3D = shown?.layer3D;
    // Preserve the 30 Hz simulation under normal load. At low FPS, two bounded
    // larger integrations recover elapsed visual time rather than slowing the wind.
    const activeWinds = shown ? windRequests(shown).map(([id]) => windEngines[id]) : [];

    if (activeWinds.length) {
      acc = Math.min(acc + elapsed, 0.12);
      const steps = Math.min(2, Math.floor((acc + 1e-9) / STEP));

      if (steps) {
        const dt = steps === 2 && acc > STEP * 2.5 ? acc / steps : STEP;

        for (let i = 0; i < steps; i++) {
          for (const engine of activeWinds) engine.step(blend, dt);
        }

        acc = Math.max(0, acc - steps * dt);
      }
    } else acc = 0;

    for (const engine of activeWinds) engine.draw(blend);

    if (draw2D === "temperature") temperature.draw(blend);
    if (draw2D === "mslp") pressure.draw(blend);

    extra2D[draw2D]?.draw(blend);
    if (shown && cpuSurfaces.has(shown.layer25D)) {
      if (
        surfaceShown !== shown ||
        (blend !== surfaceBlend &&
          (blend === 0 || blend === 1 || now - surfaceLast >= surfaceInterval))
      ) {
        surfaceShown = shown;
        surfaceBlend = blend;
        surfaceLast = now;
        lastLabels = -Infinity;
      }
      extra25D[shown.layer25D].draw(surfaceBlend);
    } else {
      surfaceShown = null;
      extra25D[shown?.layer25D]?.draw(blend);
    }

    const maximum = $("maxVolumeQuality").checked;
    const adaptive =
      draw3D === "omega" ||
      (draw3D === "rh" && $("rhRepresentation").value !== "iso") ||
      (draw3D === "temperature3d" && $("thermalRepresentation").value !== "iso") ||
      (draw3D === "vorticity" && $("vortRepresentation").value === "volume") ||
      (draw3D === "temperature_advection" && $("advRepresentation").value === "volume");
    const nextKey = adaptive ? draw3D : "";
    if (nextKey !== volumeKey || maximum !== lastMaximum) {
      lastMaximum = maximum;
      volumeKey = nextKey;
      volumeQuality = 3;
      slowSamples = fastSamples = 0;
    }
    const volumeSteps = adaptive && !maximum ? volumeQualities[volumeQuality] : 128;
    const lightStride = maximum ? 1 : lightStrides[volumeQuality];
    const requestedScale = adaptive && !maximum ? volumeScales[volumeQuality] : 1;
    module3D(shown)?.draw(blend, volumeSteps, lightStride);
    controls.update();
    pressureGuide.update();
    if (now - lastLabels >= 180) {
      lastLabels = now;
      layoutContourLabels(THREE, camera, viewport);
    }
    for (const engine of activeWinds) engine.updateView(now);
    borders.update(!!draw2D && !["none", "wind10m"].includes(draw2D));
    const actualScale = volumeRenderer.render(requestedScale);
    geography.update(now);
    advanceWarm();
    if (now - lastDiag >= 2000) {
      lastDiag = now;
      try {
        const r = renderer.info.render,
          m = renderer.info.memory;
        const lines = [
          `WebGL2 · ${r.calls + volumeRenderer.extraCalls()} llamadas · ${m.textures} texturas`,
        ];
        lines.push(get.diagnostics());
        if (shown?.layer25D === "isentropic") lines.push(isentropic.diagnostics());
        if (adaptive) {
          lines.push(
            "Volumen · " +
              (maximum ? "Máxima" : "Automática") +
              " · " +
              volumeSteps +
              "/128 muestras/rayo · resolución " +
              Math.round(actualScale * 100) +
              "%",
          );
          if (["rh", "temperature3d", "omega"].includes(draw3D))
            lines.push("Iluminación · cada " + lightStride + " muestras como máximo");
        }
        for (const [id] of shown ? windRequests(shown) : []) {
          lines.push(
            ...windEngines[id]
              .diagnostics()
              .map(
                (s) =>
                  ({ surface: "2D", pressure: "2.5D", geopotential: "2.5D", volume: "3D" })[id] +
                  ": " +
                  s,
              ),
          );
        }
        if (draw3D === "wind" && shown?.windRepresentation === "tubes") {
          lines.push(...windTubes.diagnostics());
        } else if (draw3D === "rh" || extra3D[draw3D]) {
          lines.push("Campo atmosférico activo");
        }
        $("live").textContent = lines.join("\n");
      } catch (e) {
        $("live").textContent = "Lectura GPU no disponible";
      }
    }
    frames++;
    if (now - fpsTime >= 1000) {
      $("fps").textContent = `${Math.round((frames * 1000) / (now - fpsTime))} FPS`;
      const measuredFPS = (frames * 1000) / (now - fpsTime);
      surfaceInterval =
        measuredFPS < 20
          ? 300
          : measuredFPS < 30
            ? 220
            : measuredFPS < 48
              ? 150
              : document.body.classList.contains("nimbo-mobile")
                ? 130
                : 100;
      if (volumeKey && !maximum && !busy && !preloadTask) {
        slowSamples = measuredFPS < 28 ? slowSamples + 1 : 0;
        fastSamples = measuredFPS > 48 ? fastSamples + 1 : 0;
        if (slowSamples >= 2 && volumeQuality > 0) {
          volumeQuality--;
          slowSamples = 0;
        }
        if (fastSamples >= 3 && volumeQuality < 3) {
          volumeQuality++;
          fastSamples = 0;
        }
      } else slowSamples = fastSamples = 0;
      fpsTime = now;
      frames = 0;
    }
  });
  startupProgress(82, "Cargando campos meteorológicos iniciales");
  await yieldUI();
  await update();

  if (!shown) throw Error("No se pudieron preparar los campos iniciales");

  startupProgress(92, "Preparando recursos gráficos");
  await yieldUI();
  await renderer.compileAsync(scene, camera);

  startupProgress(100, "Escena preparada");
  await yieldUI();

  starting = false;
  last = playLast = performance.now();
  $("startupLoading").remove();

  setTimeout(warm, 1500);

  function syncVolumeBounds(prefix, changed) {
    const a = $(prefix + "Bottom"),
      b = $(prefix + "Top");
    if (+a.value >= +b.value) {
      if (changed === a) a.value = +b.value - 0.5;
      else b.value = +a.value + 0.5;
    }
    $(prefix + "BottomValue").value = a.value;
    $(prefix + "TopValue").value = b.value;
  }
  for (const prefix of ["rh", "thermal"]) {
    for (const suffix of ["Bottom", "Top"]) {
      const el = $(prefix + suffix);
      el.oninput = () => syncVolumeBounds(prefix, el);
    }
    syncVolumeBounds(prefix);
  }
  function syncRHBounds(changed) {
    const a = $("rhMin"),
      b = $("rhMax");
    if (+a.value > +b.value) {
      if (changed === a) a.value = b.value;
      else b.value = a.value;
    }
    $("rhMinValue").value = a.value;
    $("rhMaxValue").value = b.value;
  }
  for (const id of ["rhMin", "rhMax"]) $(id).oninput = () => syncRHBounds($(id));
  syncRHBounds();

  // Controles unificados de capas, isosuperficies y altura.
  const configBands = {};
  (() => {
    const style = document.createElement("style");
    style.textContent = `
 .legacyVolumeControl{display:none!important}
 #panel .volumeBand .dualRange input{pointer-events:auto}
 #panel .volumeBand .dualSelected{
  background:rgba(255,255,255,.25);
  box-shadow:0 0 0 2px #eaf5ff;
 }
 #panel .rhBand .dualTrack{
  background:linear-gradient(90deg,#b86b26,#e8d44d 50%,#19bfa6 80%,#6133e0);
 }
 #panel .heightBand .dualTrack{background:#34475b}
 #panel .heightBand .dualSelected{
  background:#77c8df;
  box-shadow:none;
 }
 `;
    document.head.appendChild(style);

    const configs = [
      {
        prefix: "rh",
        group: ".rhOnly",
        min: 0,
        max: 100,
        width: 10,
        unit: "%",
        initial: 80,
        iso: 80,
        title: "Humedad relativa",
      },
      {
        prefix: "thermal",
        group: '[data-controls="temperature3d"]',
        min: -90,
        max: 50,
        width: 10,
        unit: "°C",
        initial: -10,
        iso: 0,
        title: "Temperatura",
      },
    ];

    for (const cfg of configs) {
      const p = cfg.prefix;
      const group = document.querySelector(cfg.group);
      const mode = $(p + "Representation");
      const compact = group.querySelector(".compactControls");

      // Recuperar el selector de representación.
      mode.closest("label").hidden = false;
      mode.options[0].textContent = "Capa";
      mode.options[1].textContent = "Isosuperficie";
      mode.add(new Option("Completo", "full"));
      mode.value = "volume";

      // Ocultar los controles antiguos sin romper sus referencias.
      if (p === "rh") {
        $("rhMin").closest("label").classList.add("legacyVolumeControl");
        $("rhMax").closest("label").classList.add("legacyVolumeControl");
      } else {
        $("thermalVolumeControl").classList.add("legacyVolumeControl");
        $("thermalIsoControl").classList.add("legacyVolumeControl");
      }

      // Una barra meteorológica para ambas modalidades.
      const block = document.createElement("div");
      block.className = "threshold3d thermalThreshold volumeBand " + (p === "rh" ? "rhBand" : "");
      block.innerHTML = `
   <span>${cfg.title}</span>
   <span class="thresholdValue"><output></output></span>
   <div class="dualRange">
    <div class="dualTrack"></div>
    <div class="dualSelected"></div>
    <input type="range" aria-label="${cfg.title}">
   </div>
   <small class="dualEnds">
    <span>${cfg.min} ${cfg.unit}</span>
    <span>${cfg.max} ${cfg.unit}</span>
   </small>`;

      group.insertBefore(block, compact);

      const slider = block.querySelector("input");
      const band = block.querySelector(".dualSelected");
      const out = block.querySelector("output");

      let layerValue = cfg.initial;
      let isoValue = cfg.iso;
      const span = cfg.max - cfg.min;

      function applyScalar() {
        if (mode.value === "full") {
          $(p + "Min").value = cfg.min;
          $(p + "Max").value = cfg.max;
          return;
        }
        const iso = mode.value === "iso";

        if (iso) {
          const v = Number(slider.value);
          isoValue = v;
          band.hidden = true;
          out.value = `${v} ${cfg.unit}`;

          if (p === "rh") {
            $("rhMax").value = 100;
            $("rhMin").value = v;
          } else {
            $("thermalIso").value = v;
          }
        } else {
          const lo = Number(slider.value) - cfg.width / 2;
          const hi = lo + cfg.width;

          layerValue = lo;
          band.hidden = false;
          band.style.left = ((lo - cfg.min) / span) * 100 + "%";
          band.style.right = ((cfg.max - hi) / span) * 100 + "%";

          out.value = `${lo} a ${hi} ${cfg.unit}`;

          $(p + "Min").value = lo;
          $(p + "Max").value = hi;
        }

        slider.setAttribute("aria-valuetext", out.value);
      }

      function configureScalar() {
        block.hidden = mode.value === "full";
        const iso = mode.value === "iso";
        const half = cfg.width / 2;

        slider.min = iso ? cfg.min : cfg.min + half;
        slider.max = iso ? cfg.max : cfg.max - half;
        slider.step = iso ? 1 : cfg.width;
        slider.value = iso ? isoValue : layerValue + half;

        const inset = iso ? 0 : (half / span) * 100;
        slider.style.left = inset + "%";
        slider.style.width = 100 - 2 * inset + "%";

        applyScalar();
      }

      slider.oninput = applyScalar;
      mode.addEventListener("change", configureScalar);
      configureScalar();

      configBands[p] = {
        min: cfg.min,
        max: cfg.max,
        width: cfg.width,
        read: () => ({ layer: layerValue, iso: isoValue }),
        write: (v) => {
          layerValue = v.layer;
          isoValue = v.iso;
          configureScalar();
        },
      };

      // Una única barra de altura con dos indicadores.
      const bottom = $(p + "Bottom");
      const top = $(p + "Top");

      bottom.closest("label").hidden = true;
      top.closest("label").hidden = true;

      const heightBlock = document.createElement("div");
      heightBlock.className = "threshold3d thermalThreshold heightBand";
      heightBlock.innerHTML = `
   <span>Intervalo vertical</span>
   <span class="thresholdValue"><output>0 a 22 km</output></span>
   <div class="dualRange">
    <div class="dualTrack"></div>
    <div class="dualSelected"></div>
   </div>
   <small class="dualEnds">
    <span>0 km</span><span>22 km</span>
   </small>`;

      group.insertBefore(heightBlock, compact);

      const heightTrack = heightBlock.querySelector(".dualRange");
      const heightSelected = heightBlock.querySelector(".dualSelected");
      const heightOut = heightBlock.querySelector("output");

      bottom.min = top.min = 0;
      bottom.max = top.max = 22;
      bottom.step = top.step = 0.5;

      bottom.value = 0;
      top.value = 22;

      bottom.setAttribute("aria-label", "Altura mínima");
      top.setAttribute("aria-label", "Altura máxima");

      heightTrack.append(bottom, top);

      function updateHeight(changed) {
        syncVolumeBounds(p, changed);

        const lo = Number(bottom.value);
        const hi = Number(top.value);

        heightSelected.style.left = (lo / 22) * 100 + "%";
        heightSelected.style.right = ((22 - hi) / 22) * 100 + "%";
        heightOut.value = `${lo} a ${hi} km`;

        bottom.setAttribute("aria-valuetext", lo + " km");
        top.setAttribute("aria-valuetext", hi + " km");
      }

      bottom.oninput = () => updateHeight(bottom);
      top.oninput = () => updateHeight(top);
      updateHeight();
    }

    syncNewIso();
    ui();
  })();

  initConfiguration({
    $,
    camera,
    controls,
    speeds: WIND_SPEEDS,
    bands: configBands,

    getLayers: () => ({
      "2d": layer2D,
      "2.5d": layer25D,
      "3d": layer3D,
    }),

    setLayers: (v) => {
      layer2D = v["2d"];
      layer25D = v["2.5d"];
      layer3D = v["3d"];

      for (const [attr, value] of [
        ["layer2d", layer2D],
        ["layer25d", layer25D],
        ["layer3d", layer3D],
      ]) {
        for (const b of document.querySelectorAll("[data-" + attr + "]")) {
          b.setAttribute("aria-pressed", String(b.dataset[attr] === value));
        }
      }
    },

    stop,

    finish: async () => {
      ui();

      const wanted = key(snapshot(Number($("time").value)));

      if (busy || !shown || key(shown) !== wanted) await update();

      if (!shown || key(shown) !== wanted) {
        throw Error("Configuración aplicada; no se pudieron cargar todos los campos");
      }
    },
  });
}
start().catch((e) => {
  document.getElementById("startupLoading")?.remove();
  document.getElementById("mapLoading").hidden = true;
  document.getElementById("error").textContent = e.message;
  document.getElementById("status").textContent = "No se pudo iniciar NIMBO";
  console.error(e);
});
