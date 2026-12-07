// Instantaneous streamlines of (u,v,omega) in lon,lat,pressure coordinates.
// Enhanced seeding and longer integration; no synthetic twist is added.
const NX=277,NY=201,N=NX*NY,P=[1000,925,850,700,600,500,400,300,250,200,150,100,50],S=[.1,.1,1,.001];
const R=6371000,D=180/Math.PI/R;
const MAX_STEPS=128,REFINED_STEPS=160,SIDES=6;
const BASE_LON_SEEDS=40,BASE_LAT_SEEDS=30,BASE_SEED_MAX=BASE_LON_SEEDS*BASE_LAT_SEEDS*P.length;
const REFINED_TOP=28,REFINED_RADII=[0,.45,.9,1.35],REFINED_ANGLES=[0,Math.PI/2,Math.PI,3*Math.PI/2],SEED_LIMIT=28000;
function plane(a,k,lon,lat){const x=(lon+144)*2,y=(lat+70)*2;if(x<0||x>276||y<0||y>200)return null;const i=Math.min(275,Math.floor(x)),j=Math.min(199,Math.floor(y)),f=x-i,g=y-j,b=j*NX+i,o=k*4*N,v=[];for(let c=0;c<4;c++){const t=o+c*N+b,A=a[t],B=a[t+1],C=a[t+NX],E=a[t+NX+1];if(A===-32768||B===-32768||C===-32768||E===-32768)return null;v.push(((A*(1-f)+B*f)*(1-g)+(C*(1-f)+E*f)*g)*S[c]);}return v;}
export function sample(a,lon,lat,p){if(p>1000||p<50)return null;for(let k=0;k<P.length;k++){if(Math.abs(p-P[k])<1e-7)return plane(a,k,lon,lat);if(k+1<P.length&&p<P[k]&&p>P[k+1]){const A=plane(a,k,lon,lat),B=plane(a,k+1,lon,lat);if(!A||!B)return null;const f=(P[k]-p)/(P[k]-P[k+1]);return A.map((v,i)=>v+(B[i]-v)*f);}}return null;}
function advance(p,v,dt){return [p[0]+v[0]*D*dt/Math.cos(p[1]*Math.PI/180),p[1]+v[1]*D*dt,p[2]+v[3]*dt/100];}
export function trace(a,seed,steps=MAX_STEPS){const initial=sample(a,...seed);if(!initial)return null;function side(sign){let p=seed,v=initial;const out=[];for(let k=0;k<steps;k++){
 const dt=sign*Math.min(1200,22000/Math.max(1,Math.hypot(v[0],v[1])),800/Math.max(.001,Math.abs(v[3])));
 const mid=advance(p,v,dt/2),m=sample(a,...mid);if(!m)break;const q=advance(p,m,dt),w=sample(a,...q);if(!w)break;
 if(Math.hypot(q[0]-p[0],q[1]-p[1],(q[2]-p[2])/100)<1e-7)break;out.push([q[0],q[1],w[2],w[3],q[2]]);p=q;v=w;}
 return out;}
 const line=[...side(-1).reverse(),[seed[0],seed[1],initial[2],initial[3],seed[2]],...side(1)];return line.length>=7?line:null;}
function rotation(a,q){const [x,y,,,p]=q,d=.5,lat=y*Math.PI/180,c=Math.cos(lat),L=R*Math.PI/180*d;
 const e=sample(a,x+d,y,p),w=sample(a,x-d,y,p),n=sample(a,x,y+d,p),s=sample(a,x,y-d,p),v=sample(a,x,y,p);if(!e||!w||!n||!s||!v)return null;
 const ux=(e[0]-w[0])/(2*L*c)-v[1]*Math.tan(lat)/R,vx=(e[1]-w[1])/(2*L*c)+v[0]*Math.tan(lat)/R,uy=(n[0]-s[0])/(2*L),vy=(n[1]-s[1])/(2*L);
 const z=vx-uy,ow=(ux-vy)**2+(vx+uy)**2-z*z;return [z*1e5,ow*1e10];}
