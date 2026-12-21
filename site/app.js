import {initTheme} from './theme.js?v=158';
import {createThermalMapControls} from './temperature_pressure_ui.js?v=152';
import * as THREE from 'three';
import {createPressureGuide} from './pressure_guide.js?v=123';
import {createScene} from './scene.js?v=167';
import {initTerrain} from './terrain.js?v=167';
import {landMask} from './landmask.js?v=100';
import {get} from './data.js?v=137';
import {available as preloadAvailable,forecastPlan,preloadForecast} from './preload.js?v=150';
import {createTemperature} from './temperature.js?v=167';
import {createMSLP} from './mslp.js?v=167';
import {createRH} from './rh.js?v=170';
import {createPrecipitation,gradient as ppGradient} from './precipitation.js?v=167';
import {createPWAT,gradient as pwGradient} from './pwat.js?v=167';
import {createTemperature3D} from './temperature3d.js?v=170';
import {createTemperatureAdvection} from './temperature_advection.js?v=170';
import {createOmega} from './omega.js?v=170';
import {createWindTubes} from './wind_tubes.js?v=171';
import {createCloudCover} from './cloud_cover.js?v=125';
import {createVorticity} from './vorticity.js?v=170';
import {createFreezingLevel} from './freezing_level.js?v=125';
import {layoutContourLabels} from './contours.js?v=151';
import {createWind,LEVELS} from './wind.js?v=137';
import {createGeography,createBorders} from './geography.js?v=167';
import {createVolumeRenderer} from './volume_resolution.js?v=170';
async function start(){
const $=id=>document.getElementById(id);
$('tempContours').checked=false;
$('regionalCapitals').checked=false;
$('borders').checked=true;
$('maxVolumeQuality').checked=false;

let starting=true;
function startupProgress(value,text){
    if(!starting)return;
    $('startupProgress').value=value;
    $('startupPercent').textContent=value+' %';
    $('startupText').textContent=text;
}
const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,30));
startupProgress(5,'Inicializando entorno gráfico');
await yieldUI();
$('togglePanel').onclick=()=>{const hidden=$('panel').classList.toggle('collapsed');$('togglePanel').setAttribute('aria-expanded',String(!hidden));};
for(const b of document.querySelectorAll('[data-model]'))b.onclick=()=>{for(const x of document.querySelectorAll('[data-model]'))x.setAttribute('aria-pressed',String(x===b));$('model').value=b.dataset.model;$('model').dispatchEvent(new Event('change'));};
for(const [attr,id] of [['mode','windMode'],['terrain','terrain']]){
  const buttons=document.querySelectorAll(`[data-${attr}]`);
  for(const b of buttons)b.onclick=()=>{
    if($(id).value===b.dataset[attr])return;
    for(const x of buttons)x.setAttribute('aria-pressed',String(x===b));
    $(id).value=b.dataset[attr];$(id).dispatchEvent(new Event('change'));
  };
}
$('windMin').addEventListener('input',()=>{$('windMinValue').value=$('windMin').value;});
$('windMode').addEventListener('change',()=>{$('badge').textContent=$('windMode').value==='3d'?'Circulación U, V, omega · experimental':'Flujo horizontal · alturas geopotenciales';});

const W=138,H=100,X=lon=>lon+75,Z=lat=>-20-lat,STEP=1/30;
for(const level of LEVELS){const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.className='level';box.value=level;box.checked=level==='925';label.append(box,level==='10m'?'10 m':level);$('levels').append(label);}
const {scene,renderer,camera,controls,floor}=createScene($,W,H,X,Z);
const volumeRenderer=createVolumeRenderer(THREE,renderer,scene,camera);
const geography=createGeography($,scene,camera,renderer,floor,get);

// Static double outline outside the domain; no additional textures or animation.
for(const [margin,color,opacity] of [[.08,0x7c95a7,.85],[.65,0x324b60,.70]]){
 const x=W/2+margin,z=H/2+margin;
 const geometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-x,.045,-z),new THREE.Vector3(x,.045,-z),new THREE.Vector3(x,.045,z),new THREE.Vector3(-x,.045,z)]);
 scene.add(new THREE.LineLoop(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false})));
}

