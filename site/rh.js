import { isoSurfaceGLSL } from "./isosurface.js?v=194";
import { createPairStager } from "./texture_pair.js?v=194";
import { scalarLoader } from "./data.js?v=194";
export function createRH(T, get, scene) {
  const load = scalarLoader(get, "rh", [45, 201, 277]);
  let volume = null;
  function dispose(o) {
    if (!o) return;
    if (o.mesh) scene.remove(o.mesh);
    o.mat.dispose();
    o.a.dispose();
    if (o.b !== o.a) o.b.dispose();
    if (o.geometry) o.geometry.dispose();
  }
  function vtex(q) {
    const a = new Uint8Array(q.length * 2);
    for (let i = 0; i < q.length; i++) {
      a[2 * i] = q[i] === -32768 ? 0 : Math.round(q[i] * 0.255);
      a[2 * i + 1] = q[i] === -32768 ? 0 : 255;
    }
    const t = new T.Data3DTexture(a, 277, 201, 45);
    t.format = T.RGFormat;
    t.type = T.UnsignedByteType;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  }
  const stager = createPairStager();
  function showRH(p) {
    if (!p) {
      stager.clear();
      dispose(volume);
      volume = null;
      return;
    }
    if (volume) {
      const pair = stager.replace(volume, p.a, p.b, vtex);
      Object.assign(volume, pair);
      volume.mat.uniforms.a.value = pair.a;
      volume.mat.uniforms.b.value = pair.b;
      return;
    }
    const { a, b, ka, kb } = stager.replace(null, p.a, p.b, vtex),
      geometry = new T.BoxGeometry(138, 1, 100);
    const mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms: {
        a: { value: a },
        b: { value: b },
        blend: { value: 0 },
        threshold: { value: 0.8 },
        maxRH: { value: 1 },
        minZ: { value: 0 },
        maxZ: { value: 1 },
        rhOpacity: { value: 0.45 },
        height: { value: 1 },
        surfaceMode: { value: 0 },
        volumeSteps: { value: 128 },
        lightStride: { value: 1 },
      },
      vertexShader: `out vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader: `precision highp float;precision highp sampler3D;in vec3 world;out vec4 color;uniform sampler3D a,b;uniform float blend,threshold,maxRH,minZ,maxZ,height,rhOpacity,surfaceMode;uniform int volumeSteps,lightStride;
vec2 sampleRH(vec3 uv){if(blend<=0.)return texture(a,uv).rg;if(blend>=1.)return texture(b,uv).rg;vec2 x=texture(a,uv).rg,y=texture(b,uv).rg;return vec2(mix(x.r,y.r,blend),min(x.g,y.g));}
vec2 sampleIso(vec3 pos){
 vec3 uv=vec3((pos.x+69.)/138.,(50.-pos.z)/100.,pos.y/height);
 if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.))))return vec2(0.);
 uv=(uv*vec3(276.,200.,44.)+.5)/vec3(277.,201.,45.);
 vec2 s=sampleRH(uv);return vec2(s.r,s.g>.999?1.:0.);
}
vec3 isoColor(float rh){return rh<.5?mix(vec3(.72,.42,.15),vec3(.91,.83,.30),rh*2.):rh<.8?mix(vec3(.91,.83,.30),vec3(.10,.75,.65),(rh-.5)/.3):mix(vec3(.10,.75,.65),vec3(.38,.20,.88),(rh-.8)/.2);}
 float validRH(vec3 p,float center){vec2 s=sampleIso(p);return s.y>.5?s.x:center;}
 float rhLight(vec3 p,float v){vec3 d=vec3(.5,height/44.,.5);vec3 g=vec3(validRH(p+vec3(d.x,0.,0.),v)-validRH(p-vec3(d.x,0.,0.),v),validRH(p+vec3(0.,d.y,0.),v)-validRH(p-vec3(0.,d.y,0.),v),validRH(p+vec3(0.,0.,d.z),v)-validRH(p-vec3(0.,0.,d.z),v));float n=length(g);return n<.00001?1.:.55+.65*abs(dot(g/n,normalize(vec3(-.5,.8,.4))));}
