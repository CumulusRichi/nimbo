export function initTheme(T, scene) {
  const style = document.createElement("style");

  style.textContent = `
 html[data-theme="light"]{
  color-scheme:light;
  background:#f6ece0;
 }

 html[data-theme="light"] body{
  color:#203446;
  background:#f6ece0;
 }

 html[data-theme="light"] header,
 html[data-theme="light"] footer,
 html[data-theme="light"] #player{
  background:#eef3f7;
  color:#203446;
  border-color:#c7d4df;
 }

 html[data-theme="light"] #panel{
  background:#eaf0f6;
  color:#203446;
  border-color:#c7d4df;
 }

 html[data-theme="light"] #panel .layerGroup{
  background:#eaf2f8;
  border-color:#bccfdd;
  border-left-color:#419bbb;
 }

 html[data-theme="light"] #panel .layer25d{
  background:#eaf5ef;
  border-left-color:#469c76;
 }

 html[data-theme="light"] #panel .layer3d{
  background:#efedf7;
  border-left-color:#9275cb;
 }

 html[data-theme="light"] button,
 html[data-theme="light"] select,
 html[data-theme="light"] :is(#levels,#pressureLevels) label,
 html[data-theme="light"] :is(#thermalLevels,#isentropicLevels,#geopotentialLevels) label,
 html[data-theme="light"] #tempLevels label{
  background:#f6ece0;
  color:#203446;
  border-color:#bacbd8;
 }

 html[data-theme="light"] button[aria-pressed=true],
 html[data-theme="light"] :is(#levels,#pressureLevels) label:has(input:checked),
 html[data-theme="light"] :is(#thermalLevels,#isentropicLevels,#geopotentialLevels) label:has(input:checked),
 html[data-theme="light"] #tempLevels label:has(input:checked){
  background:#cce5f7;
  color:#174b70;
  border-color:#559bc9;
 }

 html[data-theme="light"] #panel [data-model=ifs][aria-pressed=true]{
  background:#cce5f7;
  color:#174b70;
 }

 html[data-theme="light"] #panel [data-model=gfs][aria-pressed=true]{
  background:#f5dfcb;
  color:#75441f;
 }

 html[data-theme="light"] h2,
 html[data-theme="light"] h3,
 html[data-theme="light"] small,
 html[data-theme="light"] summary,
 html[data-theme="light"] .muted,
 html[data-theme="light"] #status{
  color:#456174;
 }

 html[data-theme="light"] #heightControl,
 html[data-theme="light"] #forecastStamp,
 html[data-theme="light"] #mapLoading,
 html[data-theme="light"] #legendStack .legend,
 html[data-theme="light"] .badge{
  background:#f5f8fbed;
  color:#203446;
  border:1px solid #bdccd8;
 }

 html[data-theme="light"] #heightControl output,
 html[data-theme="light"] #heightControl .miniToggle,
 html[data-theme="light"] .heightTicks,
 html[data-theme="light"] #forecastStamp span,
 html[data-theme="light"] #mapLoadingDetail,
 html[data-theme="light"] .legendTitle,
 html[data-theme="light"] .legendNote,
 html[data-theme="light"] .legend small,
 html[data-theme="light"] #legendStack span{
  color:#38566c;
 }

 html[data-theme="light"] #fps,
 html[data-theme="light"] #bufferStatus{
  color:#22765e;
 }

 html[data-theme="light"] #error{
  color:#b82d32;
 }

 html[data-theme="light"] #isobarGuide text{
  fill:#203446;
  stroke:#ffffff;
 }

 html[data-theme="light"] #isobarGuide line{
  stroke:#506a7e;
 }

 html[data-theme="light"] a{
  color:#166a9c;
 }

 html[data-theme="light"] section{
  border-bottom-color:#c8d5df;
 }

 html[data-theme="light"]:fullscreen{
  background:#f6ece0;
 }
 /* Institutional identity */
 #institutionName {
  font-size:13px;
  font-weight:500;
  line-height:1.3;
  color:#a9bdce;
  max-width:260px;
 }

 @media(max-width:700px){
  #institutionName {
   font-size:10px;
   max-width:180px;
  }
 }

 /* Light theme: readable text */
 html[data-theme="light"] #institutionName,
 html[data-theme="light"] #resolution,
 html[data-theme="light"] #timeTicks,
 html[data-theme="light"] #player #validTime,
 html[data-theme="light"] #panel h3,
 html[data-theme="light"] #panel .densityEnds {
  color:#405a70;
 }

 html[data-theme="light"] #forecastModel,
 html[data-theme="light"] #hour,
 html[data-theme="light"] #mapLoadingText {
  color:#203446;
 }

 /* Transport and selected controls */
 html[data-theme="light"] button,
 html[data-theme="light"] select {
  background:#f5f8fb;
  color:#203446;
  border-color:#9bafc0;
 }

 html[data-theme="light"] button:hover:not(:disabled),
 html[data-theme="light"] select:hover {
  background:#e0eaf3;
 }

 html[data-theme="light"] #play[aria-pressed=true],
 html[data-theme="light"] #fullscreen[aria-pressed=true] {
  background:#cce5f7;
  color:#174b70;
  border-color:#559bc9;
 }

 html[data-theme="light"] button:disabled {
  opacity:.55;
 }

 html[data-theme="light"] #preloadForecast {
  border-color:#729c91;
 }

 html[data-theme="light"] #preloadText,
 html[data-theme="light"] #bufferStatus {
  color:#246854;
 }

 html[data-theme="light"] #player[aria-busy=true] #status {
  color:#865719;
 }

 /* Sliders and focus indicators */
 html[data-theme="light"] input,
 html[data-theme="light"] #player #time,
 html[data-theme="light"] .heightSlider input,
 html[data-theme="light"] #panel .compactControls input[type=range] {
  accent-color:#467b9e;
 }

 html[data-theme="light"] #mapProgress,
 html[data-theme="light"] #loadProgress {
  accent-color:#467b9e;
 }

 html[data-theme="light"] #preloadProgress {
  accent-color:#39856d;
 }

 html[data-theme="light"] button:focus-visible,
 html[data-theme="light"] input:focus-visible,
 html[data-theme="light"] select:focus-visible {
  outline-color:#246a9a;
 }

 html[data-theme="light"] #panel .variablesDivider {
  background:linear-gradient(90deg,transparent,#a8bccd 18%,#a8bccd 82%,transparent);
 }

 html[data-theme="light"] #legendText span:before,
 html[data-theme="light"] #baseText span:before,
 html[data-theme="light"] #surfaceText span:before {
  border-left-color:#506a7e;
 }

 html[data-theme="light"]:-webkit-full-screen {
  background:#f6ece0;
 }

 `;

  document.head.append(style);

  const button = document.createElement("button");
  button.type = "button";
  button.id = "themeToggle";

  document.querySelector("header").append(button);

  let theme = "dark";

  try {
    if (localStorage.getItem("nimbo-theme") === "light") {
      theme = "light";
    }
  } catch {}

  function apply() {
    const light = theme === "light";

    document.documentElement.dataset.theme = theme;

    scene.background = new T.Color(light ? 0xf6ece0 : 0x09131f);

    button.textContent = light ? "☾ Oscuro" : "☀ Claro";

    button.setAttribute("aria-label", light ? "Activar modo oscuro" : "Activar modo claro");

    try {
      localStorage.setItem("nimbo-theme", theme);
    } catch {}
  }

  button.onclick = () => {
    theme = theme === "light" ? "dark" : "light";
    apply();
  };

  apply();
}