const viewport=new THREE.Vector2();if(matchMedia("(max-width: 700px)").matches)renderer.setPixelRatio(1);
initTheme(THREE,scene);
await yieldUI();
await initTerrain($,scene,floor,W,H,get,startupProgress);
startupProgress(76,'Preparando entorno meteorológico');
await yieldUI();
const mask=await landMask(THREE);
const borders=createBorders($,scene,floor,mask);
borders.update(true);
const temperature=createTemperature(THREE,get,scene,floor,mask),pressure=createMSLP(THREE,get,scene,floor,mask),humidity=createRH(THREE,get,scene),wind=createWind({get,scene,renderer,camera,viewport,$});
const extra2D={precipitation:createPrecipitation(THREE,get,scene,floor,mask),pwat:createPWAT(THREE,get,scene,floor,mask)};
const extra25D={freezing_level:createFreezingLevel(THREE,get,scene),cloud_cover:createCloudCover(THREE,get,scene,floor)};
const extra3D={temperature3d:createTemperature3D(THREE,get,scene),vorticity:createVorticity(THREE,get,scene),temperature_advection:createTemperatureAdvection(THREE,get,scene),omega:createOmega(THREE,get,scene)};
const windTubes=createWindTubes(THREE,scene,$,wind.loadVolume,wind.windMeta);
let layer2D='temperature',layer25D='none',layer3D='wind';
const pressureGuide=createPressureGuide(THREE,camera,$);
function setLegend(kind,title,ticks,note=''){const layer2D=kind==='layer2D',layer25D=kind==='layer25D';$(layer25D?'surfaceTitle':layer2D?'baseTitle':'atmosTitle').textContent=title;const el=$(layer25D?'surfaceText':layer2D?'baseText':'legendText');el.replaceChildren(...ticks.map((t,i)=>{const s=document.createElement('span');s.textContent=Array.isArray(t)?t[0]:t;s.style.left=`${Array.isArray(t)?t[1]:100*i/(ticks.length-1)}%`;return s;}));$(layer25D?'surfaceNote':layer2D?'baseNote':'atmosNote').textContent=note;}
// Keep the currently committed scene visible while the next pair is prepared.
let previous2D=null,previous25D=null,previous3D=null,shown=null,prepared=null,shownInit=null;
let generation=0,busy=false,playing=false,frameIndex=0,clock=0,times=[],last=performance.now(),acc=0,frames=0,fpsTime=last;
let playLast=performance.now();
const volumeQualities=[48,64,96,128],volumeScales=[.6,.75,.85,1],lightStrides=[8,6,4,4];
let volumeQuality=3,volumeKey='',slowSamples=0,fastSamples=0,lastMaximum=false;
const FRAME_MS=1600;let lastDiag=0,lastLabels=0,lastReadout=0,seekTimer;
function parseInit(value){
 if(typeof value!=='string'||!value.trim())return null;
 const iso=value.trim().replace(' ','T');const utc=/Z$|[+-]\d{2}:?\d{2}$/i.test(iso)?iso:iso+'Z';
 const ms=Date.parse(utc);return Number.isFinite(ms)?ms:null;
}
function fmtUTC(ms){return new Date(ms).toISOString().slice(0,16).replace('T',' ')+' UTC';}
let stampKey='';
function paintStamp(blend){
 const has=shown&&shownInit!==null&&Number.isFinite(times[frameIndex]);
 const minutes=has?Math.round((times[frameIndex]+(times[Math.min(frameIndex+1,times.length-1)]-times[frameIndex])*blend)*60):null;
 const k=JSON.stringify([has?shown.model:null,has?shownInit:null,minutes]);if(k===stampKey)return;stampKey=k;
 $('forecastModel').textContent=has?(shown.model==='ifs'?'ECMWF IFS':'NOAA GFS'):'Sin campos activos';
 $('forecastInit').textContent=has?'Inicio: '+fmtUTC(shownInit):'Inicio: —';
 $('forecastValid').textContent=has?'Válido: '+fmtUTC(shownInit+minutes*60000):'Válido: —';
}
function syncPlay(){const b=$('play');b.innerHTML=playing?'Ⅱ <span>Pausar</span>':'▶ <span>Reproducir</span>';b.setAttribute('aria-pressed',String(playing));b.setAttribute('aria-label',playing?'Pausar pronóstico':'Reproducir pronóstico');}
function stop(){playing=false;playLast=performance.now();syncPlay();}
function timeTicks(){const el=$('timeTicks');if(!times.length){el.replaceChildren();return;}const indexes=[0,Math.round((times.length-1)/4),Math.round((times.length-1)/2),Math.round(3*(times.length-1)/4),times.length-1];el.replaceChildren(...indexes.map(i=>{const s=document.createElement('span');s.textContent='+'+times[i]+' h';return s;}));}
function snapshot(t){return {t,thermalMap:layer3D==='temperature3d'&&$('thermalRepresentation').value==='map',thermalLevels:layer3D==='temperature3d'&&$('thermalRepresentation').value==='map'?[...document.querySelectorAll('.thermalLevel:checked')].map(x=>Number(x.value)):[],model:$('model').value,layer2D,layer25D,layer3D,levels:layer3D==='wind'?($('windRepresentation').value==='tubes'?['925']:[...document.querySelectorAll('.level:checked')].map(x=>x.value)):[],mode:layer3D==='wind'&&$('windRepresentation').value==='tubes'?'3d':$('windMode').value,windRepresentation:layer3D==='wind'?$('windRepresentation').value:'particles'};}
const key=c=>JSON.stringify(c);
const selectionKey=c=>key({...c,t:0});
let preloadTask=null,preloadReady=null;
function syncPreload(){const b=$('preloadForecast');const active=!!preloadTask,c=snapshot(0),hasData=c.layer2D!=='none'||c.layer25D!=='none'||(c.layer3D==='wind'?c.levels.length>0:c.layer3D!=='none');
 b.disabled=!preloadAvailable()||(!active&&(busy||!shown||!hasData));b.textContent=active?'✕ Cancelar':preloadReady===selectionKey(c)?'✓ Precargado':'↓ Precargar';b.setAttribute('aria-label',active?'Cancelar precarga':'Precargar todo el pronóstico de las capas seleccionadas');b.title=preloadAvailable()?(c.layer3D==='wind'&&c.windRepresentation==='tubes'?'Descarga los datos y calcula los tubos de todos los plazos; usa caché local':'Descarga los plazos de las capas activas; usa espacio local del navegador'):'Caché persistente no disponible';$('play').disabled=active||!hasData;}
function invalidatePreload(c){const k=selectionKey(c);if(preloadTask&&preloadTask.key!==k){preloadTask.controller.abort();$('preloadText').textContent='Cancelando precarga anterior…';}if(preloadReady&&preloadReady!==k){preloadReady=null;if(!preloadTask)$('preloadText').textContent='';}syncPreload();}
$('preloadForecast').onclick=async()=>{
 if(preloadTask){preloadTask.controller.abort();$('preloadText').textContent='Cancelando…';return;}
 if(busy||!shown)return;stop();const c=snapshot(0),k=selectionKey(c),controller=new AbortController();const task={key:k,controller};preloadTask=task;preloadReady=null;syncPreload();$('preloadProgress').hidden=false;$('preloadProgress').removeAttribute('value');$('preloadText').textContent='Comprobando archivos…';
 try{const plan=await forecastPlan(c,get,controller.signal);const result=await preloadForecast(plan,{signal:controller.signal,concurrency:matchMedia('(max-width:700px)').matches?2:3,onProgress:p=>{if(controller.signal.aborted)return;const bar=$('preloadProgress');bar.max=p.fileTotal;bar.value=p.files;$('preloadText').textContent=`${p.done}/${p.total} plazos · ${p.files}/${p.fileTotal} archivos · ${(p.bytes/1048576).toFixed(1)} MiB`;}});
 if(selectionKey(snapshot(0))!==k||controller.signal.aborted)throw new DOMException('Precarga cancelada','AbortError');
 if(c.layer3D==='wind'&&c.windRepresentation==='tubes'){const bar=$('preloadProgress');bar.max=result.total;bar.value=0;$('preloadText').textContent=`Datos ${result.total}/${result.total} · Tubos 0/${result.total}`;await windTubes.precalculate(c.model,result.total,{signal:controller.signal,onProgress:p=>{if(controller.signal.aborted)return;bar.max=p.total;bar.value=p.done;$('preloadText').textContent=`Datos ${result.total}/${result.total} · Tubos ${p.done}/${p.total}`;}});if(selectionKey(snapshot(0))!==k||controller.signal.aborted)throw new DOMException('Precarga cancelada','AbortError');}
 preloadReady=k;$('preloadText').textContent=c.layer3D==='wind'&&c.windRepresentation==='tubes'?`✓ Datos y tubos ${result.total}/${result.total} preparados`:`✓ ${result.total}/${result.total} plazos en caché · ${(result.networkBytes/1048576).toFixed(1)} MiB nuevos`;
 }catch(e){$('preloadText').textContent=e.name==='AbortError'?'Precarga cancelada · se conservan los archivos guardados':'Precarga incompleta: '+e.message;}
 finally{if(preloadTask===task){preloadTask=null;$('preloadProgress').hidden=true;syncPreload();warm();}}
};

