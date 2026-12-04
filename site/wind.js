import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const $ = id => document.getElementById(id);
const LEVELS = ['10m','1000','925','850','700','600','500','400','300','250','200','150','100','50'];
const W=138,H=100,midLon=-75,midLat=-20, HISTORY=48, COLS=128, STEP=1/30, BUDGET=12000;
const X=lon=>lon-midLon, Z=lat=>midLat-lat;
for(const level of LEVELS){const label=document.createElement('label'), box=document.createElement('input');box.type='checkbox';box.className='level';box.value=level;box.checked=level==='10m';label.append(box,level==='10m'?'10 m':level+' hPa');$('levels').append(label);}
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
const cache=new Map();
async function get(url,json=false){if(cache.has(url)){const p=cache.get(url);cache.delete(url);cache.set(url,p);return p;}const p=(async()=>{const r=await fetch(url);if(!r.ok)throw Error(`${r.status}: ${url}`);if(json)return r.json();let b=await r.arrayBuffer();const h=new Uint8Array(b,0,Math.min(2,b.byteLength));if(h[0]===31&&h[1]===139)b=await new Response(new Response(b).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();return b;})();cache.set(url,p);while(cache.size>96)cache.delete(cache.keys().next().value);try{return await p;}catch(e){cache.delete(url);throw e;}}
// Static ETOPO terrain. Does not modify the particle simulation or meteorological mask.
const ambient = new THREE.AmbientLight(0xffffff, 1.25); scene.add(ambient);
const sun = new THREE.DirectionalLight(0xfff4dc, 2.0); sun.position.set(-80,100,-55); scene.add(sun);
let terrainMesh=null, terrainHeights=null, terrainToken=0, terrainScale=NaN;
const terrainColors=[[-1,0x183b53],[0,0x183b53],[1,0x426750],[300,0x557a50],[1000,0x8c8658],[2000,0xa38e69],[3500,0xa8a39a],[5000,0xd9d8d1],[6500,0xffffff]].map(([h,c])=>[h,new THREE.Color(c)]);
function terrainColor(h,c){for(let i=1;i<terrainColors.length;i++){const [z,b]=terrainColors[i];if(h<=z){const [a,k]=terrainColors[i-1];return c.copy(k).lerp(b,Math.max(0,Math.min(1,(h-a)/(z-a))));}}return c.copy(terrainColors.at(-1)[1]);}
function clearTerrain(){if(terrainMesh){scene.remove(terrainMesh);terrainMesh.geometry.dispose();terrainMesh.material.dispose();terrainMesh=null;terrainHeights=null;}floor.visible=true;}
function scaleTerrain(){if(!terrainMesh)return;const scale=Number($('height').value);if(scale===terrainScale)return;terrainScale=scale;const g=terrainMesh.geometry,p=g.attributes.position;for(let i=0;i<p.count;i++)p.array[3*i+1]=terrainHeights[i]*scale/111000;p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();}
async function updateTerrain(){const token=++terrainToken,mode=$('terrain').value;clearTerrain();$('terrainStatus').textContent='';if(mode==='off')return;$('terrainStatus').textContent='Cargando relieve…';try{const base=`assets/terrain/${mode}/`,m=await get(base+'meta.json',true),b=await get(base+m.binary_file);if(token!==terrainToken)return;const [ny,nx]=m.shape,g=m.grid,expected=mode==='025deg'?.25:.1;if(m.format_version!==1||m.dtype!=='int16'||m.byte_order!=='little'||m.units!=='m'||g.west!==-144||g.east!==-6||g.south!==-70||g.north!==30||Math.abs(g.dx-expected)>1e-8||Math.abs(g.dy-expected)>1e-8||nx!==Math.round(W/expected)+1||ny!==Math.round(H/expected)+1||b.byteLength!==nx*ny*2)throw Error('Metadatos de terreno incompatibles');
const geom=new THREE.PlaneGeometry(W,H,nx-1,ny-1);geom.rotateX(-Math.PI/2);const pos=geom.attributes.position,heights=new Float32Array(nx*ny),colors=new Float32Array(nx*ny*3),view=new DataView(b),c=new THREE.Color();for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=y*nx+x,q=view.getInt16(((ny-1-y)*nx+x)*2,true);if(q===m.missing_value){geom.dispose();throw Error('Terreno contiene NoData');}const h=q*m.scale_factor+m.add_offset;heights[i]=h;terrainColor(h,c);colors.set([c.r,c.g,c.b],3*i);}geom.setAttribute('color',new THREE.BufferAttribute(colors,3));terrainMesh=new THREE.Mesh(geom,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.FrontSide}));terrainHeights=heights;terrainScale=NaN;scaleTerrain();scene.add(terrainMesh);floor.visible=false;$('terrainStatus').textContent=`${nx} × ${ny} · máx. ${m.maximum} m`; }catch(e){if(token===terrainToken){clearTerrain();$('terrainStatus').textContent='Relieve no disponible: '+e.message;}}}
$('terrain').onchange=updateTerrain;$('height').addEventListener('change',scaleTerrain);updateTerrain();
function texture(data,w,h){const t=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.FloatType);t.minFilter=t.magFilter=THREE.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t;}
function unpack(b,m){const [ny,nx]=m.shape,n=ny*nx,nc=m.components.length;if(b.byteLength!==n*nc*2)throw Error('Unexpected binary size');const a=new DataView(b),out=new Float32Array(n*4);for(let i=0;i<n;i++){let valid=true;for(let c=0;c<nc;c++){const q=a.getInt16((c*n+i)*2,true);if(q===m.missing_value)valid=false;out[4*i+c]=q*m.scales[c];}out[4*i+3]=valid?1:0;}return texture(out,nx,ny);}
function seedTexture(a,b){const aa=a.image.data,bb=b.image.data,w=a.image.width,h=a.image.height,pts=[];function valid(x,y){return aa[4*(y*w+x)+3]>.5&&bb[4*(y*w+x)+3]>.5;}for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){if(valid(x,y)&&valid(x+1,y)&&valid(x,y+1)&&valid(x+1,y+1))pts.push(x-143.5,y-69.5);}const count=pts.length/2,width=128,arr=new Float32Array(width*Math.max(1,Math.ceil(count/width))*4);for(let i=0;i<count;i++){arr[4*i]=pts[2*i];arr[4*i+1]=pts[2*i+1];}return {tex:texture(arr,width,Math.max(1,Math.ceil(count/width))),count,width};}
async function load(model,level,t){const base=`assets/${model}/wind_1deg/${level}/`;const m=await get(base+'meta.json',true);if(m.format_version!==2||m.grid.dx!==1||m.grid.dy!==1||m.shape[0]!==101||m.shape[1]!==139||m.grid.west!==-144||m.grid.south!==-70||!Array.isArray(m.frames)||t>=m.frames.length)throw Error('Metadatos incompatibles: '+base);const next=Math.min(t+1,m.frames.length-1);const [a,b]=await Promise.all([get(base+m.frames[t]),get(base+m.frames[next])]);return {m,a,b};}
// Manual bilinear interpolation with a conservative four-corner validity mask.
const fieldGLSL=`
uniform highp sampler2D windA,windB;
uniform vec2 gridSize;
uniform float blendTime;
vec4 fieldOne(sampler2D tex,vec2 ll){
 vec2 q=ll-vec2(-144.,-70.); if(any(lessThan(q,vec2(0.)))||any(greaterThanEqual(q,gridSize-1.)))return vec4(0.);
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
uniform highp sampler2D seeds;uniform float seedCount,seedWidth;
${fieldGLSL}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 seedAt(float i){return texture2D(seeds,(vec2(mod(i,seedWidth),floor(i/seedWidth))+.5)/vec2(seedWidth,ceil(seedCount/seedWidth))).xy;}
vec4 old(vec2 cell){return texture2D(state,(cell+.5)/stateSize);}
vec2 delta(vec2 ll,vec2 uv){return uv*stepSize/vec2(max(.25,cos(radians(ll.y))),1.);}
void main(){
 vec2 cell=floor(gl_FragCoord.xy);float j=floor(cell.y/rows);vec2 id=vec2(cell.x,mod(cell.y,rows));
 if(j>0.){gl_FragColor=initial>.5?vec4(0.,0.,0.,-1.):old(cell-vec2(0.,rows));return;}
 vec4 p=initial>.5?vec4(0.,0.,0.,-1.):old(id);vec4 f=field(p.xy);
 if(p.w>=0.&&p.w<120.+180.*hash(id+vec2(17.,43.))&&hash(id+vec2(mod(tick,4093.)*0.731,mod(tick,4093.)*1.117))>.002&&f.a>.5){vec2 mid=p.xy+.5*delta(p.xy,f.xy);vec4 fm=field(mid);if(fm.a>.5){vec2 ll=p.xy+delta(mid,fm.xy);vec4 end=field(ll);if(end.a>.5){gl_FragColor=vec4(ll,end.z,p.w+1.);return;}}}
 if(seedCount>0.){for(int k=0;k<8;k++){float seedTick=mod(tick,4093.);vec2 key=id+vec2(seedTick*1.713+float(k)*41.2,seedTick*.917+float(k)*19.3);vec2 ll=seedAt(min(seedCount-1.,floor(hash(key)*seedCount)));vec4 v=field(ll);if(v.a>.5){gl_FragColor=vec4(ll,v.z,0.);return;}}}
 gl_FragColor=vec4(0.,0.,0.,-1.);
}`;
const ribbonVert=`
attribute vec2 particle;
uniform highp sampler2D state,windA,windB;uniform vec2 stateSize,gridSize,viewport;uniform float rows,trailLength,thickness,heightScale,isSurface,blendTime;
varying float vAlpha,vSide;varying vec3 vColor;
vec4 hist(float j){return texture2D(state,(particle+vec2(.5,j*rows+.5))/stateSize);}
vec4 projectPoint(vec4 p){float h=isSurface>.5?.07:max(.07,p.z/111000.*heightScale);return projectionMatrix*modelViewMatrix*vec4(p.x+75.,h,-20.-p.y,1.);}
vec3 palette(float s){vec3 a=vec3(.404,.910,.980),b=vec3(.400,.902,.659),c=vec3(.973,.882,.416),d=vec3(.984,.463,.333);float v=clamp(s/20.,0.,3.);return v<1.?mix(a,b,v):v<2.?mix(b,c,v-1.):mix(c,d,v-2.);}
void main(){
 float seg=position.x,side=position.y,j=seg+position.z;
 vec4 head=hist(0.),first=hist(seg),second=hist(seg+1.);
 // Both endpoints must belong to the current particle generation.
 bool valid=head.w>=seg+1.&&first.w>=0.&&second.w>=0.&&seg+1.<trailLength;
 if(!valid){vAlpha=0.;vSide=side;vColor=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);return;}
 vec4 p=hist(j),a=hist(max(0.,j-1.)),b=hist(min(trailLength-1.,j+1.));
 if(j-1.>head.w||a.w<0.)a=p;if(j+1.>head.w||b.w<0.)b=p;
 vec4 clip=projectPoint(p),ca=projectPoint(a),cb=projectPoint(b);
 if(projectPoint(first).w<=.001||projectPoint(second).w<=.001){vAlpha=0.;vSide=side;vColor=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 tangent=(ca.xy/max(ca.w,.001)-cb.xy/max(cb.w,.001))*viewport;float mag=length(tangent);vec2 normal=mag>.0001?vec2(-tangent.y,tangent.x)/mag:vec2(0.,1.);
 float life=clamp(1.-j/max(1.,trailLength-1.),0.,1.);float width=thickness*(.12+.88*pow(life,.55));clip.xy+=normal*side*width/viewport*clip.w;
 vec2 uv=(clamp(floor(head.xy-vec2(-144.,-70.)+.5),vec2(0.),gridSize-1.)+.5)/gridSize;vec2 wind=mix(texture2D(windA,uv).xy,texture2D(windB,uv).xy,blendTime);
 vColor=mix(palette(length(wind)),vec3(1.),.32*pow(life,6.));vAlpha=pow(life,.75);vSide=side;gl_Position=clip;
}`;
const ribbonFrag=`uniform float brightness;varying float vAlpha,vSide;varying vec3 vColor;void main(){float edge=1.-smoothstep(.3,1.,abs(vSide));float alpha=vAlpha*edge*brightness;if(alpha<.008)discard;gl_FragColor=vec4(vColor,alpha);}`;
const simScene=new THREE.Scene(),simCam=new THREE.Camera();const simQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));simQuad.frustumCulled=false;simScene.add(simQuad);
const viewport=new THREE.Vector2();let tick=0;
function target(w,h){return new THREE.WebGLRenderTarget(w,h,{type:THREE.FloatType,format:THREE.RGBAFormat,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:false,stencilBuffer:false,generateMipmaps:false});}
class Layer{
 constructor(level,model,pack,n){this.level=level;this.model=model;this.n=n;this.rows=Math.ceil(n/COLS);this.r=target(COLS,this.rows*HISTORY);this.w=target(COLS,this.rows*HISTORY);this.initial=true;
 const common={windA:{value:null},windB:{value:null},gridSize:{value:new THREE.Vector2(139,101)},blendTime:{value:0}};this.common=common;
 this.sim=new THREE.ShaderMaterial({precision:"highp",vertexShader:simVert,fragmentShader:simFrag,uniforms:{...common,state:{value:this.r.texture},stateSize:{value:new THREE.Vector2(COLS,this.rows*HISTORY)},rows:{value:this.rows},tick:{value:0},stepSize:{value:0},initial:{value:1},seeds:{value:null},seedCount:{value:0},seedWidth:{value:128}},depthTest:false,depthWrite:false,blending:THREE.NoBlending});
 this.mat=new THREE.ShaderMaterial({precision:"highp",vertexShader:ribbonVert,fragmentShader:ribbonFrag,uniforms:{...common,state:{value:this.r.texture},stateSize:{value:new THREE.Vector2(COLS,this.rows*HISTORY)},rows:{value:this.rows},viewport:{value:viewport},trailLength:{value:40},thickness:{value:2.75},heightScale:{value:30},isSurface:{value:level==='10m'?1:0},brightness:{value:.85}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.NormalBlending});
 const pos=[],indices=[];for(let j=0;j<HISTORY-1;j++){const k=4*j;pos.push(j,-1,0,j,1,0,j,-1,1,j,1,1);indices.push(k,k+1,k+2,k+1,k+3,k+2);}const ids=new Float32Array(n*2);for(let i=0;i<n;i++){ids[2*i]=i%COLS;ids[2*i+1]=Math.floor(i/COLS);}this.g=new THREE.InstancedBufferGeometry();this.g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));this.g.setAttribute('particle',new THREE.InstancedBufferAttribute(ids,2));this.g.setIndex(indices);this.g.instanceCount=n;this.obj=new THREE.Mesh(this.g,this.mat);this.obj.frustumCulled=false;this.obj.visible=false;scene.add(this.obj);this.setPack(pack);}
 setPack(pack){const a=unpack(pack.a,pack.m),b=pack.a===pack.b?a:unpack(pack.b,pack.m);this.disposeFields();this.a=a;this.b=b;this.common.windA.value=a;this.common.windB.value=b;this.common.blendTime.value=0;const seed=seedTexture(a,b);this.seed=seed.tex;this.sim.uniforms.seeds.value=seed.tex;this.sim.uniforms.seedCount.value=seed.count;this.sim.uniforms.seedWidth.value=seed.width;}
 disposeFields(){if(this.seed)this.seed.dispose();if(this.a)this.a.dispose();if(this.b&&this.b!==this.a)this.b.dispose();}
 step(blend){this.common.blendTime.value=blend;const u=this.sim.uniforms;u.state.value=this.r.texture;u.tick.value=tick;u.stepSize.value=12000*STEP*Number($('speed').value)/111000;u.initial.value=this.initial?1:0;simQuad.material=this.sim;renderer.setRenderTarget(this.w);renderer.render(simScene,simCam);renderer.setRenderTarget(null);[this.r,this.w]=[this.w,this.r];this.mat.uniforms.state.value=this.r.texture;this.initial=false;this.obj.visible=true;}
 draw(blend){this.common.blendTime.value=blend;const u=this.mat.uniforms;u.trailLength.value=Number($('length').value);u.thickness.value=Number($('width').value);u.heightScale.value=Number($('height').value);u.brightness.value=Number($('brightness').value);this.g.setDrawRange(0,(u.trailLength.value-1)*6);}
 counts(){if(this.initial)return [0,0,this.n];const out=new Float32Array(COLS*this.rows*4);renderer.readRenderTargetPixels(this.r,0,0,COLS,this.rows,out);let live=0,trail=0;for(let i=0;i<this.n;i++){const age=out[i*4+3];if(Number.isFinite(age)&&age>=0){live++;if(age>=1)trail++;}}return [live,trail,this.n];}
 dispose(){scene.remove(this.obj);this.g.dispose();this.mat.dispose();this.sim.dispose();this.r.dispose();this.w.dispose();this.disposeFields();}
}
let active=[],generation=0,busy=false,playing=false,frameIndex=0,clock=0,times=[],last=performance.now(),acc=0,frames=0,fpsTime=last;const FRAME_MS=1600;let lastDiag=0;
function stop(){playing=false;$('play').textContent='Reproducir pronóstico';}
async function update(){const token=++generation;busy=true;$('error').textContent='';$('status').textContent='Cargando campos…';const t=Number($('time').value),model=$('model').value,levels=[...document.querySelectorAll('.level:checked')].map(x=>x.value);const n=Math.min(Number($('density').value),Math.floor(BUDGET/Math.max(1,levels.length)));try{const packs=await Promise.all(levels.map(l=>load(model,l,t)));if(token!==generation)return;const old=new Map(active.map(a=>[a.level,a])),next=[];for(let i=0;i<levels.length;i++){const l=levels[i],a=old.get(l);if(a&&a.model===model&&a.n===n){a.setPack(packs[i]);if(t!==frameIndex&&t!==frameIndex+1)a.initial=true;next.push(a);old.delete(l);}else{next.push(new Layer(l,model,packs[i],n));}}for(const a of old.values())a.dispose();active=next;frameIndex=t;times=packs[0]?.m.times??times;if(times.length)$('time').max=times.length-1;clock=0;$('hour').textContent=times.length?`+${times[t]} h`:`Índice ${t}`;$('status').textContent=`${active.length*n} partículas · ${active.length} niveles · ${model.toUpperCase()}`;}catch(e){if(token===generation){$('error').textContent=e.message;stop();}}finally{if(token===generation)busy=false;}}
$('model').onchange=()=>{stop();update();};$('time').oninput=()=>{stop();update();};document.querySelectorAll('.level').forEach(e=>e.onchange=update);
for(const id of ['density','length','width','speed','brightness']){$(id).oninput=()=>{$(id+'Value').value=$(id).value;};} $('density').onchange=update;
$('play').onclick=()=>{playing=!playing;$('play').textContent=playing?'Pausar pronóstico':'Reproducir pronóstico';};
function resize(){const v=$('view');renderer.setSize(v.clientWidth,v.clientHeight,false);viewport.set(v.clientWidth,v.clientHeight);camera.aspect=v.clientWidth/v.clientHeight;camera.updateProjectionMatrix();}new ResizeObserver(resize).observe($('view'));resize();
renderer.setAnimationLoop(now=>{const elapsed=Math.max(0,Math.min(.12,(now-last)/1000));last=now;if(playing&&!busy&&active.length){clock+=elapsed*1000;if(clock>=FRAME_MS){const max=Number($('time').max);$('time').value=frameIndex>=max?0:frameIndex+1;update();}}const blend=frameIndex>=Number($('time').max)?0:Math.min(1,clock/FRAME_MS);if(times.length&&times[frameIndex]!==undefined){const h=times[frameIndex]+(times[Math.min(frameIndex+1,times.length-1)]-times[frameIndex])*blend;$('hour').textContent=`+${Number(h.toFixed(1))} h`;}acc=Math.min(acc+elapsed,STEP*2);while(acc>=STEP){tick++;for(const a of active)a.step(blend);acc-=STEP;}for(const a of active)a.draw(blend);controls.update();renderer.render(scene,camera);if(now-lastDiag>=2000){lastDiag=now;if($('diagnostics').checked){try{$('live').textContent=active.map(a=>{const [l,t,n]=a.counts();return `${a.level}: ${l}/${n} vivas, ${t} con historial`;}).join(' · ');}catch(e){$('live').textContent='Lectura GPU no disponible';}}else $('live').textContent='';}frames++;if(now-fpsTime>=1000){$('fps').textContent=`${Math.round(frames*1000/(now-fpsTime))} FPS`;fpsTime=now;frames=0;}});update();
