import * as THREE from 'three';
import {createScene} from './scene.js?v=5';
import {createTemperature} from './temperature_layer.js?v=100';
import {initTerrain} from './terrain.js?v=5';
const $ = id => document.getElementById(id);
const LEVELS = ['10m','1000','925','850','700','600','500','400','250','100'];
const PRESSURES=[1000,925,850,700,600,500,400,300,250,200,150,100,50];
const W=138,H=100,midLon=-75,midLat=-20, HISTORY=48, COLS=128, STEP=1/30, BUDGET=12000;
const X=lon=>lon-midLon, Z=lat=>midLat-lat;
for(const level of LEVELS){const label=document.createElement('label'), box=document.createElement('input');box.type='checkbox';box.className='level';box.value=level;box.checked=level==='10m';label.append(box,level==='10m'?'10 m':level+' hPa');$('levels').append(label);}
const {scene,renderer,camera,controls,floor}=createScene($,W,H,X,Z);
const cache=new Map();
async function get(url,json=false){if(cache.has(url)){const p=cache.get(url);cache.delete(url);cache.set(url,p);return p;}const p=(async()=>{const r=await fetch(url);if(!r.ok)throw Error(`${r.status}: ${url}`);if(json)return r.json();let b=await r.arrayBuffer();const h=new Uint8Array(b,0,Math.min(2,b.byteLength));if(h[0]===31&&h[1]===139)b=await new Response(new Response(b).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();return b;})();cache.set(url,p);while(cache.size>40)cache.delete(cache.keys().next().value);try{return await p;}catch(e){cache.delete(url);throw e;}}
 initTerrain($,scene,floor,W,H,get);
import {landMask} from "./landmask.js?v=100";
const mask=await landMask(THREE);
const temperature=createTemperature(THREE,get,scene,floor,mask);
import {createAtmosphere} from "./atmosphere.js?v=111";
const atmosphere=createAtmosphere(THREE,get,scene,floor,mask);
let base="none",air="wind";
function texture(data,w,h){const t=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.FloatType);t.minFilter=t.magFilter=THREE.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;}
function unpack(b,m){const [ny,nx]=m.shape,n=ny*nx,nc=m.components.length;if(b.byteLength!==n*nc*2)throw Error('Unexpected binary size');const a=new DataView(b),out=new Float32Array(n*4);for(let i=0;i<n;i++){let valid=true;for(let c=0;c<nc;c++){const q=a.getInt16((c*n+i)*2,true);if(q===m.missing_value)valid=false;out[4*i+c]=q*m.scales[c];}out[4*i+3]=valid?1:0;}return texture(out,nx,ny);}
function addSeed(pts,x,y){const lon=-144+(x+.5)*.5,lat=-70+(y+.5)*.5;if(lon>=viewBounds.x&&lon<=viewBounds.z&&lat>=viewBounds.y&&lat<=viewBounds.w)pts.push(lon,lat);}
function seedTexture(a,b){const aa=a.image.data,bb=b.image.data,w=a.image.width,h=a.image.height,pts=[];function valid(x,y){return aa[4*(y*w+x)+3]>.5&&bb[4*(y*w+x)+3]>.5;}for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){if(valid(x,y)&&valid(x+1,y)&&valid(x,y+1)&&valid(x+1,y+1))addSeed(pts,x,y);}const count=pts.length/2,width=128,arr=new Float32Array(width*Math.max(1,Math.ceil(count/width))*4);for(let i=0;i<count;i++){arr[4*i]=pts[2*i];arr[4*i+1]=pts[2*i+1];}return {tex:texture(arr,width,Math.max(1,Math.ceil(count/width))),count,width};}
const decoded=new Map();
async function windMeta(model){const m=await get(`site/assets/${model}/wind/meta.json?v=70`,true);if(m.format_version!==4||m.encoding!=='delta-row-u16-gzip'||m.levels.join(',')!==PRESSURES.join(',')||m.shape.join(',')!=='201,277'||m.grid.dx!==.5||m.grid.dy!==.5||m.grid.west!==-144||m.grid.south!==-70||m.dtype!=='int16'||m.byte_order!=='little'||m.components.join(',')!=='ugrdprs,vgrdprs,hgtprs,vvelprs'||m.units.join(',')!=='m/s,m/s,gpm,Pa/s'||m.scales.join(',')!=='0.1,0.1,1,0.001'||m.missing_value!==-32768)throw Error('Metadatos de viento incompatibles');return m;}
function undoDelta(buf,nc){const nx=277,ny=201;if(buf.byteLength!==nx*ny*nc*2)throw Error('Longitud delta incorrecta');const src=new DataView(buf),out=new ArrayBuffer(buf.byteLength),dst=new DataView(out);for(let row=0;row<ny*nc;row++){let q=0;for(let x=0;x<nx;x++){const i=2*(row*nx+x);q=(q+src.getUint16(i,true))&65535;dst.setUint16(i,q,true);}}return out;}
async function frame(model,level,m,t){const surface=level==='10m',url=`site/assets/${model}/wind/${surface?'surface/':'pressure/'+level+'_'}${m.frames[t]}?v=70`;if(decoded.has(url)){const p=decoded.get(url);decoded.delete(url);decoded.set(url,p);return p;}const p=get(url).then(b=>undoDelta(b,surface?2:4));decoded.set(url,p);while(decoded.size>64)decoded.delete(decoded.keys().next().value);try{return await p;}catch(e){decoded.delete(url);throw e;}}
async function load(model,level,t){const m=await windMeta(model);if(t<0||t>=m.frames.length)throw Error('Plazo inválido');const nc=level==='10m'?2:3;const [a,b]=await Promise.all([frame(model,level,m,t),frame(model,level,m,Math.min(t+1,m.frames.length-1))]);const cut=x=>x.slice(0,nc*201*277*2);return {m:{...m,components:m.components.slice(0,nc),scales:m.scales.slice(0,nc)},a:cut(a),b:cut(b)};}
// 4 by 4 tiled atlas, 277 x 201 per level; RGBA = u,v,height,omega.
// A sentinel in omega marks a cell invalid; horizontal mode keeps its existing data format.
const volumes=new Map();
function atlasIndex(l,i){return 4*((Math.floor(l/4)*201+Math.floor(i/277))*1108+(l%4)*277+i%277);}
if(renderer.capabilities.maxTextureSize<1108)throw Error("GPU: textura máxima inferior a 1108");
function unpackVolume(buf,m){const n=277*201, nl=PRESSURES.length;if(buf.byteLength!==nl*4*n*2)throw Error('Longitud de volumen incorrecta');const d=new DataView(buf),out=new Float32Array(1108*804*4);for(let l=0;l<nl;l++)for(let i=0;i<n;i++){let valid=true;for(let c=0;c<4;c++){const q=d.getInt16(((l*4+c)*n+i)*2,true);if(q===m.missing_value)valid=false;out[atlasIndex(l,i)+c]=q*m.scales[c];}if(!valid)out[atlasIndex(l,i)+3]=-1e20;}return texture(out,1108,804);}
async function loadVolume(model,t){const m=await windMeta(model);if(t<0||t>=m.frames.length)throw Error('Plazo inválido');async function assemble(k){const parts=await Promise.all(PRESSURES.map(l=>frame(model,String(l),m,k)));const out=new Uint8Array(13*4*201*277*2);let offset=0;for(const part of parts){out.set(new Uint8Array(part),offset);offset+=part.byteLength;}return out.buffer;}const next=Math.min(t+1,m.frames.length-1);const [a,b]=await Promise.all([assemble(t),assemble(next)]);return {m,a,b,key:model+':'+m.forecast_date+':'+t};}
function acquireVolume(pack){let v=volumes.get(pack.key);if(!v){const a=unpackVolume(pack.a,pack.m),b=pack.a===pack.b?a:unpackVolume(pack.b,pack.m);v={a,b,refs:0,key:pack.key};volumes.set(pack.key,v);}v.refs++;return v;}
function releaseVolume(v){if(v&&--v.refs===0){v.a.dispose();if(v.b!==v.a)v.b.dispose();volumes.delete(v.key);}}
function volumeSeeds(v,level){const l=PRESSURES.indexOf(Number(level)),aa=v.a.image.data,bb=v.b.image.data,pts=[];const ok=(x,y)=>{const i=atlasIndex(l,y*277+x)+3;return aa[i]>-1e19&&bb[i]>-1e19;};for(let y=0;y<200;y++)for(let x=0;x<276;x++)if(ok(x,y)&&ok(x+1,y)&&ok(x,y+1)&&ok(x+1,y+1))addSeed(pts,x,y);const count=pts.length/2,width=128,height=Math.max(1,Math.ceil(count/width)),arr=new Float32Array(width*height*4);for(let i=0;i<count;i++){arr[4*i]=pts[2*i];arr[4*i+1]=pts[2*i+1];}return {tex:texture(arr,width,height),count,width};}
const volumeGLSL=`
uniform highp sampler2D volumeA,volumeB;
uniform float useVolume,seedPressure;
const float BAD=-1e20;
float pressureAt(int i){${PRESSURES.map((p,i)=>`if(i==${i})return ${p}.;`).join('')}return 50.;}
vec4 volumePlane(sampler2D tex,vec2 ll,int k){
 vec2 q=(ll-vec2(-144.,-70.))*2.;if(any(lessThan(q,vec2(0.)))||any(greaterThanEqual(q,vec2(276.,200.))))return vec4(0.,0.,0.,BAD);
 vec2 f=fract(q),p=floor(q)+vec2(mod(float(k),4.)*277.,floor(float(k)/4.)*201.);vec2 size=vec2(1108.,804.),uv=(p+.5)/size,d=1./size;
 vec4 a=texture2D(tex,uv),b=texture2D(tex,uv+vec2(d.x,0.)),c=texture2D(tex,uv+vec2(0.,d.y)),e=texture2D(tex,uv+d);
 if(min(min(a.w,b.w),min(c.w,e.w))<-1e19)return vec4(0.,0.,0.,BAD);
 return mix(mix(a,b,f.x),mix(c,e,f.x),f.y);
}
vec4 volumeOne(sampler2D tex,vec3 llp){
 if(llp.z>1000.||llp.z<50.)return vec4(0.,0.,0.,BAD);
 for(int k=0;k<13;k++){float hi=pressureAt(k);if(abs(llp.z-hi)<.0001)return volumePlane(tex,llp.xy,k);if(k<12){float lo=pressureAt(k+1);if(llp.z<hi&&llp.z>lo){vec4 a=volumePlane(tex,llp.xy,k),b=volumePlane(tex,llp.xy,k+1);if(min(a.w,b.w)<-1e19)return vec4(0.,0.,0.,BAD);return mix(a,b,(hi-llp.z)/(hi-lo));}}}return vec4(0.,0.,0.,BAD);
}
vec4 volumeField(vec3 llp){vec4 a=volumeOne(volumeA,llp);if(blendTime<=0.)return a;vec4 b=volumeOne(volumeB,llp);if(blendTime>=1.)return b;if(min(a.w,b.w)<-1e19)return vec4(0.,0.,0.,BAD);return mix(a,b,blendTime);}
`;
// Manual bilinear interpolation with a conservative four-corner validity mask.
const fieldGLSL=`
uniform highp sampler2D windA,windB;
uniform vec2 gridSize;
uniform float blendTime;
vec4 fieldOne(sampler2D tex,vec2 ll){
 vec2 q=(ll-vec2(-144.,-70.))*2.; if(any(lessThan(q,vec2(0.)))||any(greaterThanEqual(q,gridSize-1.)))return vec4(0.);
 vec2 p=floor(q),f=fract(q),uv=(p+.5)/gridSize, d=1./gridSize;
 vec4 a=texture2D(tex,uv),b=texture2D(tex,uv+vec2(d.x,0.)),c=texture2D(tex,uv+vec2(0.,d.y)),e=texture2D(tex,uv+d);
 if(min(min(a.a,b.a),min(c.a,e.a))<.5)return vec4(0.);
 return vec4(mix(mix(a.xyz,b.xyz,f.x),mix(c.xyz,e.xyz,f.x),f.y),1.);
}
vec4 field(vec2 ll){vec4 a=fieldOne(windA,ll);if(blendTime<=0.)return a;vec4 b=fieldOne(windB,ll);if(blendTime>=1.)return b;if(min(a.a,b.a)<.5)return vec4(0.);return mix(a,b,blendTime);}
`;
const simVert=`void main(){gl_Position=vec4(position.xy,0.,1.);}`;
const simFrag=`
uniform highp sampler2D state;uniform vec2 stateSize;uniform float rows,tick,stepSize,initial;
uniform highp sampler2D seeds;uniform float seedCount,seedWidth;uniform vec4 viewBounds;
${fieldGLSL}
${volumeGLSL}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 seedAt(float i){return texture2D(seeds,(vec2(mod(i,seedWidth),floor(i/seedWidth))+.5)/vec2(seedWidth,ceil(seedCount/seedWidth))).xy;}
bool inView(vec2 p){return all(greaterThanEqual(p,viewBounds.xy))&&all(lessThanEqual(p,viewBounds.zw));}
vec4 old(vec2 cell){return texture2D(state,(cell+.5)/stateSize);}
vec2 delta(vec2 ll,vec2 uv){return uv*stepSize/vec2(max(.25,cos(radians(ll.y))),1.);}
void main(){
 vec2 cell=floor(gl_FragCoord.xy);float j=floor(cell.y/rows);vec2 id=vec2(cell.x,mod(cell.y,rows));
 if(j>0.){gl_FragColor=initial>.5?vec4(0.,0.,0.,-1.):old(cell-vec2(0.,rows));return;}
 vec4 p=initial>.5?vec4(0.,0.,0.,-1.):old(id);
 if(useVolume>.5){
  vec4 f=volumeField(p.xyz);
  if(p.w>=0.&&inView(p.xy)&&p.w<120.+180.*hash(id+vec2(17.,43.))&&hash(id+vec2(mod(tick,4093.)*.731,mod(tick,4093.)*1.117))>.002&&f.w>-1e19){
   vec3 end=p.xyz;bool ok=true;
   for(int sub=0;sub<4;sub++){vec4 ff=volumeField(end);if(ff.w<-1e19){ok=false;break;}vec3 mid=end+.125*vec3(delta(end.xy,ff.xy),ff.w*stepSize*111000./100.);vec4 fm=volumeField(mid);if(fm.w<-1e19){ok=false;break;}end+=.25*vec3(delta(mid.xy,fm.xy),fm.w*stepSize*111000./100.);if(volumeField(end).w<-1e19){ok=false;break;}}
   if(ok){gl_FragColor=vec4(end,p.w+1.);return;}
  }
  if(seedCount>0.)for(int k=0;k<8;k++){float st=mod(tick,4093.);vec2 key=id+vec2(st*1.713+float(k)*41.2,st*.917+float(k)*19.3);vec3 llp=vec3(seedAt(min(seedCount-1.,floor(hash(key)*seedCount))),seedPressure);if(inView(llp.xy)&&volumeField(llp).w>-1e19){gl_FragColor=vec4(llp,0.);return;}}
  gl_FragColor=vec4(0.,0.,0.,-1.);return;
 }
 vec4 f=field(p.xy);
 if(p.w>=0.&&inView(p.xy)&&p.w<120.+180.*hash(id+vec2(17.,43.))&&hash(id+vec2(mod(tick,4093.)*0.731,mod(tick,4093.)*1.117))>.002&&f.a>.5){vec2 ll=p.xy;bool ok=true;for(int sub=0;sub<4;sub++){vec4 ff=field(ll);if(ff.a<.5){ok=false;break;}vec2 mid=ll+.125*delta(ll,ff.xy);vec4 fm=field(mid);if(fm.a<.5){ok=false;break;}ll+=.25*delta(mid,fm.xy);if(field(ll).a<.5){ok=false;break;}}if(ok){gl_FragColor=vec4(ll,field(ll).z,p.w+1.);return;}}
 if(seedCount>0.){for(int k=0;k<8;k++){float seedTick=mod(tick,4093.);vec2 key=id+vec2(seedTick*1.713+float(k)*41.2,seedTick*.917+float(k)*19.3);vec2 ll=seedAt(min(seedCount-1.,floor(hash(key)*seedCount)));vec4 v=field(ll);if(inView(ll)&&v.a>.5){gl_FragColor=vec4(ll,v.z,0.);return;}}}
 gl_FragColor=vec4(0.,0.,0.,-1.);
}`;
const ribbonVert=`
attribute vec2 particle;
uniform highp sampler2D state,windA,windB;uniform vec2 stateSize,gridSize,viewport;uniform float rows,trailLength,thickness,heightScale,isSurface,blendTime;
uniform float windMin;
${volumeGLSL}
varying float vAlpha,vSide;varying vec3 vColor;
vec4 hist(float j){return texture2D(state,(particle+vec2(.5,j*rows+.5))/stateSize);}
vec4 projectPoint(vec4 p){float elevation=useVolume>.5?volumeField(p.xyz).z:p.z;float h=isSurface>.5?.07:max(.07,elevation/111000.*heightScale);return projectionMatrix*modelViewMatrix*vec4(p.x+75.,h,-20.-p.y,1.);}
vec3 palette(float s){vec3 a=vec3(.404,.910,.980),b=vec3(.400,.902,.659),c=vec3(.973,.882,.416),d=vec3(.984,.463,.333);float v=clamp(s/20.,0.,3.);return v<1.?mix(a,b,v):v<2.?mix(b,c,v-1.):mix(c,d,v-2.);}
void main(){
 float seg=position.x,side=position.y,j=seg+position.z;
 vec4 head=hist(0.),first=hist(seg),second=hist(seg+1.);
 // Both endpoints must belong to the current particle generation.
 bool valid=head.w>=seg+1.&&first.w>=0.&&second.w>=0.&&seg+1.<trailLength;
 if(!valid){vAlpha=0.;vSide=side;vColor=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);return;}
 if(useVolume>.5&&valid){valid=volumeField(first.xyz).w>-1e19&&volumeField(second.xyz).w>-1e19;}
 vec3 samplePoint=mix(first.xyz,second.xyz,.5);
 vec2 q=clamp((samplePoint.xy-vec2(-144.,-70.))*2.,vec2(0.),gridSize-1.001);
 vec2 uv=(floor(q)+.5)/gridSize,d=1./gridSize,f=fract(q);
 vec2 wa=mix(mix(texture2D(windA,uv).xy,texture2D(windA,uv+vec2(d.x,0.)).xy,f.x),mix(texture2D(windA,uv+vec2(0.,d.y)).xy,texture2D(windA,uv+d).xy,f.x),f.y);
 vec2 wb=mix(mix(texture2D(windB,uv).xy,texture2D(windB,uv+vec2(d.x,0.)).xy,f.x),mix(texture2D(windB,uv+vec2(0.,d.y)).xy,texture2D(windB,uv+d).xy,f.x),f.y);
 vec2 headWind=useVolume>.5?volumeField(samplePoint).xy:mix(wa,wb,blendTime);
 float speed=length(headWind);float fade=windMin<=0.?1.:smoothstep(windMin,windMin+2.,speed);
 if(!valid){vAlpha=0.;vSide=side;vColor=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);return;}
 vec4 p=hist(j),a=hist(max(0.,j-1.)),b=hist(min(trailLength-1.,j+1.));
 if(j-1.>head.w||a.w<0.)a=p;if(j+1.>head.w||b.w<0.)b=p;if(useVolume>.5){if(volumeField(a.xyz).w<-1e19)a=p;if(volumeField(b.xyz).w<-1e19)b=p;}
 vec4 clip=projectPoint(p),ca=projectPoint(a),cb=projectPoint(b);
 if(projectPoint(first).w<=.001||projectPoint(second).w<=.001){vAlpha=0.;vSide=side;vColor=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 tangent=(ca.xy/max(ca.w,.001)-cb.xy/max(cb.w,.001))*viewport;float mag=length(tangent);vec2 normal=mag>.0001?vec2(-tangent.y,tangent.x)/mag:vec2(0.,1.);
 float life=clamp(1.-j/max(1.,trailLength-1.),0.,1.);float width=thickness*(.12+.88*pow(life,.55));clip.xy+=normal*side*width/viewport*clip.w;
 vec2 wind=headWind;
 vColor=mix(palette(length(wind)),vec3(1.),.32*pow(life,6.));vAlpha=pow(life,.75)*fade;vSide=side;gl_Position=clip;
}`;
const ribbonFrag=`uniform float brightness;varying float vAlpha,vSide;varying vec3 vColor;void main(){float edge=1.-smoothstep(.3,1.,abs(vSide));float alpha=vAlpha*edge*brightness;if(alpha<.008)discard;gl_FragColor=vec4(vColor,alpha);}`;
const simScene=new THREE.Scene(),simCam=new THREE.Camera();const simQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));simQuad.frustumCulled=false;simScene.add(simQuad);
const viewport=new THREE.Vector2();let tick=0;
const viewBounds=new THREE.Vector4(-144,-70,-6,30);const ray=new THREE.Raycaster();const plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);const hit=new THREE.Vector3();let lastView=0;
function updateView(now){if(now-lastView<250)return;lastView=now;camera.updateMatrixWorld();let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity;for(const x of [-1,0,1])for(const y of [-1,0,1]){ray.setFromCamera(new THREE.Vector2(x,y),camera);if(!ray.ray.intersectPlane(plane,hit))continue;west=Math.min(west,hit.x+midLon);east=Math.max(east,hit.x+midLon);south=Math.min(south,midLat-hit.z);north=Math.max(north,midLat-hit.z);}if(!Number.isFinite(west))return;const dx=Math.max(2,(east-west)*.2),dy=Math.max(2,(north-south)*.2);const b=new THREE.Vector4(Math.max(-144,west-dx),Math.max(-70,south-dy),Math.min(-6,east+dx),Math.min(30,north+dy));if(b.x>=b.z||b.y>=b.w)return;if(b.clone().sub(viewBounds).length()<.5)return;viewBounds.copy(b);for(const a of active)a.refreshSeeds();}