function module2D(c){return c.layer2D==='temperature'?temperature:c.layer2D==='mslp'?pressure:extra2D[c.layer2D];}
function module3D(c){return !c?null:c.layer3D==='rh'?humidity:c.layer3D==='wind'&&c.windRepresentation==='tubes'?windTubes:extra3D[c.layer3D];}
function prepare(c){
 const job={key:key(c),done:0,total:0,ready:false,error:null,ms:0};const started=performance.now();
 const track=fn=>{job.total++;return Promise.resolve().then(fn).then(p=>{job.done++;return p;});};
 const bm=module2D(c),sm=extra25D[c.layer25D],am=module3D(c);
 job.promise=Promise.all([bm?track(()=>bm.load(c.model,c.t)):null,sm?track(()=>sm.load(c.model,c.t)):null,am?track(()=>am.load(c.model,c.t,c)):null,c.layer3D==='wind'&&c.windRepresentation!=='tubes'&&c.levels.length?track(()=>wind.prepare(c.model,c.t,c.levels,c.mode)):null]).then(([bp,sp,rh,wp])=>{
  const metas=[bp?.m,sp?.m,rh?.m,wp?.vol?.m,...(wp?.packs||[]).map(p=>p.m)].filter(Boolean);
  if(metas.some(m=>m.forecast_date!==metas[0].forecast_date||m.times.join()!==metas[0].times.join()))throw Error('Capas de corridas distintas');
  job.ready=true;job.ms=performance.now()-started;return {bp,sp,rh,wp,metas};
 }).catch(e=>{job.error=e;throw e;});
 job.promise.catch(()=>{});return job;
}
let loadingJob=null,loadingSince=0;
function paintLoad(){const j=loadingJob,active=busy;$('player').setAttribute('aria-busy',String(active));syncPreload();$('loadProgress').hidden=!active;$('mapLoading').hidden=!active||performance.now()-loadingSince<180;
 if(!active)return;const count=j?.total||0,done=j?.done||0;
 for(const id of ['loadProgress','mapProgress']){const p=$(id);p.max=Math.max(1,count);if(count)p.value=done;else p.removeAttribute('value');}
 const text=count?`Cargando capas ${done}/${count}…`:'Preparando campos…';$('status').textContent=text;$('mapLoadingText').textContent=text;$('mapLoadingDetail').textContent=shown?'Se mantiene el último plazo disponible':'Preparando la escena inicial';
}
// One look-ahead only. Compressed preloading is unchanged; this queue stages GPU textures.
function clearWarm(){for(const mod of [temperature,pressure,humidity,...Object.values(extra2D),...Object.values(extra25D),...Object.values(extra3D),windTubes,wind])mod.clearWarm?.();}
function warm(){
 if(starting||preloadTask||!shown||busy||document.hidden||shown.layer2D==='none'&&shown.layer25D==='none'&&shown.layer3D==='none')return;
 const max=Number($('time').max),c=snapshot(shown.t>=max?0:shown.t+1);
 if(key({...c,t:shown.t})!==key(shown))return;if(prepared?.key===key(c))return;
 clearWarm();const job=prepared=prepare(c);job.gpuReady=false;job.tasks=null;
 job.promise.then(({bp,sp,rh,wp})=>{
  if(prepared!==job)return;const tasks=[];
  for(const [mod,p] of [[module2D(c),bp],[extra25D[c.layer25D],sp],[module3D(c),rh]])if(mod?.warm&&p)tasks.push(()=>mod.warm(p,renderer));
  if(wp)tasks.push(...wind.warmTasks(wp));job.tasks=tasks;job.gpuReady=!tasks.length;
 }).catch(e=>{if(prepared===job&&!job.error){console.warn('Preparación GPU no disponible',e);clearWarm();job.tasks=[];job.gpuReady=true;}});
}
function advanceWarm(){
 const job=prepared;if(!job||busy||preloadTask||document.hidden||!job.ready||job.gpuReady||!job.tasks)return;
 try{const task=job.tasks.shift();if(task)task();job.gpuReady=!job.tasks.length;}
 catch(e){console.warn('Preparación GPU: se usará la carga normal',e);clearWarm();job.tasks=[];job.gpuReady=true;}
}

