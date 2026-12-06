import {scalarLoader} from './data.js?v=120';
import {replacePair} from './texture_pair.js?v=117';

export function createCloudCover(T,get,scene,floor){
 const load=scalarLoader(get,'cloud_cover',[401,553]);
 let pair=null,mesh=null,source=null;
 const plane=new T.PlaneGeometry(138,100);plane.rotateX(-Math.PI/2);
 const tex=q=>{const a=new Uint8Array(q.length*2);for(let i=0;i<q.length;i++){if(q[i]===-32768)continue;a[i*2]=Math.round(q[i]*.255);a[i*2+1]=255;}const t=new T.DataTexture(a,553,401,T.RGFormat,T.UnsignedByteType);t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;return t;};
 const mat=new T.ShaderMaterial({uniforms:{a:{value:null},b:{value:null},blend:{value:0},minimum:{value:.2},opacity:{value:.75}},vertexShader:`varying vec2 ll;void main(){vec3 w=(modelMatrix*vec4(position,1.)).xyz;ll=vec2((w.x+69.)/138.,(50.-w.z)/100.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`
 precision highp float;
 varying vec2 ll;uniform sampler2D a,b;uniform float blend,minimum,opacity;
 vec2 field(vec2 uv){vec2 x=texture2D(a,uv).rg,y=texture2D(b,uv).rg;return vec2(mix(x.r,y.r,blend),min(blend>=1.?1.:x.g,blend<=0.?1.:y.g));}
 float neighbor(vec2 uv,float fallback){vec2 s=field(uv);return s.g>.999?s.r:fallback;}
 void main(){
 vec2 uv=(ll*vec2(552.,400.)+.5)/vec2(553.,401.);vec2 s=field(uv);float c=s.r;
 if(s.g<.999||c<minimum||c<=0.)discard;
 vec2 d=1./vec2(553.,401.);
 float e=neighbor(uv+vec2(d.x,0.),c),w=neighbor(uv-vec2(d.x,0.),c),n=neighbor(uv+vec2(0.,d.y),c),south=neighbor(uv-vec2(0.,d.y),c);
 vec3 normal=normalize(vec3(-5.*(e-w),-5.*(n-south),1.));
 float light=dot(normal,normalize(vec3(-.55,.65,.75)));
 float shade=clamp(.65+.43*light,.48,1.);
 vec3 color=mix(vec3(.62,.67,.74),vec3(.99,1.,1.),sqrt(c))*shade;
 float edge=smoothstep(0.,.045,c-minimum);
 float alpha=c*opacity*edge;
 if(alpha<.001)discard;
 gl_FragColor=vec4(color,alpha);
 }`,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 function show(p){if(!p){if(mesh)scene.remove(mesh);mesh=source=null;if(pair){pair.a.dispose();if(pair.b!==pair.a)pair.b.dispose();pair=null;}return;}pair=replacePair(pair,p.a,p.b,tex);mat.uniforms.a.value=pair.a;mat.uniforms.b.value=pair.b;}
 function draw(blend){if(!pair)return;const $=id=>document.getElementById(id),lift=Number($('cloudElevation').value),terrain=scene.children.find(o=>o!==mesh&&o.isMesh&&o.geometry?.attributes?.color&&o.geometry?.attributes?.uv)||floor;const next=lift>0?plane:terrain.geometry;if(source!==next){if(mesh)scene.remove(mesh);source=next;mesh=new T.Mesh(next,mat);mesh.renderOrder=2;scene.add(mesh);}if(lift>0){mesh.rotation.set(0,0,0);mesh.position.set(0,8500*Number($('height').value)/111000+lift*.08,0);}else{mesh.position.copy(terrain.position);mesh.quaternion.copy(terrain.quaternion);mesh.scale.copy(terrain.scale);}mat.uniforms.blend.value=blend;mat.uniforms.minimum.value=Number($('cloudMin').value)/100;mat.uniforms.opacity.value=Number($('cloudOpacity').value)/100;}
 return {load,show,draw};
}
