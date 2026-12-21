import {scalarLoader} from './data.js?v=120';
import {createAtmosphericVolume} from './atmospheric_volume.js?v=170';
import {createTemperaturePressure} from './temperature_pressure.js?v=152';

export function createTemperature3D(T,get,scene){

 const volume=createAtmosphericVolume(
  T,scene,
  scalarLoader(get,'temperature_volume',[45,201,277]),
  {prefix:'thermal',scale:.1,thermal:true,colorMax:50}
 );

 const maps=new Map();
 const visible=new Set();

 let active=null;

 function getMap(level){
  if(!maps.has(level)){
   maps.set(level,createTemperaturePressure(T,get,scene));
  }
  return maps.get(level);
 }

 async function load(model,t,c){

  if(c?.thermalMap){

   const levels=c.thermalLevels||[];

   const packs=await Promise.all(
    levels.map(async level=>({
     level,
     pack:await getMap(level).load(model,t,level)
    }))
   );

   const m=packs[0]?.pack.m||
    await get(`site/assets/${model}/temperature_volume/meta.json?v=90`,true);

   return {m,map:true,packs};
  }

  const p=await volume.load(model,t);
  return {...p,map:false};
 }

 function clearMaps(){
  for(const level of visible)getMap(level).show(null);
  visible.clear();
 }

 function show(p){

  if(!p){
   volume.show(null);
   clearMaps();
   active=null;
   return;
  }

  if(p.map){

   if(active==='volume')volume.show(null);

   const wanted=new Set(p.packs.map(x=>x.level));

   for(const level of visible){
    if(!wanted.has(level))getMap(level).show(null);
   }

   visible.clear();

   for(const {level,pack} of p.packs){
    getMap(level).show(pack);
    visible.add(level);
   }

   active='map';

  }else{

   clearMaps();
   active='volume';
   volume.show(p);
  }
 }

 function draw(blend,volumeSteps=128,lightStride=1){
  if(active==='volume')volume.draw(blend,volumeSteps,lightStride);

  if(active==='map'){
   for(const level of visible)getMap(level).draw(blend);
  }
 }

 function warm(p,renderer){
  if(!p.map)volume.warm(p,renderer);
 }

 return {
  load,show,draw,warm,
  clearWarm:()=>volume.clearWarm()
 };
}