async function update(){
 clearTimeout(seekTimer);const started=performance.now(),token=++generation,c=snapshot(Number($('time').value));busy=true;loadingSince=started;invalidatePreload(c);$('error').textContent='';
 const reuse=prepared?.key===key(c)&&!prepared.error;if(!reuse)clearWarm();const job=reuse?prepared:prepare(c);prepared=null;loadingJob=job;$('bufferStatus').textContent='';paintLoad();let applying=false;
 try{const {bp,sp,rh,wp,metas}=await job.promise;if(token!==generation)return;
  applying=true;if(previous2D!==c.layer2D){temperature.hide();pressure.show(null);for(const v of Object.values(extra2D))v.show(null);}
  if(previous25D!==c.layer25D){for(const v of Object.values(extra25D))v.show(null);}
  if(previous3D!==c.layer3D||shown?.windRepresentation!==c.windRepresentation){humidity.show(null);for(const v of Object.values(extra3D))v.show(null);windTubes.show(null);}
  const applyStart=performance.now();if(c.layer2D==='temperature')temperature.show(bp);else module2D(c)?.show(bp);
  extra25D[c.layer25D]?.show(sp);module3D(c)?.show(rh);if(wp)wind.show(wp,!shown||c.model!==shown.model||c.t!==frameIndex&&c.t!==frameIndex+1);else wind.clear();
  previous2D=c.layer2D;previous25D=c.layer25D;previous3D=c.layer3D;shown=c;shownInit=parseInit(metas[0]?.forecast_date);frameIndex=c.t;const oldTimes=times;times=metas[0]?.times??times;
  if(times.length){$('time').max=times.length-1;if(oldTimes!==times&&oldTimes.join()!==times.join())timeTicks();}
  clock=0;playLast=performance.now();lastLabels=-Infinity;paintStamp(0);const applyMs=performance.now()-applyStart;$('status').textContent=`${c.model.toUpperCase()} · ${Math.round(performance.now()-started)} ms · escena ${Math.round(applyMs)} ms`;
 }catch(e){if(token===generation){if(applying){temperature.hide();pressure.show(null);humidity.show(null);for(const v of [...Object.values(extra2D),...Object.values(extra25D),...Object.values(extra3D),windTubes])v.show(null);wind.clear();shown=null;shownInit=null;previous2D=previous25D=previous3D=null;paintStamp(0);}$('error').textContent=e.message+(shown?' · Se mantiene el último campo disponible':'');$('status').textContent='Campos no disponibles';stop();}}
 finally{if(token===generation){busy=false;loadingJob=null;paintLoad();if(shown&&key(shown)===key(c))warm();}}
}
function syncWindRepresentation(){const tube=layer3D==='wind'&&$('windRepresentation').value==='tubes';$('tubeControls').hidden=!tube;$('timeMode').querySelector('option[value="continuous"]').disabled=tube;if(tube&&$('timeMode').value!=='native'){$('timeMode').value='native';clock=0;}}
function ui(){syncWindRepresentation();for(const x of document.querySelectorAll('.cloudOnly'))x.hidden=layer25D!=='cloud_cover';for(const k of ['pwat','precipitation','freeze'])for(const x of document.querySelectorAll('.'+k+'Only'))x.hidden=k==='freeze'?layer25D!=='freezing_level':layer2D!==k;for(const x of document.querySelectorAll('.baseOnly'))x.hidden=layer2D==='none';for(const x of document.querySelectorAll('.pressureOnly'))x.hidden=layer2D!=='mslp';for(const x of document.querySelectorAll('.windOnly'))x.hidden=layer3D!=='wind'||(x.classList.contains('particleOnly')&&$('windRepresentation').value==='tubes');for(const x of document.querySelectorAll('.tempOnly'))x.hidden=layer2D!=='temperature';for(const x of document.querySelectorAll('.rhOnly'))x.hidden=layer3D!=='rh';for(const k of Object.keys(extra3D))for(const x of document.querySelectorAll(`[data-controls="${k}"]`))x.hidden=layer3D!==k;$('graphicHint').hidden=layer2D!=='none'||layer25D!=='none'||layer3D!=='none';$('baseLegend').hidden=layer2D==='none';$('surfaceLegend').hidden=layer25D==='none';$('atmosLegend').hidden=layer3D==='none';$('baseGradient').style.background=layer2D==='temperature'?'linear-gradient(90deg,#323895,#426cb0,#659bc8,#91c4de,#bde2ee,#e5f5ee,#ffffbe,#fee597,#fcba74,#f98e52,#eb5a3a,#cf2827,#a00125)':'linear-gradient(90deg,#3059a6,#f2dea1,#a6303d)';setLegend('layer2D',layer2D==='temperature'?'Temperatura a 2 m · °C':'Presión MSL · hPa',layer2D==='temperature'?['−20','−10','0','10','20','30','40']:['980','990','1000','1010','1020','1030','1040'],layer2D==='mslp'?'Isobaras cada 2 hPa':layer2D==='temperature'&&$('tempContours').checked?'Isotermas cada 2 °C':'');$('legend').style.background=layer3D==='rh'?'linear-gradient(90deg,#b86b26,#e8d44d 50%,#19bfa6 80%,#6133e0)':'linear-gradient(90deg,#67e8fa,#66e6a8,#f8e16a,#fb7655)';setLegend('atmos',layer3D==='rh'?'Humedad relativa · %':'Rapidez del viento · m/s',layer3D==='rh'?['0','20','40','60','80','100']:['0','20','40','60+']);if(layer2D==='precipitation'){ $('baseGradient').style.background=ppGradient;setLegend('layer2D','Precipitación desde inicio · mm',['0','10','20','30','40','50+'],'Saturación cromática desde 50 mm');}if(layer2D==='pwat'){ $('baseGradient').style.background=pwGradient;setLegend('layer2D','Agua precipitable parcial · mm',[['0',0],['20',200/7],['40',400/7],['50',500/7],['60',600/7],['70+',100]],'Integración de niveles disponibles');}if(layer25D==='freezing_level'){ $('surfaceGradient').style.background='#62b9df';setLegend('layer25D','Isoterma 0 °C · km',[],'Membrana · curvas cada 500 m · altura geopotencial');}if(layer3D==='vorticity'){ $('legend').style.background='linear-gradient(90deg,#35258f,#535bc8 25%,#9aacef 37.5%,#e5e7eb 50%,#efa9b6 62.5%,#d83a59 75%,#990d38)';setLegend('atmos','Vorticidad relativa · 10⁻⁵ s⁻¹',['−40','−20','0','20','40'],($('vortRepresentation').value==='iso'?'Isosuperficies ± umbral · ':'Volumen · ')+'Índigo: negativa · Carmesí: positiva');}if(layer25D==='cloud_cover'){$('surfaceGradient').style.background='linear-gradient(90deg,#182333,#fff)';setLegend('layer25D',$('model').value==='gfs'?'Nubosidad total estimada · %':'Nubosidad total · %',['0','25','50','75','100'],'Altura gráfica; GFS: estimación experimental');}if(layer3D==='temperature3d'){$('legend').style.background='linear-gradient(90deg,#47268f,#387ad4 35.714%,#a6e0f2 64.286%,#fade7d 78.571%,#b81a33)';setLegend('atmos','Temperatura atmosférica · °C',($('thermalRepresentation').value==='map'?
    [-90,-40,0,20,50].map((v,i)=>[
     String(Number((-20+(v+20)/(Number($('thermalColorGain')?.value||100)/100)).toFixed(1))),
     [0,35.714,64.286,78.571,100][i]
    ]):
    [['−90',0],['−40',35.714],['0',64.286],['20',78.571],['50',100]]),($('thermalRepresentation').value==='map'?
    (Number($('thermalColorGain')?.value||100)!==100?
     'Contraste común · extremos saturados':
     'Mapa isobárico · altura geopotencial'):
    'Volumen · altura geopotencial'));}if(layer3D==='temperature_advection'||layer3D==='omega'){const isOmega=layer3D==='omega';$('legend').style.background=isOmega?'linear-gradient(90deg,#00877c,#22cfb5 25%,#b2f4e3 37.5%,#e5e7eb 50%,#f8e4b0 62.5%,#eeb34b 75%,#c77a13)':'linear-gradient(90deg,#2126ab,#91d6fa,#a1aab3,#fdd378,#ba1930)';const v=isOmega?0.5:3;setLegend('atmos',isOmega?'Omega · Pa/s':'Advección horizontal de temperatura · °C/h',['−'+v,'−'+v/2,'0','+'+v/2,'+'+v],isOmega?'Turquesa: ascenso · Ámbar: descenso':($('advRepresentation').value==='iso'?'Isosuperficies ± umbral · ':'Volumen · ')+'Azul: fría · Naranja/rojo: cálida');}$('badge').textContent=extra3D[layer3D]?({'temperature3d':$('thermalRepresentation').value==='map'?'Mapa térmico isobárico':'Temperatura volumétrica','temperature_advection':'Advección térmica','omega':'Omega · movimiento en presión','vorticity':'Vorticidad relativa','freezing_level':'Altura de congelación'}[layer3D]):layer3D==='rh'?($('rhRepresentation').value==='iso'?'Isosuperficie de humedad relativa':'Humedad relativa volumétrica'):layer3D==='wind'?'Viento · alturas geopotenciales':'Capa layer2D';if(layer3D==='wind'&&$('windRepresentation').value==='tubes'){const c=$('tubeColor').value,m=+$('tubeColorMax').value,ticks=['−'+m,'−'+m/2,'0','+'+m/2,'+'+m];if(c==='omega'){$('legend').style.background='linear-gradient(90deg,#00877c,#22cfb5 25%,#b2f4e3 37.5%,#e5e7eb 50%,#f8e4b0 62.5%,#eeb34b 75%,#c77a13)';setLegend('atmos','Omega · Pa/s',ticks,'Tubos U,V,ω · colores saturados en extremos');}else if(c==='vort'){$('legend').style.background='linear-gradient(90deg,#35258f,#535bc8 25%,#9aacef 37.5%,#e5e7eb 50%,#efa9b6 62.5%,#d83a59 75%,#990d38)';setLegend('atmos','Vorticidad · 10⁻⁵ s⁻¹',ticks,'Gris: diagnóstico no disponible · extremos saturados');}else if(c==='div'){$('legend').style.background='linear-gradient(90deg,#2166ac,#67a9cf,#e5e7eb,#ef8a62,#b2182b)';setLegend('atmos','Divergencia horizontal · 10⁻⁵ s⁻¹',ticks,'Azul: convergencia · Rojo: divergencia · Gris: sin diagnóstico');}else setLegend('atmos','Rapidez del viento · m/s',['0',String(m/3),String(2*m/3),m+'+'],'Tubos U,V,ω');$('badge').textContent='Líneas de corriente instantáneas U,V,ω · filtro de recorrido';}syncIsobarGuide();}