export function metrics(a,line){let up=0,down=0,cyc=0,anti=0,fast=0,vert=0;for(let i=0;i<line.length;i++){const q=line[i],v=sample(a,q[0],q[1],q[4]);q[5]=v?Math.hypot(v[0],v[1]):0;const r=rotation(a,q);q[6]=r?r[0]:null;if(r&&r[1]<0&&Math.abs(q[1])>=5){const score=Math.sqrt(-r[1]);if(r[0]*q[1]>0)cyc+=score;else anti+=score;}fast+=q[5];if(i){const dp=line[i-1][4]-q[4];up+=Math.max(0,dp);down+=Math.max(0,-dp);vert+=Math.abs(dp);}}
 const net=line[0][4]-line.at(-1)[4];return {up:Math.max(0,net),down:Math.max(0,-net),cyclone:cyc/line.length,rotation:anti/line.length,jet:fast/line.length,vertical:vert/Math.max(1,line.length-1),length:line.length};}
function pressureLevelsAround(p){const idx=Math.max(0,P.findIndex(v=>v===p));const out=new Set([P[idx]]);if(idx>0)out.add(P[idx-1]);if(idx+1<P.length)out.add(P[idx+1]);return [...out];}
function keySeed(lon,lat,p){return `${lon.toFixed(2)}:${lat.toFixed(2)}:${Math.round(p)}`;}
function addSeedFactory(a,lines,seen,counter){return function addSeed(lon,lat,p,steps=MAX_STEPS){if(counter.count>=SEED_LIMIT||lon<-144||lon>-6||lat<-70||lat>30)return null;const key=keySeed(lon,lat,p);if(seen.has(key))return null;seen.add(key);counter.count++;const line=trace(a,[lon,lat,p],steps);if(!line)return null;const item={line,seed:[lon,lat,p],score:metrics(a,line)};lines.push(item);return item;};}
function topBy(lines,key,n=REFINED_TOP){return [...lines].filter(l=>l.score[key]>0).sort((a,b)=>(b.score[key]-a.score[key])||((b.score.vertical+b.score.length)-(a.score.vertical+a.score.length))).slice(0,n);}
export function buildLines(buf){const a=new Int16Array(buf);if(a.length!==13*4*N)throw Error('Volumen de viento incompatible');const lines=[],seen=new Set(),counter={count:0};const addSeed=addSeedFactory(a,lines,seen,counter);
 // Base deterministic seeds.
 for(let j=0;j<BASE_LAT_SEEDS;j++)for(let i=0;i<BASE_LON_SEEDS;i++)for(let k=0;k<P.length;k++){
  const lon=-144+(i+.22+((j+k)%4)*.16)*138/BASE_LON_SEEDS;
  const lat=-70 +(j+.22+((i+2*k)%4)*.16)*100/BASE_LAT_SEEDS;
  addSeed(lon,lat,P[k],MAX_STEPS);
 }
 const baseCount=lines.length;
 // Focus extra seeds around the most informative structures.
 const anchors=[...new Set([...topBy(lines,'cyclone'),...topBy(lines,'rotation'),...topBy(lines,'up'),...topBy(lines,'down'),...topBy(lines,'jet')])];
 let refinedCount=0;
 for(const anchor of anchors){
  const [lon,lat,p]=anchor.seed;
  for(const level of pressureLevelsAround(p)){
   for(const r of REFINED_RADII){
    if(r===0){if(addSeed(lon,lat,level,REFINED_STEPS))refinedCount++;continue;}
    for(const ang of REFINED_ANGLES){
     const dlon=(r*Math.cos(ang))/Math.max(.35,Math.cos(lat*Math.PI/180));
     const dlat=r*Math.sin(ang);
     if(addSeed(lon+dlon,lat+dlat,level,REFINED_STEPS))refinedCount++;
    }
   }
  }
  if(counter.count>=SEED_LIMIT)break;
 }
 const keep=new Set();for(const filter of ['all','up','down','cyclone','rotation','jet'])for(const l of selectLines(lines,filter,100,0)){(l.filters??=[]).push(filter);keep.add(l);}return {lines:[...keep],seedCount:counter.count,baseCount,refinedCount};
}
export function selectLines(lines,filter,density,threshold){const limit=Math.max(1,Math.round(1400*density/100));const ranked=lines.filter(l=>(!l.filters||l.filters.includes(filter))&&(filter==='all'||(l.score[filter]>0&&l.score[filter]>=threshold))).slice();
 if(filter!=='all')ranked.sort((a,b)=>((b.score[filter]*3+b.score.vertical*.02+b.score.length*.03)-(a.score[filter]*3+a.score.vertical*.02+a.score.length*.03))||((b.score.length+b.score.vertical)-(a.score.length+a.score.vertical)));
 else ranked.sort((a,b)=>a.seed[1]-b.seed[1]||a.seed[0]-b.seed[0]||a.seed[2]-b.seed[2]);
 const out=[],bins=new Map();const dxy=1.0,dp=40;
 for(const l of ranked){const [x,y,p]=l.seed,ix=Math.floor(x/dxy),iy=Math.floor(y/dxy),ip=Math.floor(p/dp);let close=false;for(let dx=-1;dx<=1&&!close;dx++)for(let dy=-1;dy<=1&&!close;dy++)for(let dz=-1;dz<=1&&!close;dz++){const bucket=bins.get(`${ix+dx},${iy+dy},${ip+dz}`)||[];close=bucket.some(o=>Math.hypot(o.seed[0]-x,o.seed[1]-y)<dxy&&Math.abs(o.seed[2]-p)<dp);}if(close)continue;const key=`${ix},${iy},${ip}`;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(l);out.push(l);if(filter!=='all'&&out.length>=limit)break;}
 if(filter==='all'&&out.length>limit)return Array.from({length:limit},(_,i)=>out[Math.floor((i+.5)*out.length/limit)]);return out;}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)self.onmessage=e=>{try{self.postMessage({id:e.data.id,...buildLines(e.data.buf)});}catch(err){self.postMessage({id:e.data.id,error:err.message});}};
