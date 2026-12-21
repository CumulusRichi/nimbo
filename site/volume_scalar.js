import {createPairStager} from './texture_pair.js?v=125';
import {scalarLoader} from './data.js?v=112';
export function createVolume(T,get,scene,field,iso){
 const load=scalarLoader(get,field,[45,201,277]);let o=null;
 function tex(q){const a=new Uint8Array(q.length*4);for(let i=0;i<q.length;i++){if(q[i]===-32768)continue;const u=q[i]+32768;a[4*i]=Math.round(255*Math.max(0,Math.min(1,(q[i]*.1+100)/200)));a[4*i+1]=u>>8;a[4*i+2]=u&255;a[4*i+3]=255;}const t=new T.Data3DTexture(a,277,201,45);t.format=T.RGBAFormat;t.type=T.UnsignedByteType;t.minFilter=t.magFilter=T.LinearFilter;t.unpackAlignment=1;t.needsUpdate=true;return t;}
 const stager=createPairStager();
 function show(p){if(!p){stager.clear();if(o){scene.remove(o.mesh);o.mesh.geometry.dispose();o.mat.dispose();o.a.dispose();if(o.b!==o.a)o.b.dispose();o=null;}return;}if(o){const pair=stager.replace(o,p.a,p.b,tex);Object.assign(o,pair);o.mat.uniforms.a.value=pair.a;o.mat.uniforms.b.value=pair.b;return;}const {a,b,ka,kb}=stager.replace(null,p.a,p.b,tex),mat=new T.ShaderMaterial({glslVersion:T.GLSL3,uniforms:{a:{value:a},b:{value:b},blend:{value:0},threshold:{value:iso?0:5},density:{value:.45},signMode:{value:0},height:{value:1},surfaceMode:{value:0},volumeSteps:{value:128}},vertexShader:`out vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,fragmentShader:`precision highp float;precision highp sampler3D;in vec3 world;out vec4 color;uniform sampler3D a,b;uniform float blend,threshold,density,signMode,height,surfaceMode;uniform int volumeSteps;
 vec4 samplePair(vec3 uv){if(blend<=0.)return texture(a,uv);if(blend>=1.)return texture(b,uv);vec4 x=texture(a,uv),y=texture(b,uv),s=mix(x,y,blend);s.a=min(x.a,y.a);return s;}
 vec2 sampleExact(vec3 pos){vec3 uv=vec3((pos.x+69.)/138.,(50.-pos.z)/100.,pos.y/height);uv=(uv*vec3(276.,200.,44.)+.5)/vec3(277.,201.,45.);vec4 s=samplePair(uv);float v=dot(s.gb,vec2(65280.,255.));bool ok=s.a>.999;return vec2((v-32768.)*.1,ok?1.:0.);}
 vec3 vortColor(float v){float strength=clamp(abs(v)/40.,0.,1.);vec3 mid=vec3(229.,231.,235.)/255.;vec3 low=v<0.?vec3(154.,172.,239.)/255.:vec3(239.,169.,182.)/255.;vec3 medium=v<0.?vec3(83.,91.,200.)/255.:vec3(216.,58.,89.)/255.;vec3 high=v<0.?vec3(53.,37.,143.)/255.:vec3(153.,13.,56.)/255.;return strength<.25?mix(mid,low,strength*4.):strength<.5?mix(low,medium,(strength-.25)*4.):mix(medium,high,(strength-.5)*2.);}
 float crossing(float a0,float a1,float target){if(a0==a1)return 2.;float t=(target-a0)/(a1-a0);return t>=0.&&t<=1.?t:2.;}
 float component(vec3 p,vec3 d,float center){vec2 a0=sampleExact(p-d),a1=sampleExact(p+d);return ((a1.y>.5?a1.x:center)-(a0.y>.5?a0.x:center))/(2.*length(d));}
 void main(){vec3 lo=vec3(-69.,0.,-50.),hi=vec3(69.,height,50.);vec3 dir=normalize(world-cameraPosition);vec3 inv=1./(sign(dir)*max(abs(dir),vec3(1e-6))+vec3(1e-10));vec3 p=(lo-cameraPosition)*inv,q=(hi-cameraPosition)*inv;vec3 mn=min(p,q),mx=max(p,q);float start=max(0.,max(mn.x,max(mn.y,mn.z))),end=min(mx.x,min(mx.y,mx.z));if(end<=start)discard;
 if(surfaceMode>.5){
  if(density<=0.)discard;
  // First valid crossing of +threshold or -threshold. No surfaces across missing voxels.
  vec3 stepVec=dir*(end-start)/128.,p0=cameraPosition+dir*start;
  vec2 prevSample=sampleExact(p0);
  for(int i=1;i<=128;i++){
   vec3 p1=p0+stepVec;vec2 nextSample=sampleExact(p1);
   if(prevSample.y>.5&&nextSample.y>.5){
    float tn=signMode<=0.?crossing(prevSample.x,nextSample.x,-threshold):2.;
    float tp=signMode>=0.?crossing(prevSample.x,nextSample.x,threshold):2.;
    float t=min(tn,tp);
    if(t<=1.){
     float target=tn<=tp?-threshold:threshold;
     // Direct linear crossing inside the valid bracket, checked at the hit.
     // A bounded 128-step search replaces 192 steps and four bisections.
     vec3 hit=mix(p0,p1,t);vec2 atHit=sampleExact(hit);
     if(atHit.y>.5){vec3 g=vec3(component(hit,vec3(.5,0.,0.),target),component(hit,vec3(0.,height/44.,0.),target),component(hit,vec3(0.,0.,.5),target));vec3 n=length(g)>1e-6?normalize(g):-dir;if(dot(n,dir)>0.)n=-n;float light=.63+.37*max(0.,dot(n,normalize(vec3(-.5,.8,.6))));color=vec4(vortColor(target)*light,density);return;}
    }
   }
   p0=p1;prevSample=nextSample;
  }
  discard;
 }
 if(density<=0.)discard;float stepWeight=128./float(volumeSteps);vec3 delta=dir*(end-start)/float(volumeSteps);vec3 pos=cameraPosition+dir*start+delta*.5;vec4 sum=vec4(0.);float prev=0.;bool validPrev=false;for(int i=0;i<128;i++){if(i>=volumeSteps)break;vec3 uv=(pos-lo)/(hi-lo);uv=vec3(uv.x,1.-uv.z,uv.y);uv=(uv*vec3(276.,200.,44.)+.5)/vec3(277.,201.,45.);vec4 s=samplePair(uv);float v=s.r*200.-100.;bool valid=s.a>.999;${iso?'if(valid&&validPrev&&(prev-threshold)*(v-threshold)<=0.&&prev!=v){vec3 c=mix(vec3(.17,.45,.92),vec3(.95,.28,.12),clamp((threshold+60.)/100.,0.,1.));sum=vec4(c,.8);break;}':'if(valid&&abs(v)>=threshold&&(signMode==0.||(signMode>0.&&v>0.)||(signMode<0.&&v<0.))){float opacity=1.-exp(-stepWeight*.065*mix(.1,2.2,density)*clamp(abs(v)/max(threshold,1.),1.,4.));float strength=clamp(abs(v)/40.,0.,1.);vec3 c=v<0.?(strength<.25?mix(vec3(229.,231.,235.)/255.,vec3(154.,172.,239.)/255.,strength*4.):strength<.5?mix(vec3(154.,172.,239.)/255.,vec3(83.,91.,200.)/255.,(strength-.25)*4.):mix(vec3(83.,91.,200.)/255.,vec3(53.,37.,143.)/255.,(strength-.5)*2.)):(strength<.25?mix(vec3(229.,231.,235.)/255.,vec3(239.,169.,182.)/255.,strength*4.):strength<.5?mix(vec3(239.,169.,182.)/255.,vec3(216.,58.,89.)/255.,(strength-.25)*4.):mix(vec3(216.,58.,89.)/255.,vec3(153.,13.,56.)/255.,(strength-.5)*2.));sum.rgb+=(1.-sum.a)*opacity*c;sum.a+=(1.-sum.a)*opacity;if(sum.a>.97)break;}'}prev=v;validPrev=valid;pos+=delta;}if(sum.a<.001)discard;color=vec4(${iso?'sum.rgb':'sum.rgb/sum.a'},sum.a);}`,transparent:true,depthWrite:false,depthTest:false,side:T.BackSide});const mesh=new T.Mesh(new T.BoxGeometry(138,1,100),mat);mesh.renderOrder=3;scene.add(mesh);o={a,b,ka,kb,mat,mesh};}
 function draw(blend,volumeSteps=128){if(!o)return;const h=22000*Number(document.getElementById('height').value)/111000;o.mesh.scale.y=h;o.mesh.position.y=h/2;const u=o.mat.uniforms;u.height.value=h;u.volumeSteps.value=volumeSteps;u.blend.value=blend;u.threshold.value=Number(document.getElementById(iso?'isoTemp':'vortMin').value);if(!iso){u.density.value=Number(document.getElementById('vortDensity').value)/100;u.signMode.value=Number(document.getElementById('vortSign').value);u.surfaceMode.value=document.getElementById('vortRepresentation').value==='iso'?1:0;}}
 return {load,show,draw,warm:(p,r)=>stager.warm(o,p.a,p.b,tex,r),clearWarm:stager.clear};
}