for(const [attr,selected,set] of [['layer2d',()=>layer2D,v=>layer2D=v],['layer25d',()=>layer25D,v=>layer25D=v],['layer3d',()=>layer3D,v=>layer3D=v]])for(const b of document.querySelectorAll(`[data-${attr}]`))b.onclick=()=>{stop();const next=selected()===b.dataset[attr]?'none':b.dataset[attr];set(next);for(const x of document.querySelectorAll(`[data-${attr}]`))x.setAttribute('aria-pressed',String(x.dataset[attr]===next));ui();update();};$('rhMin').oninput=()=>{$('rhMinValue').value=$('rhMin').value;};ui();

$('tempContours').onchange=ui;
$('windRepresentation').onchange=()=>{stop();ui();update();};for(const id of ['tubeDensity','tubeThreshold'])$(id).oninput=()=>{$(id+'Value').value=$(id).value;};$('tubeColor').onchange=()=>{const e=$('tubeColorMax'),c=$('tubeColor').value,vals=({omega:[.1,2,.1,.5],vort:[2,40,2,10],div:[2,40,2,10],speed:[15,90,15,60]})[c];[e.min,e.max,e.step,e.value]=vals;$('tubeColorMaxValue').value=e.value;ui();};$('tubeColorMax').oninput=()=>{$('tubeColorMaxValue').value=$('tubeColorMax').value;ui();};$('tubeFilter').onchange=()=>{const f=$('tubeFilter').value,e=$('tubeThreshold'),cfg=({all:['Sin umbral',0,1,0],up:['Ascenso neto · hPa',200,5,30],down:['Descenso neto · hPa',200,5,30],rotation:['Rotación anticiclónica · 10⁻⁵ s⁻¹',20,.5,2],cyclone:['Rotación ciclónica · 10⁻⁵ s⁻¹',20,.5,2],jet:['Rapidez media · m/s',100,1,30],convergence:['Convergencia media · 10⁻⁵ s⁻¹',40,.5,2],divergence:['Divergencia media · 10⁻⁵ s⁻¹',40,.5,2]})[f];$('tubeThresholdLabel').textContent=cfg[0];e.max=cfg[1];e.step=cfg[2];e.value=cfg[3];e.disabled=f==='all';$('tubeThresholdValue').value=e.value;};$('model').onchange=()=>{stop();ui();update();};$('windMode').onchange=()=>{stop();update();};$('time').oninput=()=>{stop();clearTimeout(seekTimer);++generation;busy=true;loadingJob=null;loadingSince=performance.now();paintLoad();seekTimer=setTimeout(update,90);};document.querySelectorAll('.level').forEach(e=>e.onchange=()=>{stop();update();});
for(const id of ['length','speed','rhDensity','pwatMin','precipitationMin','vortMin','vortDensity','freezeOpacity','thermalDensity','thermalTop','advMin','advDensity','omegaMin','omegaDensity','cloudMin','cloudOpacity','cloudElevation']){$(id).oninput=()=>{$(id+'Value').value=$(id).value;};}
function syncDiscrete(){
 const sign=$('vortSignSlider'),label=({'-1':'Negativo','0':'Ambos','1':'Positivo'})[sign.value];
 $('vortSign').value=sign.value;$('vortSignValue').value=label;sign.setAttribute('aria-valuetext',label);$('vortMin').closest('.vortThreshold').dataset.sign=sign.value;
}
$('vortSignSlider').oninput=syncDiscrete;syncDiscrete();
function syncNewIso(){
 const thermalIso=$('thermalRepresentation').value==='iso';
 $('thermalIsoControl').hidden=!thermalIso;
 $('thermalVolumeControl').hidden=thermalIso;
 $('rhThresholdLabel').textContent=$('rhRepresentation').value==='iso'?'Humedad de isosuperficie':'Humedad mínima';
 $('advThresholdLabel').textContent=$('advRepresentation').value==='iso'?'Magnitud de isosuperficie':'Magnitud mínima';
 $('thermalIsoValue').value=$('thermalIso').value;
}
for(const id of ['rhRepresentation','thermalRepresentation','advRepresentation'])$(id).onchange=()=>{syncNewIso();ui();};
$('thermalIso').oninput=()=>{$('thermalIsoValue').value=$('thermalIso').value;};
syncNewIso();
$('vortRepresentation').onchange=()=>{$('vortThresholdLabel').textContent=$('vortRepresentation').value==='iso'?'Magnitud de isosuperficie':'Magnitud mínima';ui();};

