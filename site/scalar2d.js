import { createPairStager } from "./texture_pair.js?v=194";
import { scalarLoader } from "./data.js?v=194";
export function createScalar2D(T, get, scene, floor, mask, field, max, palette, lower = 0) {
  const load = scalarLoader(get, field, [401, 553]);
  let mesh = null,
    source = null,
    pack = null;
  const mat = new T.ShaderMaterial({
    uniforms: {
      a: { value: null },
      b: { value: null },
      land: { value: mask },
      blend: { value: 0 },
      opacity: { value: 0.65 },
      coverage: { value: 0 },
      borders: { value: 0 },
      maximum: { value: max },
      lower: { value: lower },
      colorGain: { value: 1 },
      contours: { value: 0 },
      minimum: { value: 0 },
    },
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform sampler2D a,b,land;uniform float blend,opacity,coverage,borders,maximum,lower,colorGain,contours,minimum;vec3 palette(float x){${palette}}vec2 sampleGrid(sampler2D t,vec2 uv){vec2 n=vec2(553.,401.),g=clamp(uv,0.,1.)*(n-1.),i=min(floor(g),n-2.),f=g-i,p=(i+.5)/n,d=1./n;vec2 a=texture2D(t,p).rg,b=texture2D(t,p+vec2(d.x,0.)).rg,c=texture2D(t,p+vec2(0.,d.y)).rg,e=texture2D(t,p+d).rg;return vec2(mix(mix(a.r,b.r,f.x),mix(c.r,e.r,f.x),f.y),min(min(a.g,b.g),min(c.g,e.g)));}void main(){vec2 p=blend>=1.?sampleGrid(b,v):sampleGrid(a,v);vec2 q=blend>0.&&blend<1.?sampleGrid(b,v):p;if(min(p.g,q.g)<.999)discard;vec2 lm=texture2D(land,v).rg;float vis=coverage<.5?1.:coverage<1.5?1.-lm.r:lm.r;float value=mix(p.r,q.r,blend);float edge=lm.g*borders;float x=(value-lower)/(maximum-lower);vec3 c=palette(clamp(colorGain==1.?x:.5+(x-.5)*colorGain,0.,1.));float alpha=opacity*vis*step(minimum,value);${field === "precipitation" ? "alpha*=smoothstep(0.,.5,value);" : ""}float line=0.;${field === "dewpoint" ? "if(contours>.5){float d=abs(fract(value/2.+.5)-.5)*2.;line=(1.-smoothstep(0.,max(.04,fwidth(value)*.8),d))*vis*.75;}" : ""}float outline=max(edge,line);gl_FragColor=vec4(mix(c,vec3(.12,.17,.22),outline),max(alpha,outline*.85));}`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: T.DoubleSide,
  });
  function tex(q) {
    const a = new Float32Array(q.length * 2);
    for (let i = 0; i < q.length; i++) {
      a[i * 2] = q[i] === -32768 ? 0 : q[i] * 0.1;
      a[i * 2 + 1] = q[i] === -32768 ? 0 : 1;
    }
    const t = new T.DataTexture(a, 553, 401, T.RGFormat, T.FloatType);
    t.minFilter = t.magFilter = T.NearestFilter;
    t.needsUpdate = true;
    return t;
  }
  const stager = createPairStager();
  function show(p) {
    if (!p) {
      stager.clear();
      if (mesh) scene.remove(mesh);
      mesh = source = null;
      if (pack) {
        pack.a.dispose();
        if (pack.b !== pack.a) pack.b.dispose();
      }
      pack = null;
      return;
    }
    pack = stager.replace(pack, p.a, p.b, tex);
    mat.uniforms.a.value = pack.a;
    mat.uniforms.b.value = pack.b;
  }
  function draw(blend) {
    if (!pack) return;
    const next =
      scene.children.find(
        (o) =>
          o !== mesh && o.isMesh && o.geometry?.attributes?.color && o.geometry?.attributes?.uv,
      ) || floor;
    if (source !== next) {
      if (mesh) scene.remove(mesh);
      source = next;
      mesh = new T.Mesh(next.geometry, mat);
      mesh.position.copy(next.position);
      mesh.quaternion.copy(next.quaternion);
      mesh.scale.copy(next.scale);
      mesh.renderOrder = 1;
      scene.add(mesh);
    }
    const u = mat.uniforms;
    u.blend.value = blend;
    u.minimum.value = Number(document.getElementById(field + "Min")?.value ?? -32768);
    u.colorGain.value = Number(document.getElementById(field + "ColorGain")?.value ?? 100) / 100;
    u.contours.value = Number(document.getElementById(field + "Contours")?.checked ?? false);
    u.opacity.value = Number(document.getElementById("baseOpacity").value) / 100;
    u.coverage.value = Number(document.getElementById("coverage").value);
    u.borders.value = 0;
  }
  return {
    load,
    show,
    draw,
    warm: (p, r) => stager.warm(pack, p.a, p.b, tex, r),
    clearWarm: stager.clear,
  };
}