const neg=[[229,231,235],[178,244,227],[34,207,181],[0,135,124]],pos=[[229,231,235],[248,228,176],[238,179,75],[199,122,19]];
function palette(w,max=2){const p=w<0?neg:pos,t=Math.min(1,Math.abs(w)/max),x=t<.25?t*4:t<.5?1+(t-.25)*4:2+(t-.5)*2,i=Math.min(2,Math.floor(x)),f=x-i;return p[i].map((v,k)=>(v+(p[i+1][k]-v)*f)/255);}
function tubePalette(q,mode,max){if(mode==='omega')return palette(q[3],max);if(mode==='vort'){if(q[6]===null)return [.5,.5,.5];const p=q[6]<0?[[229,231,235],[154,172,239],[83,91,200],[53,37,143]]:[[229,231,235],[239,169,182],[216,58,89],[153,13,56]],v=Math.min(1,Math.abs(q[6])/max),x=v<.25?v*4:v<.5?1+(v-.25)*4:2+(v-.5)*2,i=Math.min(2,Math.floor(x));return p[i].map((a,k)=>(a+(p[i+1][k]-a)*(x-i))/255);}const p=[[.404,.910,.980],[.400,.902,.659],[.973,.882,.416],[.984,.463,.333]],v=Math.min(3,q[5]/(max/3)),i=Math.min(2,Math.floor(v));return p[i].map((a,k)=>a+(p[i+1][k]-a)*(v-i));}
export function createWindTubes(T,scene,$,loadVolume){let worker=null,seq=0,pending=new Map(),mesh=null,current=null,staged=null,gkey='';const mat=new T.ShaderMaterial({vertexColors:true,side:T.DoubleSide,uniforms:{threshold:{value:.2},signMode:{value:0},opacity:{value:1}},transparent:true,depthWrite:true,vertexShader:`attribute float seedOmega;varying vec3 vC,vN;varying float vSeed;void main(){vSeed=seedOmega;vC=color;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float threshold,signMode,opacity;varying vec3 vC,vN;varying float vSeed;void main(){if(abs(vSeed)<threshold||(signMode!=0.&&vSeed*signMode<0.)||opacity<=0.)discard;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float light=.65+.35*max(0.,dot(n,normalize(vec3(-.4,.6,1.))));gl_FragColor=vec4(vC*light,opacity);}`});
 function compute(buf){if(!worker){worker=new Worker(new URL('./wind_tubes.js?v=130',import.meta.url),{type:'module'});worker.onmessage=e=>{const p=pending.get(e.data.id);if(!p)return;pending.delete(e.data.id);e.data.error?p.reject(Error(e.data.error)):p.resolve(e.data);};worker.onerror=e=>{for(const p of pending.values())p.reject(Error(e.message||'Worker de viento no disponible'));pending.clear();worker.terminate();worker=null;};}return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});worker.postMessage({id,buf});});}
 async function load(model,t){const pack=await loadVolume(model,t),computed=await compute(pack.a);return {m:pack.m,lines:computed.lines,seedCount:computed.seedCount,baseCount:computed.baseCount,refinedCount:computed.refinedCount};}
 const geometryKey=()=>['height','tubeWidth','tubeFilter','tubeDensity','tubeThreshold','tubeColor','tubeColorMax'].map(id=>$(id).value).join(':');
 function geometry(p){const positions=[],normals=[],colors=[],seeds=[],indices=[],zscale=+$('height').value,radius=+$('tubeWidth').value/100,limit=40;const v=(x,y,z)=>new T.Vector3(x,y,z);for(const {line,seed} of selectLines(p.lines,$('tubeFilter').value,+$('tubeDensity').value,+$('tubeThreshold').value)){const middle=line.findIndex(q=>q[0]===seed[0]&&q[1]===seed[1]&&q[4]===seed[2]);const start=Math.max(0,middle-limit),end=Math.min(line.length,middle+limit+1),part=line.slice(start,end);if(part.length<2)continue;const pts=part.map(q=>v(q[0]+75,q[2]*zscale/111000,-20-q[1]));const base=positions.length/3;let normal=null;for(let i=0;i<pts.length;i++){const tangent=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(0,i-1)]).normalize();if(tangent.lengthSq()<1e-10)tangent.set(1,0,0);if(normal)normal.addScaledVector(tangent,-normal.dot(tangent));if(!normal||normal.lengthSq()<1e-8){normal=v(0,1,0);if(Math.abs(normal.dot(tangent))>.9)normal=v(1,0,0);normal.addScaledVector(tangent,-normal.dot(tangent));}normal.normalize();const binormal=tangent.clone().cross(normal).normalize(),c=tubePalette(part[i],$('tubeColor').value,+$('tubeColorMax').value),taper=Math.min(1,.65+i*.35,.12+(pts.length-1-i)*.23);for(let j=0;j<SIDES;j++){const a=2*Math.PI*j/SIDES,n=normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(binormal,Math.sin(a)),q=pts[i].clone().addScaledVector(n,radius*taper);positions.push(q.x,q.y,q.z);normals.push(n.x,n.y,n.z);colors.push(...c);seeds.push(1);}if(i>0)for(let j=0;j<SIDES;j++){const a=base+(i-1)*SIDES+j,b=base+(i-1)*SIDES+(j+1)%SIDES,c=base+i*SIDES+j,d=base+i*SIDES+(j+1)%SIDES;indices.push(a,b,c,b,d,c);}}}const g=new T.BufferGeometry();for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['seedOmega',seeds,1]])g.setAttribute(name,new T.Float32BufferAttribute(data,size));g.setIndex(indices);g.computeBoundingSphere();return g;}
 function swap(g){if(mesh){scene.remove(mesh);mesh.geometry.dispose();}mesh=new T.Mesh(g,mat);mesh.renderOrder=3;scene.add(mesh);}function clearWarm(){if(staged)staged.g.dispose();staged=null;}function warm(p){clearWarm();staged={p,k:geometryKey(),g:geometry(p)};}function show(p){if(!p){if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh=null;}current=null;clearWarm();return;}current=p;gkey=geometryKey();if(staged?.p===p&&staged.k===gkey){swap(staged.g);staged=null;}else{clearWarm();swap(geometry(p));}draw();}
 function draw(){if(!current)return;const k=geometryKey();if(k!==gkey){swap(geometry(current));gkey=k;}mat.uniforms.threshold.value=0;mat.uniforms.signMode.value=0;mat.uniforms.opacity.value=1;}
 return {load,show,draw,warm,clearWarm,diagnostics:()=>current?[`${mesh?.geometry.index.count/3||0} triángulos · ${current.lines.length} líneas retenidas · ${current.seedCount||0} semillas (${current.baseCount||0} base + ${current.refinedCount||0} enfocadas) · U,V,omega`]:[]};}