${isoSurfaceGLSL}
void main(){vec3 lo=vec3(-69.,height*minZ,-50.),hi=vec3(69.,height*maxZ,50.);vec3 dir=normalize(world-cameraPosition);vec3 inv=1./(sign(dir)*max(abs(dir),vec3(1e-6))+vec3(1e-10));vec3 p=(lo-cameraPosition)*inv,q=(hi-cameraPosition)*inv;vec3 mn=min(p,q),mx=max(p,q);float start=max(0.,max(mn.x,max(mn.y,mn.z))),end=min(mx.x,min(mx.y,mx.z));if(end<=start)discard;
 if(surfaceMode>.5){vec4 hit=traceIso(dir,start,end,threshold,0.,true,false,rhOpacity);if(hit.a<=0.)discard;color=hit;return;}
 if(rhOpacity<=0.)discard;float stepWeight=96./float(volumeSteps);vec3 delta=dir*(end-start)/float(volumeSteps);vec3 pos=cameraPosition+dir*start+delta*.5;vec4 sum=vec4(0.);float cachedLight=1.;int lightAge=lightStride;for(int i=0;i<128;i++){if(i>=volumeSteps)break;vec3 uv=vec3((pos.x+69.)/138.,(50.-pos.z)/100.,pos.y/height);uv=(uv*vec3(276.,200.,44.)+.5)/vec3(277.,201.,45.);vec2 s=sampleRH(uv);float rh=s.r;if(s.g>.999&&rh>=threshold&&rh<=maxRH){float density=5.*rhOpacity*rhOpacity;float opacity=1.-exp(-stepWeight*.12*density*(.25+.75*clamp((rh-threshold)/max(.01,1.-threshold),0.,1.)));vec3 c=rh<.5?mix(vec3(.72,.42,.15),vec3(.91,.83,.30),rh*2.):rh<.8?mix(vec3(.91,.83,.30),vec3(.10,.75,.65),(rh-.5)/.3):mix(vec3(.10,.75,.65),vec3(.38,.20,.88),(rh-.8)/.2);if(lightAge>=lightStride){cachedLight=rhLight(pos,rh);lightAge=0;}c*=cachedLight;lightAge++;sum.rgb+=(1.-sum.a)*opacity*c;sum.a+=(1.-sum.a)*opacity;if(sum.a>.97)break;}else lightAge=lightStride;pos+=delta;}if(sum.a<.001)discard;color=vec4(sum.rgb/sum.a,sum.a);}`,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: T.BackSide,
    });
    const mesh = new T.Mesh(geometry, mat);
    mesh.userData.nimboVolume = true;
    mesh.renderOrder = 3;
    scene.add(mesh);
    volume = { a, b, ka, kb, mat, mesh, geometry };
  }

  function draw(blend, volumeSteps = 128, lightStride = 1) {
    if (volume) {
      const h = (22000 * Number(document.getElementById("height").value)) / 111000;
      volume.mesh.scale.y = h;
      volume.mesh.position.y = h / 2;
      volume.mat.uniforms.surfaceMode.value =
        document.getElementById("rhRepresentation").value === "iso" ? 1 : 0;
      volume.mat.uniforms.height.value = h;
      volume.mat.uniforms.minZ.value = Number(document.getElementById("rhBottom").value) / 22;
      volume.mat.uniforms.maxZ.value = Number(document.getElementById("rhTop").value) / 22;
      volume.mat.uniforms.maxRH.value = Number(document.getElementById("rhMax").value) / 100;
      volume.mat.uniforms.blend.value = blend;
      volume.mat.uniforms.volumeSteps.value = volumeSteps;
      volume.mat.uniforms.lightStride.value = lightStride;
      volume.mat.uniforms.threshold.value = Number(document.getElementById("rhMin").value) / 100;
      volume.mat.uniforms.rhOpacity.value =
        Number(document.getElementById("rhDensity").value) / 100;
    }
  }
  return {
    load,
    show: showRH,
    draw,
    warm: (p, r) => stager.warm(volume, p.a, p.b, vtex, r),
    clearWarm: stager.clear,
  };
}
