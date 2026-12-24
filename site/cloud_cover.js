import { scalarLoader } from "./data.js?v=194";
import { createPairStager } from "./texture_pair.js?v=194";

// Total column cloud cover. The displaced surface is a graphical glyph, NOT
// a cloud base, top, thickness, or a reconstruction of vertical cloud fraction.
export function createCloudCover(T, get, scene, floor) {
  const readField = scalarLoader(get, "cloud_cover", [401, 553]);
  let referenceMax = 0;
  async function load(model, t) {
    const [p, m] = await Promise.all([
      readField(model, t),
      get("site/assets/terrain/010deg/meta.json", true).catch(() => null),
    ]);
    if (Number.isFinite(m?.maximum)) referenceMax = m.maximum;
    return p;
  }
  // Keep the cloud mesh out of scene.children so base overlays cannot mistake it for terrain.
  const group = new T.Group();
  scene.add(group);
  let pair = null,
    mesh = null,
    source = null,
    plane = null,
    maxGeometry = null,
    maxVersion = -1,
    maxHeight = 0;
  const tex = (q) => {
    const a = new Uint8Array(q.length * 2);
    for (let i = 0; i < q.length; i++) {
      if (q[i] === -32768) continue;
      a[i * 2] = Math.round(Math.max(0, Math.min(1000, q[i])) * 0.255);
      a[i * 2 + 1] = 255;
    }
    const t = new T.DataTexture(a, 553, 401, T.RGFormat, T.UnsignedByteType);
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  // Use exactly the same spatial coordinates and validity in both shaders.
  const sample = `
 uniform sampler2D a,b;uniform float blend;
 vec2 texUV(vec2 ll){return (clamp(ll,0.,1.)*vec2(552.,400.)+.5)/vec2(553.,401.);}
 vec2 field(vec2 uv){
  if(blend<=0.)return texture2D(a,uv).rg;
  if(blend>=1.)return texture2D(b,uv).rg;
  vec2 x=texture2D(a,uv).rg,y=texture2D(b,uv).rg;
  return vec2(mix(x.r,y.r,blend),min(x.g,y.g));
 }`;
  const mat = new T.ShaderMaterial({
    uniforms: {
      a: { value: null },
      b: { value: null },
      blend: { value: 0 },
      minimum: { value: 0.2 },
      opacity: { value: 0.75 },
      relief: { value: 0 },
      lift: { value: 0 },
      ceiling: { value: 0 },
    },
    vertexShader: `
   precision highp float;
   varying vec2 ll;varying vec3 worldPos;uniform float relief,lift,ceiling;
   ${sample}
   void main(){
    vec3 w=(modelMatrix*vec4(position,1.)).xyz;
    ll=vec2((w.x+69.)/138.,(50.-w.z)/100.);
    if(lift>0.){
     vec2 s=field(texUV(ll));
     float fraction=lift;
     // Keep cloud-shaped relief even at 100%; strongest cover reaches the ceiling.
     if(s.g>.999)fraction=lift*mix(.65,1.,smoothstep(0.,1.,s.r));
     w.y=mix(w.y,ceiling,fraction);
    }
    worldPos=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
   }`,
    fragmentShader: `
   precision highp float;
   varying vec2 ll;varying vec3 worldPos;
   uniform float minimum,opacity,relief;
   ${sample}
   float neighbor(vec2 uv,float fallback){vec2 s=field(uv);return s.g>.999?s.r:fallback;}
   void main(){
    vec2 uv=texUV(ll),s=field(uv);float c=s.r;
    if(s.g<.999||c<minimum||c<=0.)discard;
    // The geometric normal describes only the graphical surface. Local
    // gradients supply detail finer than the relief mesh, without noise.
    vec3 n=normalize(cross(dFdx(worldPos),dFdy(worldPos)));
    if(n.y<0.)n=-n;
    vec2 d=1./vec2(553.,401.);
    float e=neighbor(uv+vec2(d.x,0.),c),w=neighbor(uv-vec2(d.x,0.),c);
    float north=neighbor(uv+vec2(0.,d.y),c),south=neighbor(uv-vec2(0.,d.y),c);
    vec3 detail=normalize(vec3(-3.5*(e-w),1.,3.5*(north-south)));
    vec3 normal=relief>0.?normalize(mix(n,detail,.30)):detail;
    float light=dot(normal,normalize(vec3(-.55,.78,-.42)));
    float shade=clamp(.74+.30*light,.47,1.);
    // Achromatic shading. Coverage, not lighting, controls opacity.
    float grey=mix(.79,1.,sqrt(c))*shade;
    float edge=smoothstep(0.,.045,c-minimum);
    float alpha=c*opacity*edge;
    if(alpha<.001)discard;
    gl_FragColor=vec4(vec3(grey),alpha);
   }`,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const stager = createPairStager();
  function show(p) {
    if (!p) {
      stager.clear();
      if (mesh) group.remove(mesh);
      mesh = source = null;
      if (pair) {
        pair.a.dispose();
        if (pair.b !== pair.a) pair.b.dispose();
        pair = null;
      }
      mat.uniforms.a.value = mat.uniforms.b.value = null;
      return;
    }
    pair = stager.replace(pair, p.a, p.b, tex);
    mat.uniforms.a.value = pair.a;
    mat.uniforms.b.value = pair.b;
  }
  function draw(blend) {
    if (!pair) return;
    const $ = (id) => document.getElementById(id),
      lift = Number($("cloudElevation").value);
    const terrain =
      scene.children.find(
        (o) =>
          o !== mesh &&
          o.isMesh &&
          o.material?.isMeshLambertMaterial &&
          o.geometry?.attributes?.color &&
          o.geometry?.attributes?.uv,
      ) || floor;
    if (terrain === floor && !plane) {
      plane = new T.PlaneGeometry(138, 100, 276, 200);
      plane.rotateX(-Math.PI / 2);
    }
    const next = terrain === floor ? plane : terrain.geometry;
    if (source !== next) {
      if (mesh) group.remove(mesh);
      source = next;
      mesh = new T.Mesh(next, mat);
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    if (terrain === floor) {
      mesh.position.set(0, 0, 0);
      mesh.quaternion.identity();
      mesh.scale.set(1, 1, 1);
    } else {
      mesh.position.copy(terrain.position);
      mesh.quaternion.copy(terrain.quaternion);
      mesh.scale.copy(terrain.scale);
    }
    const pos = next.attributes.position;
    if (maxGeometry !== next || maxVersion !== pos.version) {
      maxGeometry = next;
      maxVersion = pos.version;
      maxHeight = 0;
      if (terrain !== floor)
        for (let i = 0; i < pos.count; i++) maxHeight = Math.max(maxHeight, pos.getY(i));
    }
    const u = mat.uniforms;
    u.blend.value = blend;
    u.minimum.value = Number($("cloudMin").value) / 100;
    u.opacity.value = Number($("cloudOpacity").value) / 100;
    u.lift.value = lift / 100;
    u.ceiling.value =
      terrain === floor ? (referenceMax * Number($("height").value)) / 111000 : maxHeight;
    u.relief.value = lift > 0 && u.ceiling.value > 0 ? 1 : 0;
  }
  return {
    load,
    show,
    draw,
    warm: (p, r) => stager.warm(pair, p.a, p.b, tex, r),
    clearWarm: stager.clear,
  };
}
