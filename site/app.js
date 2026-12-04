import * as THREE from 'three';
import {createScene} from './scene.js?v=5';
import {initTerrain} from './terrain.js?v=5';
import {landMask} from './landmask.js?v=100';
import {get} from './data.js?v=112';
import {createOcean} from './ocean.js?v=112';
import {createTemperature} from './temperature.js?v=112';
import {createMSLP} from './mslp.js?v=112';
import {createRH} from './rh.js?v=112';
import {createWind,LEVELS} from './wind.js?v=112';
async function start(){
const $=id=>document.getElementById(id);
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
for(const level of LEVELS){const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.className='level';box.value=level;box.checked=level==='10m';label.append(box,level==='10m'?'10 m':level);$('levels').append(label);}
const {scene,renderer,camera,controls,floor}=createScene($,W,H,X,Z);
const viewport=new THREE.Vector2();
initTerrain($,scene,floor,W,H,get);
const mask=await landMask(THREE);
const temperature=createTemperature(THREE,get,scene,floor,mask),pressure=createMSLP(THREE,get,scene,floor,mask),humidity=createRH(THREE,get,scene),wind=createWind({get,scene,renderer,camera,viewport,$});
const ocean=createOcean(THREE,scene,floor,mask);
let base='none',air='wind';
function setLegend(kind,title,ticks,note=''){const base=kind==='base';$(base?'baseTitle':'atmosTitle').textContent=title;const el=$(base?'baseText':'legendText');el.replaceChildren(...ticks.map((t,i)=>{const s=document.createElement('span');s.textContent=t;s.style.left=`${100*i/(ticks.length-1)}%`;return s;}));$(base?'baseNote':'atmosNote').textContent=note;}
let generation=0,busy=false,playing=false,frameIndex=0,clock=0,times=[],last=performance.now(),acc=0,frames=0,fpsTime=last;const FRAME_MS=1600;let lastDiag=0;
function stop(){playing=false;$('play').textContent='Reproducir pronóstico';}
async function update(){const started=performance.now();const token=++generation;busy=true;$('error').textContent='';$('status').textContent='Cargando campos…';const t=Number($('time').value),model=$('model').value,levels=air==='wind'?[...document.querySelectorAll('.level:checked')].map(x=>x.value):[];try{const mode=$('windMode').value;const [bp,rh,wp]=await Promise.all([base==='temperature'?temperature.load(model,t):base==='mslp'?pressure.load(model,t):null,air==='rh'?humidity.load(model,t):null,wind.prepare(model,t,levels,mode)]);const {vol,packs}=wp;if(token!==generation)return;const metas=[bp?.m,rh?.m,vol?.m,...packs.map(p=>p.m)].filter(Boolean);if(metas.some(m=>m.forecast_date!==metas[0].forecast_date||m.times.join()!==metas[0].times.join()))throw Error('Capas de corridas distintas');temperature.hide();pressure.show(base==='mslp'?bp:null);humidity.show(rh);if(base==='temperature')temperature.show(bp);wind.show(wp,t!==frameIndex&&t!==frameIndex+1);frameIndex=t;times=metas[0]?.times??times;if(times.length)$('time').max=times.length-1;clock=0;$('status').textContent=`${model.toUpperCase()} · ${Math.round(performance.now()-started)} ms`; if(playing)prefetch(model,t+2,levels,mode);}catch(e){if(token===generation){temperature.hide();pressure.show(null);humidity.show(null);wind.clear();$('error').textContent=e.message;$('status').textContent='Campos no disponibles';stop();}}finally{if(token===generation)busy=false;}}
function prefetch(model,t,levels,mode){if(t>=times.length)return;const jobs=[];if(base==='mslp')jobs.push(pressure.load(model,t));if(air==='rh')jobs.push(humidity.load(model,t));if(air==='wind')jobs.push(wind.prefetch(model,t,levels,mode));Promise.allSettled(jobs);}
function ui(){for(const x of document.querySelectorAll('.baseOnly'))x.hidden=base==='none';for(const x of document.querySelectorAll('.pressureOnly'))x.hidden=base!=='mslp';for(const x of document.querySelectorAll('.windOnly'))x.hidden=air!=='wind';for(const x of document.querySelectorAll('.tempOnly'))x.hidden=base!=='temperature';for(const x of document.querySelectorAll('.rhOnly'))x.hidden=air!=='rh';$('graphicHint').hidden=base!=='none'||air!=='none';$('baseLegend').hidden=base==='none';$('atmosLegend').hidden=air==='none';$('resolution').textContent='2D · 0.25° | 3D · 0.5°';$('baseGradient').style.background=base==='temperature'?'linear-gradient(90deg,#323895,#426cb0,#659bc8,#91c4de,#bde2ee,#e5f5ee,#ffffbe,#fee597,#fcba74,#f98e52,#eb5a3a,#cf2827,#a00125)':'linear-gradient(90deg,#3059a6,#f2dea1,#a6303d)';setLegend('base',base==='temperature'?'Temperatura a 2 m · °C':'Presión MSL · hPa',base==='temperature'?['−20','−10','0','10','20','30','40']:['980','990','1000','1010','1020','1030','1040'],base==='mslp'?'Isobaras cada 4 hPa':'');$('legend').style.background=air==='rh'?'linear-gradient(90deg,#b86b26,#e8d44d 50%,#19bfa6 80%,#6133e0)':'linear-gradient(90deg,#67e8fa,#66e6a8,#f8e16a,#fb7655)';setLegend('atmos',air==='rh'?'Humedad relativa · %':'Rapidez del viento · m/s',air==='rh'?['0','20','40','60','80','100']:['0','20','40','60+']);$('badge').textContent=air==='rh'?'Humedad relativa volumétrica':air==='wind'?'Viento · alturas geopotenciales':'Capa base';}
for(const [attr,set] of [['base',v=>base=v],['atmos',v=>air=v]])for(const b of document.querySelectorAll(`[data-${attr}]`))b.onclick=()=>{stop();set(b.dataset[attr]);for(const x of document.querySelectorAll(`[data-${attr}]`))x.setAttribute('aria-pressed',String(x===b));ui();update();};$('rhMin').oninput=()=>{$('rhMinValue').value=$('rhMin').value;};ui();
$('model').onchange=()=>{stop();update();};$('windMode').onchange=()=>{stop();update();};$('time').oninput=()=>{stop();update();};document.querySelectorAll('.level').forEach(e=>e.onchange=update);
for(const id of ['length','speed','rhDensity']){$(id).oninput=()=>{$(id+'Value').value=$(id).value;};}
$('timeMode').onchange=()=>{clock=0;};$('play').onclick=()=>{playing=!playing;if(playing)prefetch($('model').value,frameIndex+2,[...document.querySelectorAll('.level:checked')].map(x=>x.value),$('windMode').value);$('play').textContent=playing?'Pausar pronóstico':'Reproducir pronóstico';};
for(const id of ['baseOpacity'])$(id).oninput=()=>{$(id+'Value').value=$(id).value;};
$('tempSmooth').oninput=()=>{$('tempSmoothValue').value=$('tempSmooth').value;};
function resize(){const v=$('view');renderer.setSize(v.clientWidth,v.clientHeight,false);viewport.set(v.clientWidth,v.clientHeight);camera.aspect=v.clientWidth/v.clientHeight;camera.updateProjectionMatrix();}new ResizeObserver(resize).observe($('view'));resize();
renderer.setAnimationLoop(now=>{const elapsed=Math.max(0,Math.min(.12,(now-last)/1000));last=now;if(playing&&!busy&&(base!=='none'||air!=='none')){clock+=elapsed*1000;if(clock>=FRAME_MS){const max=Number($('time').max);$('time').value=frameIndex>=max?0:frameIndex+1;update();}}const blend=$('timeMode').value==='native'||frameIndex>=Number($('time').max)?0:Math.min(1,clock/FRAME_MS);if(times.length&&times[frameIndex]!==undefined){const h=times[frameIndex]+(times[Math.min(frameIndex+1,times.length-1)]-times[frameIndex])*blend;const minutes=Math.round(h*60);$('hour').textContent=`+${String(Math.floor(minutes/60)).padStart(3,'0')}:${String(minutes%60).padStart(2,'0')} h`; $('validTime').textContent=blend>0&&blend<1?'Interpolado':'Original';}acc=Math.min(acc+elapsed,STEP*2);while(acc>=STEP){wind.step(blend);acc-=STEP;}wind.draw(blend);if(base==='temperature')temperature.draw(blend);pressure.draw(blend);humidity.draw(blend);ocean.draw(now,base==='none'&&$('oceanMotion').checked);controls.update();wind.updateView(now);renderer.render(scene,camera);if(now-lastDiag>=2000){lastDiag=now;try{const r=renderer.info.render,m=renderer.info.memory;const lines=[`WebGL2 · ${r.calls} llamadas · ${m.textures} texturas`];const details=wind.diagnostics();if(details.length)lines.push(...details);else lines.push(air==='rh'?'Volumen de humedad activo':'Sin partículas activas');$('live').textContent=lines.join('\n');}catch(e){$('live').textContent='Lectura GPU no disponible';}}frames++;if(now-fpsTime>=1000){$('fps').textContent=`${Math.round(frames*1000/(now-fpsTime))} FPS`;fpsTime=now;frames=0;}});update();

}
start().catch(e=>{document.getElementById("error").textContent=e.message;console.error(e);});