function syncThermal(changed){const a=$('thermalMin'),b=$('thermalMax');if(+a.value>=+b.value){if(changed===a)a.value=+b.value-1;else b.value=+a.value+1;}const lo=+a.value,hi=+b.value;$('thermalRangeValue').value=`${lo} a ${hi} °C`;$('thermalSelected').style.left=(lo+90)/140*100+'%';$('thermalSelected').style.right=(50-hi)/140*100+'%';a.setAttribute('aria-valuetext',lo+' °C');b.setAttribute('aria-valuetext',hi+' °C');}
for(const id of ['thermalMin','thermalMax'])$(id).oninput=()=>syncThermal($(id));syncThermal();
for(const [prefix,labels] of [['adv',['Fría','Ambas','Cálida']],['omega',['Ascenso','Ambos','Descenso']]]){const e=$(prefix+'Sign');const sync=()=>{const label=labels[+e.value+1];$(prefix+'SignValue').value=label;e.setAttribute('aria-valuetext',label);$(prefix+'Min').closest('.signedThreshold').dataset.sign=e.value;};e.oninput=sync;sync();}
$('heightSlider').oninput=()=>{const h=[10,30,60,100,200,500][+$('heightSlider').value];$('height').value=String(h);$('heightValue').value=h+'×';$('heightSlider').setAttribute('aria-valuetext',h+' veces');$('height').dispatchEvent(new Event('change'));};

