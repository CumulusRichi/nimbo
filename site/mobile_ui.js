export function initMobileUI() {
  const $ = (id) => document.getElementById(id);
  const body = document.body,
    panel = $("panel"),
    header = document.querySelector("header");
  const stage = document.querySelector(".stage"),
    stamp = $("forecastStamp");
  const mq = matchMedia(
    "(max-width:700px), (orientation:landscape) and (max-height:520px) and (pointer:coarse)",
  );
  const mobileClass = "nimboMobileOnly";
  const add = (parent, tag, id, html = "") => {
    const e = document.createElement(tag);
    e.id = id;
    e.className = mobileClass;
    e.innerHTML = html;
    parent.append(e);
    return e;
  };
  const head = add(
    panel,
    "div",
    "mobileSheetHead",
    `
  <button type="button" id="mobileSheetGrip" aria-label="Cambiar altura del panel"><span></span></button>
  <div class="mobileSheetRow"><strong id="mobileSheetTitle">Capas</strong>
  <div id="mobileTabs" role="group" aria-label="Grupos de variables">
   <button type="button" data-mobile-tab="2d" aria-pressed="true">2D</button>
   <button type="button" data-mobile-tab="25d" aria-pressed="false">2.5D</button>
   <button type="button" data-mobile-tab="3d" aria-pressed="false">3D</button>
  </div><button type="button" id="mobileSheetClose" aria-label="Cerrar panel">⌄</button></div>`,
  );
  panel.prepend(head);
  const settings = add(
    panel,
    "section",
    "mobileSettings",
    '<h2>Aplicación</h2><div id="mobileActions"></div>',
  );
  const actions = $("mobileActions");
  const model = add(
    header,
    "select",
    "mobileModel",
    '<option value="ifs">IFS</option><option value="gfs">GFS</option>',
  );
  model.setAttribute("aria-label", "Modelo meteorológico");
  header.querySelector("strong").after(model);
  const gear = add(header, "button", "mobileSettingsToggle", "⚙");
  gear.type = "button";
  gear.setAttribute("aria-label", "Ajustes");
  gear.setAttribute("aria-controls", "panel");
  const tools = add(
    stage,
    "div",
    "mobileMapTools",
    '<button type="button" id="mobileZ" aria-label="Exageración vertical" aria-expanded="false">Z</button>',
  );
  const legend = add(stage, "button", "mobileLegendToggle", "Leyendas ▾");
  legend.type = "button";
  legend.setAttribute("aria-controls", "legendStack");
  const dates = add(stamp, "button", "mobileDateToggle", "⋯");
  dates.type = "button";
  dates.setAttribute("aria-label", "Detalles de fecha y hora");
  dates.setAttribute("aria-expanded", "false");

  let active = false,
    tab = "2d",
    lastLayer = "2d",
    sheet = 0,
    z = false,
    legendOpen = false,
    dateOpen = false;
  const moves = [];
  function move(node, dest) {
    const marker = document.createComment("mobile-slot:" + node.id);
    node.before(marker);
    moves.push([node, marker]);
    dest.append(node);
  }
  function restore() {
    for (const [node, marker] of moves.splice(0).reverse()) {
      marker.replaceWith(node);
    }
  }
  function overlay(key, next, button) {
    body.dataset[key] = next ? "open" : "closed";
    button.setAttribute("aria-expanded", String(next));
  }
  function paintTab() {
    body.dataset.mobileTab = tab;
    $("mobileSheetTitle").textContent = tab === "settings" ? "Ajustes" : "Capas";
    for (const b of head.querySelectorAll("[data-mobile-tab]"))
      b.setAttribute("aria-pressed", String(b.dataset.mobileTab === tab));
  }
  function setSheet(n) {
    sheet = Math.max(0, Math.min(2, n));
    if (sheet === 0 && tab === "settings") {
      tab = lastLayer;
      paintTab();
    }
    body.dataset.mobileSheet = ["closed", "half", "full"][sheet];
    $("mobileSheetGrip").setAttribute("aria-expanded", String(sheet > 0));
    gear.setAttribute("aria-expanded", String(sheet > 0 && tab === "settings"));
    if (sheet === 0) panel.scrollTop = 0;
  }
  function setTab(name) {
    tab = name;
    if (name !== "settings") lastLayer = name;
    paintTab();
    panel.scrollTop = 0;
    setSheet(Math.max(1, sheet));
  }
  for (const b of head.querySelectorAll("[data-mobile-tab]"))
    b.onclick = () => setTab(b.dataset.mobileTab);
  gear.onclick = () => {
    if (tab === "settings" && sheet > 0) setSheet(0);
    else setTab("settings");
  };
  $("mobileSheetClose").onclick = () => setSheet(0);
  const grip = $("mobileSheetGrip");
  let dragStart = null,
    swiped = false;
  grip.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    dragStart = e.clientY;
    swiped = false;
    grip.setPointerCapture(e.pointerId);
  };
  grip.onpointerup = (e) => {
    if (dragStart === null) return;
    const dy = e.clientY - dragStart;
    dragStart = null;
    if (Math.abs(dy) > 28) {
      swiped = true;
      setSheet(sheet + (dy < 0 ? 1 : -1));
    }
  };
  grip.onpointercancel = () => {
    dragStart = null;
    swiped = false;
  };
  grip.onclick = () => {
    if (swiped) {
      swiped = false;
      return;
    }
    setSheet((sheet + 1) % 3);
  };
  $("mobileZ").onclick = () => {
    z = !z;
    overlay("mobileZ", z, $("mobileZ"));
  };
  legend.onclick = () => {
    legendOpen = !legendOpen;
    overlay("mobileLegend", legendOpen, legend);
    legend.textContent = legendOpen ? "Leyendas ▴" : "Leyendas ▾";
  };
  dates.onclick = () => {
    dateOpen = !dateOpen;
    overlay("mobileDate", dateOpen, dates);
  };
  model.onchange = () => document.querySelector('[data-model="' + model.value + '"]')?.click();
  $("model").addEventListener("change", () => {
    model.value = $("model").value;
  });

  function sync() {
    if (mq.matches === active) return;
    active = mq.matches;
    if (active) {
      for (const id of [
        "institutionName",
        "copyConfig",
        "loadConfig",
        "resetCamera",
        "themeToggle",
        "preloadForecast",
        "playbackSpeed",
        "timeMode",
      ])
        move($(id), actions);
      move(document.querySelector("#player .loadStatus"), settings);
      move($("fullscreen"), tools);
      body.classList.add("nimbo-mobile");
      model.value = $("model").value;
      body.dataset.mobileTab = tab;
      setSheet(0);
      z = legendOpen = dateOpen = false;
      overlay("mobileZ", false, $("mobileZ"));
      overlay("mobileLegend", false, legend);
      overlay("mobileDate", false, dates);
      legend.textContent = "Leyendas ▾";
    } else {
      body.classList.remove("nimbo-mobile");
      restore();
    }
  }
  mq.addEventListener("change", sync);
  sync();
}
