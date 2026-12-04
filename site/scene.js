import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
export function createScene($,W,H,X,Z){
const scene=new THREE.Scene();scene.background=new THREE.Color(0x09131f);
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));$('view').append(renderer.domElement);
if(!renderer.extensions.has('EXT_color_buffer_float')){$('error').textContent='La GPU o el navegador no admite render targets flotantes WebGL2. Este piloto GPU necesita EXT_color_buffer_float.';throw Error('EXT_color_buffer_float unavailable');}
const camera=new THREE.PerspectiveCamera(42,1,.1,1000);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.47;controls.minDistance=10;controls.maxDistance=390;
function resetCamera(){camera.position.set(0,125,145);controls.target.set(0,0,0);controls.update();}$('resetCamera').onclick=resetCamera;resetCamera();
const floor=new THREE.Mesh(new THREE.PlaneGeometry(W,H),new THREE.MeshBasicMaterial({color:0x122b3d,side:THREE.DoubleSide}));floor.rotation.x=-Math.PI/2;scene.add(floor);
function lines(arr,color,opacity){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));const o=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color,transparent:true,opacity}));scene.add(o);}
const grid=[];for(let lon=-140;lon<=-10;lon+=10)grid.push(X(lon),.015,Z(-70),X(lon),.015,Z(30));for(let lat=-70;lat<=30;lat+=10)grid.push(X(-144),.015,Z(lat),X(-6),.015,Z(lat));lines(grid,0x33566b,.45);
async function coastline(){try{const r=await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json');if(!r.ok)throw Error('map');const top=await r.json(),s=top.transform.scale,tr=top.transform.translate,arr=[];for(const arc of top.arcs){let x=0,y=0,prev=null;for(const d of arc){x+=d[0];y+=d[1];const p=[x*s[0]+tr[0],y*s[1]+tr[1]];if(prev&&[prev,p].every(q=>q[0]>=-144&&q[0]<=-6&&q[1]>=-70&&q[1]<=30))arr.push(X(prev[0]),.035,Z(prev[1]),X(p[0]),.035,Z(p[1]));prev=p;}}lines(arr,0xa4c3c7,.8);}catch(e){console.warn('Geographic outlines unavailable',e);}}coastline();

return {scene,renderer,camera,controls,floor};
}