function syncFullscreen(){const active=!!document.fullscreenElement;const b=$('fullscreen');b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',active?'Salir de pantalla completa':'Pantalla completa');b.title=b.getAttribute('aria-label');b.querySelector('span').textContent=b.title;}
function syncIsobarGuide(){pressureGuide.update(true);}
$('showIsobars').onchange=syncIsobarGuide;
$('fullscreen').disabled=!document.fullscreenEnabled||!document.documentElement.requestFullscreen;
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(e){console.warn('Pantalla completa no disponible',e);}};
document.addEventListener('fullscreenchange',syncFullscreen);syncFullscreen();
function stepTime(delta){stop();const el=$('time');el.value=Math.max(0,Math.min(Number(el.max),Number(el.value)+delta));update();}
$('prevTime').onclick=()=>stepTime(-1);$('nextTime').onclick=()=>stepTime(1);
$('timeMode').onchange=()=>{clock=0;playLast=performance.now();};$('play').onclick=()=>{if(preloadTask)return;playing=!playing;playLast=performance.now();if(playing){if(!busy&&(!shown||key(snapshot(Number($('time').value)))!==key(shown)))update();else warm();}syncPlay();};document.addEventListener('visibilitychange',()=>{last=playLast=performance.now();acc=0;if(!document.hidden)warm();});
for(const id of ['baseOpacity'])$(id).oninput=()=>{$(id+'Value').value=$(id).value;};
$('tempSmooth').oninput=()=>{$('tempSmoothValue').value=$('tempSmooth').value;};
function resize(){const v=$('view');renderer.setSize(v.clientWidth,v.clientHeight,false);viewport.set(v.clientWidth,v.clientHeight);camera.aspect=v.clientWidth/v.clientHeight;camera.updateProjectionMatrix();}new ResizeObserver(resize).observe($('view'));resize();
renderer.setAnimationLoop(now=>{
 if(document.hidden||starting)return;
 const current=performance.now(),elapsed=Math.max(0,Math.min(.12,(current-last)/1000)),playElapsed=Math.max(0,current-playLast);last=playLast=current;
 if(playing&&!busy&&!document.hidden&&shown&&(shown.layer2D!=='none'||shown.layer25D!=='none'||shown.layer3D!=='none')){
  clock=Math.min(FRAME_MS,clock+playElapsed);
  if(clock>=FRAME_MS){const max=Number($('time').max),next=frameIndex>=max?0:frameIndex+1;
   if(prepared?.key!==key(snapshot(next)))warm();
   // Do not advance the timeline until the prepared next scene can be committed.
   if(prepared?.key===key(snapshot(next))&&(prepared.gpuReady||prepared.error)){$('time').value=next;update();}
  }
 }

 const blend=$('timeMode').value==='native'||frameIndex>=Number($('time').max)?0:Math.min(1,clock/FRAME_MS);
 if(now-lastReadout>=100){lastReadout=now;paintStamp(blend);if(busy)paintLoad();if(times.length&&times[frameIndex]!==undefined){const h=times[frameIndex]+(times[Math.min(frameIndex+1,times.length-1)]-times[frameIndex])*blend,minutes=Math.round(h*60);$('hour').textContent=`+${String(Math.floor(minutes/60)).padStart(3,'0')}:${String(minutes%60).padStart(2,'0')} h`;$('validTime').textContent=busy?'Cargando plazo':blend>0&&blend<1?'Interpolado':'Original';}if(!busy&&shown){$('bufferStatus').textContent=prepared?.gpuReady?'Siguiente listo':prepared&&!prepared.error?(prepared.ready?'Preparando GPU…':shown.layer3D==='wind'&&shown.windRepresentation==='tubes'?'Preparando tubos…':'Precargando…'):'';}}
 const draw2D=shown?.layer2D,draw3D=shown?.layer3D;
 // Preserve the 30 Hz simulation under normal load. At low FPS, two bounded
 // larger integrations recover elapsed visual time rather than slowing the wind.
 if(draw3D==='wind'&&shown?.windRepresentation!=='tubes'){acc=Math.min(acc+elapsed,.12);const steps=Math.min(2,Math.floor((acc+1e-9)/STEP));if(steps){const dt=steps===2&&acc>STEP*2.5?acc/steps:STEP;for(let i=0;i<steps;i++)wind.step(blend,dt);acc=Math.max(0,acc-steps*dt);}}else acc=0;
 if(draw3D==='wind'&&shown?.windRepresentation!=='tubes')wind.draw(blend);if(draw2D==='temperature')temperature.draw(blend);if(draw2D==='mslp')pressure.draw(blend);extra2D[draw2D]?.draw(blend);extra25D[shown?.layer25D]?.draw(blend);const maximum=$('maxVolumeQuality').checked;
const adaptive=draw3D==='omega'||
    (draw3D==='rh'&&$('rhRepresentation').value==='volume')||
    (draw3D==='temperature3d'&&!shown?.thermalMap&&$('thermalRepresentation').value==='volume')||
    (draw3D==='vorticity'&&$('vortRepresentation').value==='volume')||
    (draw3D==='temperature_advection'&&$('advRepresentation').value==='volume');
const nextKey=adaptive?draw3D:'';
if(nextKey!==volumeKey||maximum!==lastMaximum){
    lastMaximum=maximum;
    volumeKey=nextKey;
    volumeQuality=3;
    slowSamples=fastSamples=0;
}
const volumeSteps=adaptive&&!maximum?volumeQualities[volumeQuality]:128;
const lightStride=maximum?1:lightStrides[volumeQuality];
const requestedScale=adaptive&&!maximum?volumeScales[volumeQuality]:1;
module3D(shown)?.draw(blend,volumeSteps,lightStride);
 controls.update();pressureGuide.update();if(now-lastLabels>=180){lastLabels=now;layoutContourLabels(THREE,camera,viewport);}if(draw3D==='wind'&&shown?.windRepresentation!=='tubes')wind.updateView(now);borders.update(!!draw2D&&draw2D!=='none');const actualScale=volumeRenderer.render(requestedScale);geography.update(now);advanceWarm();
 if(now-lastDiag>=2000){lastDiag=now;try{const r=renderer.info.render,m=renderer.info.memory;const lines=[`WebGL2 · ${r.calls+volumeRenderer.extraCalls()} llamadas · ${m.textures} texturas`];lines.push(get.diagnostics());if(adaptive){lines.push('Volumen · '+(maximum?'Máxima':'Automática')+' · '+volumeSteps+'/128 muestras/rayo · resolución '+Math.round(actualScale*100)+'%');if(['rh','temperature3d','omega'].includes(draw3D))lines.push('Iluminación · cada '+lightStride+' muestras como máximo');}const details=draw3D==='wind'&&shown?.windRepresentation==='tubes'?windTubes.diagnostics():[];if(details.length)lines.push(...details);else lines.push(draw3D==='rh'?'Volumen de humedad activo':extra3D[draw3D]?'Campo atmosférico activo':'Sin partículas activas');$('live').textContent=lines.join('\n');}catch(e){$('live').textContent='Lectura GPU no disponible';}}
 frames++;if(now-fpsTime>=1000){$('fps').textContent=`${Math.round(frames*1000/(now-fpsTime))} FPS`;const measuredFPS=frames*1000/(now-fpsTime);
    if(volumeKey&&!maximum&&!busy&&!preloadTask){
        slowSamples=measuredFPS<28?slowSamples+1:0;
        fastSamples=measuredFPS>48?fastSamples+1:0;
        if(slowSamples>=2&&volumeQuality>0){
            volumeQuality--;
            slowSamples=0;
        }
        if(fastSamples>=3&&volumeQuality<3){
            volumeQuality++;
            fastSamples=0;
        }
    }else slowSamples=fastSamples=0;
    fpsTime=now;frames=0;}
});
startupProgress(82,'Cargando campos meteorológicos iniciales');
await yieldUI();
await update();

if(!shown)throw Error('No se pudieron preparar los campos iniciales');

startupProgress(92,'Preparando recursos gráficos');
await yieldUI();
await renderer.compileAsync(scene,camera);

startupProgress(100,'Escena preparada');
await yieldUI();

starting=false;
last=playLast=performance.now();
$('startupLoading').remove();

setTimeout(warm,1500);

function syncVolumeBounds(prefix,changed){const a=$(prefix+"Bottom"),b=$(prefix+"Top");if(+a.value>=+b.value){if(changed===a)a.value=+b.value-0.5;else b.value=+a.value+0.5;}$(prefix+"BottomValue").value=a.value;$(prefix+"TopValue").value=b.value;}
for(const prefix of ["rh","thermal"]){for(const suffix of ["Bottom","Top"]){const el=$(prefix+suffix);el.oninput=()=>syncVolumeBounds(prefix,el);}syncVolumeBounds(prefix);}
function syncRHBounds(changed){const a=$("rhMin"),b=$("rhMax");if(+a.value>+b.value){if(changed===a)a.value=b.value;else b.value=a.value;}$("rhMinValue").value=a.value;$("rhMaxValue").value=b.value;}for(const id of ["rhMin","rhMax"])$(id).oninput=()=>syncRHBounds($(id));syncRHBounds();

