export function initTheme(T,scene){

 const style=document.createElement('style');

 style.textContent=`
 html[data-theme="light"]{
  color-scheme:light;
  background:#ffffff;
 }

 html[data-theme="light"] body{
  color:#203446;
  background:#ffffff;
 }

 html[data-theme="light"] header,
 html[data-theme="light"] footer,
 html[data-theme="light"] #player{
  background:#f1f5f8;
  color:#203446;
  border-color:#c7d4df;
 }

 html[data-theme="light"] #panel{
  background:#f7f9fc;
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
 html[data-theme="light"] #levels label,
 html[data-theme="light"] #thermalLevels label,
 html[data-theme="light"] #tempLevels label{
  background:#ffffff;
  color:#203446;
  border-color:#bacbd8;
 }

 html[data-theme="light"] button[aria-pressed=true],
 html[data-theme="light"] #levels label:has(input:checked),
 html[data-theme="light"] #thermalLevels label:has(input:checked),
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
  background:#ffffffed;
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
  background:#ffffff;
 }
 `;

 document.head.append(style);

 const button=document.createElement('button');
 button.type='button';
 button.id='themeToggle';

 document.querySelector('header').append(button);

 let theme='dark';

 try{
  if(localStorage.getItem('nimbo-theme')==='light'){
   theme='light';
  }
 }catch{}

 function apply(){

  const light=theme==='light';

  document.documentElement.dataset.theme=theme;

  scene.background=new T.Color(
   light?0xffffff:0x09131f
  );

  button.textContent=light?'☾ Oscuro':'☀ Claro';

  button.setAttribute(
   'aria-label',
   light?'Activar modo oscuro':'Activar modo claro'
  );

  try{
   localStorage.setItem('nimbo-theme',theme);
  }catch{}
 }

 button.onclick=()=>{
  theme=theme==='light'?'dark':'light';
  apply();
 };

 apply();
}
