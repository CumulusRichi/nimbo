import {scalarLoader} from './data.js?v=114';
import {contours,lineLayer,contourLabels} from './contours.js?v=114';
export const TEMP_LEVELS=['1000','925','850','700','600','500','400','250','100'];
const nx=277,ny=201,n=nx*ny;
const palette=['#35348b','#426cb0','#659bc8','#91c4de','#e5f5ee','#ffffbe','#fcba74','#eb5a3a','#a00125'];
export function createTemperature3D(T,get,scene){
 const loaders=Object.fromEntries(TEMP_LEVELS.map(p=>[p,scalarLoader(get,'temperature_isobaric/'+p,[2,ny,nx])]));const layers=new Map();let packs=[],key='',last=-Infinity;
 const selected=()=>[...document.querySelectorAll('.tempLevel:checked')].map(x=>x.value);
 const color=v=>{const x=Math.max(0,Math.min(palette.length-1,(v+80)/120*(palette.length-1))),i=Math.min(palette.length-2,Math.floor(x));const c=new T.Color(palette[i]).lerp(new T.Color(palette[i+1]),x-i);return [c.r,c.g,c.b];};
 async function load(model,t){const levels=selected();const p=await Promise.all(levels.map(l=>loaders[l](model,t)));if(p.some((x,i)=>x.m.level!==Number(levels[i])||x.m.forecast_date!==p[0].m.forecast_date||x.m.times.join()!==p[0].m.times.join()))throw Error('Niveles térmicos incompatibles');return {m:p[0]?.m,p:p.map((x,i)=>({...x,level:levels[i]}))};}
 function show(pack){packs=pack?.p||[];key='';if(!packs.length){for(const l of layers.values()){l.lines.clear();l.labels.hide();}return;}const wanted=new Set(packs.map(p=>p.level));for(const [p,l] of layers)if(!wanted.has(p)){l.lines.clear();l.labels.hide();} }
 function draw(blend){if(!packs.length)return;const scale=Number(document.getElementById('height').value),interval=Number(document.getElementById('isoInterval').value),width=Number(document.getElementById('isoWidth').value);for(const l of layers.values())l.lines.width(width);const b=Math.round(blend*5)/5,k=[scale,interval,b].join(':');if(k===key)return;const now=performance.now();if(key&&now-last<250)return;key=k;last=now;
  for(const p of packs){let l=layers.get(p.level);if(!l){l={lines:lineLayer(T,scene),labels:contourLabels(T,scene,v=>`${v}°`)};layers.set(p.level,l);}const v=new Float32Array(n),h=new Float32Array(n);for(let i=0;i<n;i++){const a=p.a[i],z=p.a[n+i],c=p.b[i],w=p.b[n+i];if((b<1&&(a===-32768||z===-32768))||(b>0&&(c===-32768||w===-32768))){v[i]=h[i]=NaN;continue;}v[i]=.1*(a*(1-b)+c*b);h[i]=z*(1-b)+w*b;}const r=contours(nx,ny,v,h,interval,scale,color);l.lines.set(r,width);l.labels.show(r.labels,Math.max(5,Math.floor(42/packs.length)));}
 }
 return {load,show,draw};
}
