import { isoSurfaceGLSL } from "./isosurface.js?v=194";
import { createPairStager } from "./texture_pair.js?v=194";
// Signed int16 stored in two normalized bytes; linear interpolation reconstructs the signed scalar.
// Third channel is validity, sampled conservatively. No extrapolation beyond valid voxels.
export function createAtmosphericVolume(T, scene, load, config) {
  let o = null;
  const tex = (q) => {
    const a = new Uint8Array(q.length * 4);
    for (let i = 0; i < q.length; i++) {
      if (q[i] === -32768) continue;
      const u = q[i] + 32768;
      a[4 * i] = u >> 8;
      a[4 * i + 1] = u & 255;
      a[4 * i + 2] = 255;
      a[4 * i + 3] = 255;
    }
    const t = new T.Data3DTexture(a, 277, 201, 45);
    t.format = T.RGBAFormat;
    t.type = T.UnsignedByteType;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  };
  const stager = createPairStager();
  function show(p) {
    if (!p) {
      stager.clear();
      if (o) {
        scene.remove(o.mesh);
        o.mesh.geometry.dispose();
        o.mat.dispose();
        o.a.dispose();
        if (o.b !== o.a) o.b.dispose();
        o = null;
      }
      return;
    }
    const pair = stager.replace(o, p.a, p.b, tex);
    if (o) {
      Object.assign(o, pair);
      o.mat.uniforms.a.value = pair.a;
      o.mat.uniforms.b.value = pair.b;
      return;
    }
    const mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: {
        a: { value: pair.a },
        b: { value: pair.b },
        blend: { value: 0 },
        scale: { value: config.scale },
        height: { value: 1 },
        minValue: { value: 0 },
        maxValue: { value: 0 },
        density: { value: 0.45 },
        signMode: { value: 0 },
        minZ: { value: 0 },
        maxZ: { value: 1 },
        colorMax: { value: config.colorMax },
        thermal: { value: config.thermal ? 1 : 0 },
        surfaceMode: { value: 0 },
        volumeSteps: { value: 128 },
        lightStride: { value: 1 },
        isoValue: { value: 0 },
      },
      vertexShader: `out vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader: `precision highp float;precision highp sampler3D;in vec3 world;out vec4 color;uniform sampler3D a,b;uniform float blend,scale,height,minValue,maxValue,density,signMode,minZ,maxZ,colorMax,thermal,surfaceMode,isoValue;uniform int volumeSteps,lightStride;
 vec4 samplePair(vec3 uv){if(blend<=0.)return texture(a,uv);if(blend>=1.)return texture(b,uv);vec4 x=texture(a,uv),y=texture(b,uv),s=mix(x,y,blend);s.b=min(x.b,y.b);return s;}
 float decode(vec4 s){return (dot(s.rg,vec2(65280.,255.))-32768.)*scale;}
 vec3 tempColor(float v){if(v<-40.)return mix(vec3(.28,.15,.56),vec3(.22,.48,.83),clamp((v+90.)/50.,0.,1.));if(v<0.)return mix(vec3(.22,.48,.83),vec3(.65,.88,.95),(v+40.)/40.);if(v<20.)return mix(vec3(.65,.88,.95),vec3(.98,.87,.49),v/20.);return mix(vec3(.98,.87,.49),vec3(.72,.08,.20),clamp((v-20.)/30.,0.,1.));}
 vec2 sampleIso(vec3 pos){
  vec3 uv=vec3((pos.x+69.)/138.,(50.-pos.z)/100.,pos.y/height);
  if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.))))return vec2(0.);
  uv=(uv*vec3(276.,200.,44.)+.5)/vec3(277.,201.,45.);
  vec4 s=samplePair(uv);return vec2(decode(s),s.b>.999?1.:0.);
 }
 vec3 isoColor(float v){float strength=clamp(abs(v)/colorMax,0.,1.);return thermal>.5?tempColor(v):v<0.?mix(vec3(.57,.84,.98),vec3(.13,.15,.67),strength):mix(vec3(.99,.82,.47),vec3(.73,.10,.19),strength);}
 float validTemp(vec3 p,float center){vec2 s=sampleIso(p);return s.y>.5?s.x:center;}
 float thermalLight(vec3 p,float v){vec3 d=vec3(.5,height/44.,.5);vec3 g=vec3(validTemp(p+vec3(d.x,0.,0.),v)-validTemp(p-vec3(d.x,0.,0.),v),validTemp(p+vec3(0.,d.y,0.),v)-validTemp(p-vec3(0.,d.y,0.),v),validTemp(p+vec3(0.,0.,d.z),v)-validTemp(p-vec3(0.,0.,d.z),v));float n=length(g);return n<.001?1.:.55+.65*abs(dot(g/n,normalize(vec3(-.5,.8,.4))));}
 ${isoSurfaceGLSL}
 void main(){if(density<=0.)discard;vec3 lo=vec3(-69.,height*minZ,-50.),hi=vec3(69.,height*maxZ,50.),dir=normalize(world-cameraPosition);vec3 inv=1./(sign(dir)*max(abs(dir),vec3(1e-6))+vec3(1e-10));vec3 p=(lo-cameraPosition)*inv,q=(hi-cameraPosition)*inv,mn=min(p,q),mx=max(p,q);float start=max(0.,max(mn.x,max(mn.y,mn.z))),end=min(mx.x,min(mx.y,mx.z));if(end<=start)discard;
 if(surfaceMode>.5){
  vec4 hit=thermal>.5?traceIso(dir,start,end,isoValue,0.,true,false,density):traceIso(dir,start,end,-minValue,minValue,signMode<=0.,signMode>=0.,density);
  if(hit.a<=0.)discard;color=hit;return;
 }
 float stepWeight=128./float(volumeSteps);vec3 delta=dir*(end-start)/float(volumeSteps),pos=cameraPosition+dir*start+delta*.5;vec4 sum=vec4(0.);float cachedLight=1.,lightValue=0.;int lightAge=lightStride;for(int i=0;i<128;i++){if(i>=volumeSteps)break;vec3 uv=vec3((pos.x+69.)/138.,(50.-pos.z)/100.,pos.y/height);uv=(uv*vec3(276.,200.,44.)+.5)/vec3(277.,201.,45.);vec4 s=samplePair(uv);float v=decode(s);bool valid=s.b>.999;bool selected=thermal>.5?(v>=minValue&&v<=maxValue):(abs(v)>=minValue&&abs(v)>0.&&(signMode==0.||v*signMode>0.));if(valid&&selected){float strength=clamp(abs(v)/colorMax,0.,1.);vec3 c=thermal>.5?tempColor(v):${config.prefix === "omega" ? "v<0.?(strength<.25?mix(vec3(229.,231.,235.)/255.,vec3(178.,244.,227.)/255.,strength*4.):strength<.5?mix(vec3(178.,244.,227.)/255.,vec3(34.,207.,181.)/255.,(strength-.25)*4.):mix(vec3(34.,207.,181.)/255.,vec3(0.,135.,124.)/255.,(strength-.5)*2.)):(strength<.25?mix(vec3(229.,231.,235.)/255.,vec3(248.,228.,176.)/255.,strength*4.):strength<.5?mix(vec3(248.,228.,176.)/255.,vec3(238.,179.,75.)/255.,(strength-.25)*4.):mix(vec3(238.,179.,75.)/255.,vec3(199.,122.,19.)/255.,(strength-.5)*2.))" : "v<0.?mix(vec3(.57,.84,.98),vec3(.13,.15,.67),strength):mix(vec3(.99,.82,.47),vec3(.73,.10,.19),strength)"};float alpha=1.-exp(-stepWeight*(thermal>.5?.35*density*density:${config.prefix === "omega" ? "0.60*density*density*mix(.25,1.,strength)" : "0.075*density*mix(.4,2.,strength)"}));${config.prefix === "omega" || config.thermal ? "if(lightAge>=lightStride||v*lightValue<0.){cachedLight=thermalLight(pos,v);lightAge=0;lightValue=v;}c*=cachedLight;lightAge++;" : "if(thermal>.5)c*=thermalLight(pos,v);"}sum.rgb+=(1.-sum.a)*alpha*c;sum.a+=(1.-sum.a)*alpha;if(sum.a>.97)break;}${config.prefix === "omega" || config.thermal ? "else lightAge=lightStride;" : ""}pos+=delta;}if(sum.a<.001)discard;color=vec4(sum.rgb/sum.a,sum.a);}`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: T.BackSide,
    });
    const mesh = new T.Mesh(new T.BoxGeometry(138, 1, 100), mat);
    mesh.userData.nimboVolume = true;
    mesh.renderOrder = 3;
    scene.add(mesh);
    o = { ...pair, mat, mesh };
  }
  function draw(blend, volumeSteps = 128, lightStride = 1) {
    if (!o) return;
    const $ = (id) => document.getElementById(id),
      u = o.mat.uniforms,
      h = (22000 * Number($("height").value)) / 111000;
    const f = config.prefix;
    u.surfaceMode.value = $(f + "Representation")?.value === "iso" ? 1 : 0;
    u.isoValue.value = config.thermal ? Number($("thermalIso").value) : 0;
    u.height.value = h;
    u.volumeSteps.value = volumeSteps;
    u.lightStride.value = lightStride;
    u.blend.value = blend;
    u.minValue.value = Number($(f + "Min").value);
    u.maxValue.value = config.thermal ? Number($(f + "Max").value) : 0;
    u.density.value = Number($(f + "Density").value) / 100;
    u.signMode.value = config.thermal ? 0 : Number($(f + "Sign").value);
    u.minZ.value = config.thermal ? Number($("thermalBottom").value) / 22 : 0;
    u.maxZ.value = config.thermal ? Number($("thermalTop").value) / 22 : 1;
    o.mesh.scale.y = h * (u.maxZ.value - u.minZ.value);
    o.mesh.position.y = (h * (u.maxZ.value + u.minZ.value)) / 2;
  }
  return {
    load,
    show,
    draw,
    warm: (p, r) => stager.warm(o, p.a, p.b, tex, r),
    clearWarm: stager.clear,
  };
}
