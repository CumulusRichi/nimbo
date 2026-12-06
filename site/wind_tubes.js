// Instantaneous streamtubes on pressure coordinates. Radius is graphical only.
// Existing decoded int16 wind packs, no additional downloads.
const NX=277,NY=201,N=NX*NY, P=[1000,925,850,700,600,500,400,300,250,200,150,100,50];
const MISSING=-32768, SCALES=[.1,.1,1,.001], BUDGET=240, SEGMENTS=36, SIDES=7;
function plane(data,offset,nc,lon,lat){
 const x=(lon+144)*2,y=(lat+70)*2;if(x<0||y<0||x>276||y>200)return null;
 const i=Math.min(275,Math.floor(x)),j=Math.min(199,Math.floor(y)),fx=x-i,fy=y-j;
 const ids=[j*NX+i,j*NX+i+1,(j+1)*NX+i,(j+1)*NX+i+1],w=[(1-fx)*(1-fy),fx*(1-fy),(1-fx)*fy,fx*fy],v=[0,0,0,0];
 for(let c=0;c<nc;c++){let sum=0;for(let k=0;k<4;k++){const q=data[offset+c*N+ids[k]];if(q===MISSING)return null;sum+=q*w[k];}v[c]=sum*SCALES[c];}return v;
}
function sampler(pack,vol,level){const data=new Int16Array(pack.a),volume=vol&&level!=='10m'?new Int16Array(vol.a):null;
 return (lon,lat,p)=>{if(!volume)return plane(data,0,level==='10m'?2:3,lon,lat);if(p>1000||p<50)return null;
 for(let k=0;k<P.length;k++){if(Math.abs(p-P[k])<1e-7)return plane(volume,k*4*N,4,lon,lat);if(k+1<P.length&&p<P[k]&&p>P[k+1]){const a=plane(volume,k*4*N,4,lon,lat),b=plane(volume,(k+1)*4*N,4,lon,lat);if(!a||!b)return null;const f=(P[k]-p)/(P[k]-P[k+1]);return a.map((v,i)=>v+(b[i]-v)*f);}}return null;};
}
function speed(v){return Math.hypot(v[0],v[1]);}
function velocity(v,lat,vertical){return [v[0]/(111000*Math.max(.25,Math.cos(lat*Math.PI/180))),v[1]/111000,vertical?v[3]/100:0];}
function advance(p,v,dt,vertical){const d=velocity(v,p[1],vertical);return p.map((x,i)=>x+d[i]*dt);}
function trace(sample,seed,vertical,threshold,length){
 const initial=sample(...seed);if(!initial||speed(initial)<Math.max(1,threshold))return null;
 // Spatial step based on local horizontal speed, midpoint integration in lon/lat/hPa.
 function side(sign){let p=seed.slice(),v=initial;const out=[];for(let k=0;k<length;k++){
  const dt=sign*Math.min(1800,35000/Math.max(1,speed(v)));const mid=advance(p,v,dt/2,vertical),m=sample(...mid);if(!m||speed(m)<Math.max(1,threshold))break;
  const next=advance(p,m,dt,vertical),q=sample(...next);if(!q||speed(q)<Math.max(1,threshold))break;
  if(Math.hypot(next[0]-p[0],next[1]-p[1])<1e-6&&Math.abs(next[2]-p[2])<1e-5)break;
  out.push([next[0],next[1],q[2],speed(q)]);p=next;v=q;
 }return out;}
 const line=[...side(-1).reverse(),[seed[0],seed[1],initial[2],speed(initial)],...side(1)];return line.length>=5?line:null;
}
export function buildLines(wp,threshold,length=18){
 const lines=[],levels=wp.levels,per=Math.max(1,Math.floor(BUDGET/Math.max(1,levels.length)));
 for(let k=0;k<levels.length;k++){
  const level=levels[k],sample=sampler(wp.packs[k],wp.vol,level),vertical=!!wp.vol&&level!=='10m',p=level==='10m'?1000:Number(level);
  // Stratified deterministic seeds, staggered between levels. More candidates
  // than budget so that stronger thresholds can still find suitable regions.
  const nx=32,ny=23,candidates=[];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const lon=-144+(i+.25+((j*7+k*3)%11)/22)*138/nx,lat=-70+(j+.25+((i*5+k*7)%11)/22)*100/ny;
   const v=sample(lon,lat,p);if(v&&speed(v)>=Math.max(1,threshold))candidates.push([lon,lat,p]);
  }
  let count=0;const used=new Set(),slots=Math.min(candidates.length,per);for(let i=0;i<slots*3&&count<per;i++){
   // First pass spreads seeds over the entire valid region; subsequent passes
   // fill gaps when a streamline terminates too early.
   const phase=[.5,.15,.85][Math.floor(i/slots)],idx=Math.floor((i%slots+phase)*candidates.length/slots);if(used.has(idx))continue;used.add(idx);const seed=candidates[idx];
   const line=trace(sample,seed,vertical,threshold,Math.min(SEGMENTS,Math.max(4,length)));if(line){lines.push({line,surface:level==='10m'});count++;}
  }
 }return lines;
}
const PALETTE=[[.404,.910,.980],[.400,.902,.659],[.973,.882,.416],[.984,.463,.333]];
function palette(speed){const v=Math.max(0,Math.min(3,speed/20)),i=Math.min(2,Math.floor(v)),f=v-i;return PALETTE[i].map((x,k)=>x+(PALETTE[i+1][k]-x)*f);}
export function createWindTubes(T,scene,$){
 let mesh=null,pack=null,lines=[],settingsKey='',geomKey='',staged=null;
 const mat=new T.ShaderMaterial({vertexColors:true,side:T.DoubleSide,vertexShader:`varying vec3 vC,vN;void main(){vC=color;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec3 vC,vN;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float light=.55+.45*max(0.,dot(n,normalize(vec3(-.4,.6,1.))));gl_FragColor=vec4(vC*light,1.);}`});
 const settings=()=>({threshold:+$('windMin').value,length:+$('tubeLength').value});
 const key=s=>JSON.stringify(s);
 function makeGeometry(data){
  const zscale=+$('height').value,radius=+$('tubeWidth').value/100,positions=[],normals=[],colors=[],indices=[];
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  for(const {line,surface} of data){const pts=line.map(p=>v(p[0]+75,surface?.09:Math.max(.07,p[2]*zscale/111000),-20-p[1]));let base=positions.length/3,normal=null;
   for(let i=0;i<pts.length;i++){
    const tangent=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(0,i-1)]).normalize();if(tangent.lengthSq()<1e-10)tangent.set(1,0,0);
    // Parallel transport frame prevents arbitrary flips between tube rings.
    if(normal)normal.addScaledVector(tangent,-normal.dot(tangent));
    if(!normal||normal.lengthSq()<1e-8){normal=v(0,1,0);if(Math.abs(normal.dot(tangent))>.9)normal=v(1,0,0);normal.addScaledVector(tangent,-normal.dot(tangent));}normal.normalize();const binormal=tangent.clone().cross(normal).normalize();
    const taper=Math.min(1,.35+i*.35,.18+(pts.length-1-i)*.4),c=palette(line[i][3]);
    for(let j=0;j<SIDES;j++){const a=2*Math.PI*j/SIDES,n=normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(binormal,Math.sin(a)),p=pts[i].clone().addScaledVector(n,radius*taper);positions.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);colors.push(...c);}
    if(i>0)for(let j=0;j<SIDES;j++){const a=base+(i-1)*SIDES+j,b=base+(i-1)*SIDES+(j+1)%SIDES,c=base+i*SIDES+j,d=base+i*SIDES+(j+1)%SIDES;indices.push(a,b,c,b,d,c);}
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeBoundingSphere();return g;
 }
 function swap(g){if(mesh){scene.remove(mesh);mesh.geometry.dispose();}mesh=new T.Mesh(g,mat);mesh.renderOrder=3;scene.add(mesh);}
 const geometryKey=k=>k+':'+$('height').value+':'+$('tubeWidth').value;
 function clearWarm(){if(staged?.g)staged.g.dispose();staged=null;}
 function stage(wp){clearWarm();const s=settings(),k=key(s),data=buildLines(wp,s.threshold,s.length);staged={wp,k,lines:data,gk:geometryKey(k),g:makeGeometry(data)};}
 function show(wp){pack=wp;const s=settings();settingsKey=key(s);geomKey='';if(staged?.wp===wp&&staged.k===settingsKey){lines=staged.lines;if(staged.gk===geometryKey(settingsKey)){swap(staged.g);geomKey=staged.gk;staged.g=null;}}else lines=buildLines(wp,s.threshold,s.length);clearWarm();draw();}
 function draw(){if(!pack)return;const s=settings(),k=key(s);if(k!==settingsKey){lines=buildLines(pack,s.threshold,s.length);settingsKey=k;geomKey='';}const gk=geometryKey(k);if(gk!==geomKey){swap(makeGeometry(lines));geomKey=gk;}}
 function clear(){if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh=null;}pack=null;lines=[];settingsKey=geomKey='';clearWarm();}
 return {show,draw,clear,stage,clearWarm,diagnostics:()=>pack?[`${lines.length} tubos de corriente · ${mesh?.geometry.index.count/3||0} triángulos`]:[]};
}