function target(w,h){return new THREE.WebGLRenderTarget(w,h,{type:THREE.FloatType,format:THREE.RGBAFormat,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:false,stencilBuffer:false,generateMipmaps:false});}
class Layer{
 constructor(level,model,pack,n,volume){this.volumeMode=!!volume;this.level=level;this.model=model;this.n=n;this.rows=Math.ceil(n/COLS);this.r=target(COLS,this.rows*HISTORY);this.w=target(COLS,this.rows*HISTORY);this.initial=true;
 const common={windA:{value:null},windB:{value:null},gridSize:{value:new THREE.Vector2(277,201)},blendTime:{value:0},volumeA:{value:null},volumeB:{value:null},useVolume:{value:volume?1:0},seedPressure:{value:Number(level)||0}};this.common=common;
 this.sim=new THREE.ShaderMaterial({precision:"highp",vertexShader:simVert,fragmentShader:simFrag,uniforms:{...common,state:{value:this.r.texture},stateSize:{value:new THREE.Vector2(COLS,this.rows*HISTORY)},rows:{value:this.rows},tick:{value:0},stepSize:{value:0},initial:{value:1},seeds:{value:null},seedCount:{value:0},seedWidth:{value:128},viewBounds:{value:viewBounds}},depthTest:false,depthWrite:false,blending:THREE.NoBlending});
 this.mat=new THREE.ShaderMaterial({precision:"highp",vertexShader:ribbonVert,fragmentShader:ribbonFrag,uniforms:{...common,state:{value:this.r.texture},stateSize:{value:new THREE.Vector2(COLS,this.rows*HISTORY)},rows:{value:this.rows},viewport:{value:viewport},trailLength:{value:40},thickness:{value:2.75},heightScale:{value:30},isSurface:{value:level==='10m'?1:0},brightness:{value:.85},windMin:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.NormalBlending});
 const pos=[],indices=[];for(let j=0;j<HISTORY-1;j++){const k=4*j;pos.push(j,-1,0,j,1,0,j,-1,1,j,1,1);indices.push(k,k+1,k+2,k+1,k+3,k+2);}const ids=new Float32Array(n*2);for(let i=0;i<n;i++){ids[2*i]=i%COLS;ids[2*i+1]=Math.floor(i/COLS);}this.g=new THREE.InstancedBufferGeometry();this.g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));this.g.setAttribute('particle',new THREE.InstancedBufferAttribute(ids,2));this.g.setIndex(indices);this.g.instanceCount=n;this.obj=new THREE.Mesh(this.g,this.mat);this.obj.frustumCulled=false;this.obj.visible=false;scene.add(this.obj);this.setPack(pack,volume);}
 setPack(pack,volume){const next=volume?acquireVolume(volume):null;this.disposeFields();this.volume=next;if(next){this.common.volumeA.value=next.a;this.common.volumeB.value=next.b;}const a=unpack(pack.a,pack.m),b=pack.a===pack.b?a:unpack(pack.b,pack.m);this.a=a;this.b=b;this.common.windA.value=a;this.common.windB.value=b;if(!next){this.common.volumeA.value=a;this.common.volumeB.value=b;}this.common.blendTime.value=0;this.refreshSeeds();}
 refreshSeeds(){const seed=this.volume?volumeSeeds(this.volume,this.level):seedTexture(this.a,this.b);if(this.seed)this.seed.dispose();this.seed=seed.tex;this.sim.uniforms.seeds.value=seed.tex;this.sim.uniforms.seedCount.value=seed.count;this.sim.uniforms.seedWidth.value=seed.width;}
 disposeFields(){releaseVolume(this.volume);this.volume=null;if(this.seed)this.seed.dispose();this.seed=null;if(this.a)this.a.dispose();if(this.b&&this.b!==this.a)this.b.dispose();}
 step(blend){this.common.blendTime.value=blend;const u=this.sim.uniforms;u.state.value=this.r.texture;u.tick.value=tick;u.stepSize.value=3000*STEP*Number($('speed').value)/111000;u.initial.value=this.initial?1:0;simQuad.material=this.sim;renderer.setRenderTarget(this.w);renderer.render(simScene,simCam);renderer.setRenderTarget(null);[this.r,this.w]=[this.w,this.r];this.mat.uniforms.state.value=this.r.texture;this.initial=false;this.obj.visible=true;}
 draw(blend){this.common.blendTime.value=blend;const u=this.mat.uniforms;u.trailLength.value=Number($('length').value);u.thickness.value=Number($('width').value);u.heightScale.value=Number($('height').value);u.brightness.value=Number($('brightness').value);u.windMin.value=Number($('windMin').value);this.g.setDrawRange(0,(u.trailLength.value-1)*6);}
 counts(){if(this.initial)return [0,0,this.n];const out=new Float32Array(COLS*this.rows*4);renderer.readRenderTargetPixels(this.r,0,0,COLS,this.rows,out);let live=0,trail=0;for(let i=0;i<this.n;i++){const age=out[i*4+3];if(Number.isFinite(age)&&age>=0){live++;if(age>=1)trail++;}}return [live,trail,this.n];}
 dispose(){scene.remove(this.obj);this.g.dispose();this.mat.dispose();this.sim.dispose();this.r.dispose();this.w.dispose();this.disposeFields();}
}
let active=[],generation=0,busy=false,playing=false,frameIndex=0,clock=0,times=[],last=performance.now(),acc=0,frames=0,fpsTime=last;const FRAME_MS=1600;let lastDiag=0;
function stop(){playing=false;$('play').textContent='Reproducir pronóstico';}
async function update(){const started=performance.now();const token=++generation;busy=true;$('error').textContent='';$('status').textContent='Cargando campos…';const t=Number($('time').value),model=$('model').value,levels=air==='wind'?[...document.querySelectorAll('.level:checked')].map(x=>x.value):[];const n=Math.min(4000,Math.floor(($('windMode').value==='3d'?4000:BUDGET)/Math.max(1,levels.length)));try{const mode=$('windMode').value;const [bp,rh,vol,packs]=await Promise.all([base==='temperature'?temperature.load(model,t):base==='mslp'?atmosphere.load(model,'mslp',t):null,air==='rh'?atmosphere.load(model,'rh',t):null,mode==='3d'&&levels.some(l=>l!=='10m')?loadVolume(model,t):null,Promise.all(levels.map(l=>load(model,l,t)))]);if(token!==generation)return;const metas=[bp?.m,rh?.m,vol?.m,...packs.map(p=>p.m)].filter(Boolean);if(metas.some(m=>m.forecast_date!==metas[0].forecast_date||m.times.join()!==metas[0].times.join()))throw Error('Capas de corridas distintas');temperature.hide();atmosphere.showPressure(base==='mslp'?bp:null);atmosphere.showRH(rh);if(base==='temperature')temperature.show(bp);const old=new Map(active.map(a=>[a.level,a])),next=[];for(let i=0;i<levels.length;i++){const l=levels[i],a=old.get(l),volume=l==='10m'?null:vol;if(a&&a.model===model&&a.n===n&&a.volumeMode===!!volume){a.setPack(packs[i],volume);if(t!==frameIndex&&t!==frameIndex+1)a.initial=true;next.push(a);old.delete(l);}else next.push(new Layer(l,model,packs[i],n,volume));}for(const a of old.values())a.dispose();active=next;frameIndex=t;times=metas[0]?.times??times;if(times.length)$('time').max=times.length-1;clock=0;$('status').textContent=`${model.toUpperCase()} · ${Math.round(performance.now()-started)} ms`; if(playing)prefetch(model,t+2,levels,mode);}catch(e){if(token===generation){temperature.hide();atmosphere.showPressure(null);atmosphere.showRH(null);for(const a of active)a.dispose();active=[];$('error').textContent=e.message;$('status').textContent='Campos no disponibles';stop();}}finally{if(token===generation)busy=false;}}
function prefetch(model,t,levels,mode){if(t>=times.length)return;const jobs=[];if(base==='mslp'||air==='rh')for(const field of [base==='mslp'?'mslp':null,air==='rh'?'rh':null].filter(Boolean))jobs.push(atmosphere.load(model,field,t));if(air==='wind')jobs.push(windMeta(model).then(m=>Promise.all((mode==='3d'?PRESSURES.map(String).concat(levels.includes('10m')?['10m']:[]):levels).map(l=>frame(model,l,m,t)))));Promise.allSettled(jobs);}
function ui(){for(const x of document.querySelectorAll('.baseOnly'))x.hidden=base==='none';for(const x of document.querySelectorAll('.pressureOnly'))x.hidden=base!=='mslp';for(const x of document.querySelectorAll('.windOnly'))x.hidden=air!=='wind';for(const x of document.querySelectorAll('.tempOnly'))x.hidden=base!=='temperature';for(const x of document.querySelectorAll('.rhOnly'))x.hidden=air!=='rh';$('graphicHint').hidden=base!=='none'||air!=='none';$('baseLegend').hidden=base==='none';$('atmosLegend').hidden=air==='none';$('resolution').textContent='2D · 0.25° | 3D · 0.5°';$('baseGradient').style.background=base==='temperature'?'linear-gradient(90deg,#323895,#426cb0,#659bc8,#91c4de,#bde2ee,#e5f5ee,#ffffbe,#fee597,#fcba74,#f98e52,#eb5a3a,#cf2827,#a00125)':'linear-gradient(90deg,#3059a6,#f2dea1,#a6303d)';$('baseText').textContent=base==='temperature'?'−20 · 0 · 20 · 40 °C':'980 · 1010 · 1040 hPa | Isobaras 4 hPa';$('legend').style.background=air==='rh'?'linear-gradient(90deg,#b86b26,#e8d44d 50%,#19bfa6 80%,#6133e0)':'';$('legendText').textContent=air==='rh'?'0 · 25 · 50 · 75 · 100 %':'0 · 20 · 40 · 60+ m/s';$('badge').textContent=air==='rh'?'Humedad relativa volumétrica':air==='wind'?'Viento · alturas geopotenciales':'Capa base';}
for(const [attr,set] of [['base',v=>base=v],['atmos',v=>air=v]])for(const b of document.querySelectorAll(`[data-${attr}]`))b.onclick=()=>{stop();set(b.dataset[attr]);for(const x of document.querySelectorAll(`[data-${attr}]`))x.setAttribute('aria-pressed',String(x===b));ui();update();};$('rhMin').oninput=()=>{$('rhMinValue').value=$('rhMin').value;};ui();
$('model').onchange=()=>{stop();update();};$('windMode').onchange=()=>{stop();update();};$('time').oninput=()=>{stop();update();};document.querySelectorAll('.level').forEach(e=>e.onchange=update);
for(const id of ['length','width','speed','brightness']){$(id).oninput=()=>{$(id+'Value').value=$(id).value;};}
$('timeMode').onchange=()=>{clock=0;};$('play').onclick=()=>{playing=!playing;if(playing)prefetch($('model').value,frameIndex+2,[...document.querySelectorAll('.level:checked')].map(x=>x.value),$('windMode').value);$('play').textContent=playing?'Pausar pronóstico':'Reproducir pronóstico';};
for(const id of ['baseOpacity'])$(id).oninput=()=>{$(id+'Value').value=$(id).value;};
$('tempSmooth').oninput=()=>{$('tempSmoothValue').value=$('tempSmooth').value;};
function resize(){const v=$('view');renderer.setSize(v.clientWidth,v.clientHeight,false);viewport.set(v.clientWidth,v.clientHeight);camera.aspect=v.clientWidth/v.clientHeight;camera.updateProjectionMatrix();}new ResizeObserver(resize).observe($('view'));resize();
renderer.setAnimationLoop(now=>{const elapsed=Math.max(0,Math.min(.12,(now-last)/1000));last=now;if(playing&&!busy&&(base!=='none'||air!=='none')){clock+=elapsed*1000;if(clock>=FRAME_MS){const max=Number($('time').max);$('time').value=frameIndex>=max?0:frameIndex+1;update();}}const blend=$('timeMode').value==='native'||frameIndex>=Number($('time').max)?0:Math.min(1,clock/FRAME_MS);if(times.length&&times[frameIndex]!==undefined){const h=times[frameIndex]+(times[Math.min(frameIndex+1,times.length-1)]-times[frameIndex])*blend;const minutes=Math.round(h*60);$('hour').textContent=`+${String(Math.floor(minutes/60)).padStart(3,'0')}:${String(minutes%60).padStart(2,'0')} h`; $('validTime').textContent=blend>0&&blend<1?'Interpolado':'Original';}acc=Math.min(acc+elapsed,STEP*2);while(acc>=STEP){tick++;for(const a of active)a.step(blend);acc-=STEP;}for(const a of active)a.draw(blend);if(base==='temperature')temperature.draw(blend);atmosphere.draw(blend);controls.update();updateView(now);renderer.render(scene,camera);if(now-lastDiag>=2000){lastDiag=now;try{const r=renderer.info.render,m=renderer.info.memory;const lines=[`WebGL2 · ${r.calls} llamadas · ${m.textures} texturas`];if(active.length){for(const a of active){const [l,t,n]=a.counts();lines.push(`${a.level}: ${l}/${n} vivas · ${t} estelas`);}}else lines.push(air==='rh'?'Volumen de humedad activo':'Sin partículas activas');$('live').textContent=lines.join('\n');}catch(e){$('live').textContent='Lectura GPU no disponible';}}frames++;if(now-fpsTime>=1000){$('fps').textContent=`${Math.round(frames*1000/(now-fpsTime))} FPS`;fpsTime=now;frames=0;}});update();