// Controles unificados de capas, isosuperficies y altura.
(()=>{
 const style=document.createElement('style');
 style.textContent=`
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

 const configs=[
  {
   prefix:'rh',group:'.rhOnly',
   min:0,max:100,width:10,unit:'%',
   initial:80,iso:80,title:'Humedad relativa'
  },
  {
   prefix:'thermal',group:'[data-controls="temperature3d"]',
   min:-90,max:50,width:10,unit:'°C',
   initial:-10,iso:0,title:'Temperatura'
  }
 ];

 for(const cfg of configs){
  const p=cfg.prefix;
  const group=document.querySelector(cfg.group);
  const mode=$(p+'Representation');
  const compact=group.querySelector('.compactControls');

  // Recuperar el selector de representación.
  mode.closest('label').hidden=false;
  mode.options[0].textContent='Capa';
  mode.options[1].textContent='Isosuperficie';
  if(p==='thermal'){mode.options[1].textContent='Mapa isobárico';mode.options[1].value='map';}
  mode.add(new Option('Completo','full'));
  mode.value='volume';

  // Ocultar los controles antiguos sin romper sus referencias.
  if(p==='rh'){
   $('rhMin').closest('label').classList.add('legacyVolumeControl');
   $('rhMax').closest('label').classList.add('legacyVolumeControl');
  }else{
   $('thermalVolumeControl').classList.add('legacyVolumeControl');
   $('thermalIsoControl').classList.add('legacyVolumeControl');
  }

  // Una barra meteorológica para ambas modalidades.
  const block=document.createElement('div');
  block.className='threshold3d thermalThreshold volumeBand '+(p==='rh'?'rhBand':'');
  block.innerHTML=`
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

  group.insertBefore(block,compact);

  const slider=block.querySelector('input');
  const band=block.querySelector('.dualSelected');
  const out=block.querySelector('output');

  let layerValue=cfg.initial;
  let isoValue=cfg.iso;
  const span=cfg.max-cfg.min;

  function applyScalar(){
   if(mode.value==="full"){$(p+"Min").value=cfg.min;$(p+"Max").value=cfg.max;return;}
   const iso=mode.value==='iso';

   if(iso){
    const v=Number(slider.value);
    isoValue=v;
    band.hidden=true;
    out.value=`${v} ${cfg.unit}`;

    if(p==='rh'){
     $('rhMax').value=100;
     $('rhMin').value=v;
    }else{
     $('thermalIso').value=v;
    }
   }else{
    const lo=Number(slider.value)-cfg.width/2;
    const hi=lo+cfg.width;

    layerValue=lo;
    band.hidden=false;
    band.style.left=(lo-cfg.min)/span*100+'%';
    band.style.right=(cfg.max-hi)/span*100+'%';

    out.value=`${lo} a ${hi} ${cfg.unit}`;

    $(p+'Min').value=lo;
    $(p+'Max').value=hi;
   }

   slider.setAttribute('aria-valuetext',out.value);
  }

  function configureScalar(){
   block.hidden=mode.value==="full";
   block.hidden=mode.value==="full";
   const iso=mode.value==='iso';
   const half=cfg.width/2;

   slider.min=iso?cfg.min:cfg.min+half;
   slider.max=iso?cfg.max:cfg.max-half;
   slider.step=iso?1:cfg.width;
   slider.value=iso?isoValue:layerValue+half;

   const inset=iso?0:half/span*100;
   slider.style.left=inset+'%';
   slider.style.width=(100-2*inset)+'%';

   applyScalar();
  }

  slider.oninput=applyScalar;
  mode.addEventListener('change',configureScalar);
  configureScalar();

  // Una única barra de altura con dos indicadores.
  const bottom=$(p+'Bottom');
  const top=$(p+'Top');

  bottom.closest('label').hidden=true;
  top.closest('label').hidden=true;

  const heightBlock=document.createElement('div');
  heightBlock.className='threshold3d thermalThreshold heightBand';
  heightBlock.innerHTML=`
   <span>Intervalo vertical</span>
   <span class="thresholdValue"><output>0 a 22 km</output></span>
   <div class="dualRange">
    <div class="dualTrack"></div>
    <div class="dualSelected"></div>
   </div>
   <small class="dualEnds">
    <span>0 km</span><span>22 km</span>
   </small>`;

  group.insertBefore(heightBlock,compact);
  if(p==="thermal")createThermalMapControls(group,compact,mode,block,heightBlock,()=>{stop();ui();update();});
  if(p==='thermal')group.addEventListener('thermalcolor',ui);

  const heightTrack=heightBlock.querySelector('.dualRange');
  const heightSelected=heightBlock.querySelector('.dualSelected');
  const heightOut=heightBlock.querySelector('output');

  bottom.min=top.min=0;
  bottom.max=top.max=22;
  bottom.step=top.step=0.5;

  bottom.value=0;
  top.value=22;

  bottom.setAttribute('aria-label','Altura mínima');
  top.setAttribute('aria-label','Altura máxima');

  heightTrack.append(bottom,top);

  function updateHeight(changed){
   syncVolumeBounds(p,changed);

   const lo=Number(bottom.value);
   const hi=Number(top.value);

   heightSelected.style.left=lo/22*100+'%';
   heightSelected.style.right=(22-hi)/22*100+'%';
   heightOut.value=`${lo} a ${hi} km`;

   bottom.setAttribute('aria-valuetext',lo+' km');
   top.setAttribute('aria-valuetext',hi+' km');
  }

  bottom.oninput=()=>updateHeight(bottom);
  top.oninput=()=>updateHeight(top);
  updateHeight();
 }

 syncNewIso();
 ui();
})();
}
start().catch(e=>{document.getElementById("startupLoading")?.remove();document.getElementById("mapLoading").hidden=true;document.getElementById("error").textContent=e.message;document.getElementById("status").textContent="No se pudo iniciar NIMBO";console.error(e);});
