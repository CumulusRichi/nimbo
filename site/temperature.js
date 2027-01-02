import { createPairStager } from "./texture_pair.js?v=194";
// Shared scene, camera and forecast clock. No extra WebGL context.
export function createTemperature(THREE, get, scene, floor, mask) {
  const stager = createPairStager(),
    cache = new Map();
  let overlay = null,
    source = null,
    pack = null,
    enabled = false,
    activeDataset = null;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      land: { value: mask },
      coverage: { value: 0 },
      opacity2d: { value: 0.65 },
      borders: { value: 0 },
      fill: { value: 1 },
      a: { value: null },
      b: { value: null },
      blend: { value: 0 },
      smoothness: { value: 0.25 },
      colorGain: { value: 1 },
      relief: { value: 0 },
      isotherms: { value: 1 },
    },
    vertexShader: `varying vec2 vUv;varying vec3 vNormal;void main(){vUv=uv;vNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;varying vec3 vNormal;uniform sampler2D a,b,land;uniform float coverage,opacity2d,borders,fill;uniform float blend,smoothness,colorGain,relief,isotherms;
 vec2 bilinear(sampler2D tex,vec2 coord){vec2 size=vec2(553.,401.);vec2 q=clamp(coord,0.,1.)*(size-1.);vec2 p=min(floor(q),size-2.),f=q-p,uv=(p+.5)/size,d=1./size;vec2 x=texture2D(tex,uv).rg,y=texture2D(tex,uv+vec2(d.x,0.)).rg,z=texture2D(tex,uv+vec2(0.,d.y)).rg,w=texture2D(tex,uv+d).rg;return vec2(mix(mix(x.r,y.r,f.x),mix(z.r,w.r,f.x),f.y),min(min(x.g,y.g),min(z.g,w.g)));}
 vec2 sampleField(sampler2D tex){vec2 size=vec2(553.,401.);vec2 center=bilinear(tex,vUv);vec2 nearest=texture2D(tex,(floor(clamp(vUv,0.,1.)*(size-1.)+.5)+.5)/size).rg;if(smoothness<=.25)return mix(nearest,center,smoothness*4.);if(center.g<.5)return center;float r=(smoothness-.25)/.75*2.;vec2 d=r/(size-1.);float sum=center.r*4.,weight=4.;for(int i=0;i<4;i++){vec2 o=i==0?vec2(d.x,0.):i==1?vec2(-d.x,0.):i==2?vec2(0.,d.y):vec2(0.,-d.y);vec2 v=bilinear(tex,vUv+o);if(v.g>.5){sum+=v.r;weight+=1.;}}return vec2(mix(center.r,sum/weight,(smoothness-.25)/.75),center.g);}
 vec3 palette(float t){vec3 c[13];c[0]=vec3(0.196078,0.219608,0.584314);c[1]=vec3(0.258824,0.423529,0.690196);c[2]=vec3(0.396078,0.607843,0.784314);c[3]=vec3(0.568627,0.768627,0.870588);c[4]=vec3(0.741176,0.886275,0.933333);c[5]=vec3(0.898039,0.960784,0.933333);c[6]=vec3(1.000000,1.000000,0.745098);c[7]=vec3(0.996078,0.898039,0.592157);c[8]=vec3(0.988235,0.729412,0.454902);c[9]=vec3(0.976471,0.556863,0.321569);c[10]=vec3(0.921569,0.352941,0.227451);c[11]=vec3(0.811765,0.156863,0.152941);c[12]=vec3(0.627451,0.003922,0.145098);float x=clamp((t+20.)/5.,0.,12.);int i=min(int(floor(x)),11);return mix(c[i],c[i+1],x-float(i));}
 void main(){vec2 x=blend>=1.?sampleField(b):sampleField(a);vec2 y=blend>0.&&blend<1.?sampleField(b):x;if(min(x.g,y.g)<.5)discard;float shade=mix(1.,.65+.35*max(0.,dot(normalize(vNormal),normalize(vec3(-.5,1.,-.4)))),relief);vec2 lm=texture2D(land,clamp(vUv,0.,1.)).rg;float visible=coverage<.5?1.:coverage<1.5?1.-lm.r:lm.r;float edge=lm.g*borders;float t=mix(x.r,y.r,blend);
vec3 c=palette(colorGain==1.?t:10.+(t-10.)*colorGain)*shade;

vec2 ix=blend>=1.?bilinear(b,vUv):bilinear(a,vUv);
vec2 iy=blend>0.&&blend<1.?bilinear(b,vUv):ix;
float it=mix(ix.r,iy.r,blend);

float d=abs(fract(it/2.+.5)-.5)*2.;
float line=1.-smoothstep(0.,max(.04,fwidth(it)*.8),d);
float l=line*visible*.75*isotherms*step(.999,min(ix.g,iy.g));

gl_FragColor=vec4(
    mix(c,vec3(.08,.12,.17),max(l,edge)),
    max(max(opacity2d*visible,l*.85),edge*.85)
);}`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });
  async function dataset(model) {
    if (!cache.has(model)) {
      const promise = (async () => {
        const base = `site/assets/${model}/`;
        const m = await get(base + "meta.json?v=80", true);
        if (
          m.format_version !== 2 ||
          m.encoding !== "delta-row-u16-gzip" ||
          m.shape.slice(1).join(",") !== "401,553" ||
          m.units !== "degC" ||
          m.scale_factor !== 0.01 ||
          m.missing_value !== -32768 ||
          m.dtype !== "int16" ||
          m.byte_order !== "little" ||
          m.grid.dx !== 0.25 ||
          m.grid.dy !== 0.25 ||
          m.times.length !== m.shape[0]
        )
          throw Error("Metadatos T2m incompatibles");
        const raw = await get(base + m.binary_file + "?v=80");
        if (raw.byteLength !== m.shape[0] * 401 * 553 * 2) throw Error("Longitud T2m incorrecta");
        const v = new DataView(raw),
          values = new Int16Array(raw.byteLength / 2);
        for (let row = 0; row < m.shape[0] * 401; row++) {
          let q = 0;
          for (let x = 0; x < 553; x++) {
            const i = row * 553 + x;
            q = (q + v.getUint16(i * 2, true)) & 65535;
            values[i] = q;
          }
        }
        return { m, values };
      })();
      cache.set(model, promise);
      promise.catch(() => cache.delete(model));
    }
    return cache.get(model);
  }
  function tex(d, t) {
    const n = 401 * 553,
      arr = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const q = d.values[t * n + i];
      arr[i * 2] = q === -32768 ? 0 : q * 0.01;
      arr[i * 2 + 1] = q === -32768 ? 0 : 1;
    }
    const texture = new THREE.DataTexture(arr, 553, 401, THREE.RGFormat, THREE.FloatType);
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return texture;
  }

  const labelPool = [],
    labelTextures = new Map();
  let lastLabelTime = -Infinity,
    labelState = null,
    labelPack = null;
  function hideLabels() {
    for (const sprite of labelPool) sprite.visible = false;
  }
  function labelTexture(value) {
    if (!labelTextures.has(value)) {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 48;
      const ctx = c.getContext("2d");
      ctx.font = "bold 29px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#f1f3ed";
      ctx.lineWidth = 5;
      ctx.strokeText(String(value) + "°", 64, 24);
      ctx.fillStyle = "#152433";
      ctx.fillText(String(value) + "°", 64, 24);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      labelTextures.set(value, tex);
    }
    return labelTextures.get(value);
  }
  function labelAt(i, value, x, y, z) {
    let sprite = labelPool[i];
    if (!sprite) {
      sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          transparent: true,
          depthTest: true,
          depthWrite: false,
          sizeAttenuation: false,
        }),
      );
      sprite.renderOrder = 2;
      sprite.scale.set(0.043, 0.016, 1);
      scene.add(sprite);
      labelPool.push(sprite);
    }
    const tex = labelTexture(value);
    if (sprite.material.map !== tex) {
      sprite.material.map = tex;
      sprite.material.needsUpdate = true;
    }
    sprite.position.set(x, y + 0.22, z);
    sprite.visible = true;
  }
  function surfaceHeight(source, u, v) {
    if (source === floor) return 0;
    const g = source.geometry,
      nx = g.parameters.widthSegments + 1,
      ny = g.parameters.heightSegments + 1,
      attr = g.attributes.position;
    if (nx * ny !== attr.count) return 0;
    const x = u * (nx - 1),
      y = (1 - v) * (ny - 1),
      i = Math.min(nx - 2, Math.floor(x)),
      j = Math.min(ny - 2, Math.floor(y)),
      fx = x - i,
      fy = y - j,
      k = j * nx + i;
    const a = attr.getY(k),
      b = attr.getY(k + 1),
      c = attr.getY(k + nx),
      d = attr.getY(k + nx + 1);
    return fx + fy <= 1
      ? a + (b - a) * fx + (c - a) * fy
      : d + (c - d) * (1 - fx) + (b - d) * (1 - fy);
  }
  function drawLabels(o, blend) {
    const coverage = Number(document.getElementById("coverage").value),
      height = Number(document.getElementById("height").value),
      now = performance.now();
    const state = [o.source.uuid, coverage, height, blend].join(":");
    if (state === labelState) return;
    const staticKey = [o.source.uuid, coverage, height].join(":");
    if (
      labelState?.startsWith(staticKey + ":") &&
      blend !== 0 &&
      blend !== 1 &&
      now - lastLabelTime < 150
    )
      return;
    labelState = state;
    lastLabelTime = now;
    hideLabels();
    const nx = 553,
      ny = 401,
      n = nx * ny;
    const { d, t } = labelPack;
    const a = d.values.subarray(t * n, (t + 1) * n);
    const k = Math.min(t + 1, d.m.times.length - 1);
    const b = d.values.subarray(k * n, (k + 1) * n);
    const val = (i) =>
      (blend < 1 && a[i] === -32768) || (blend > 0 && b[i] === -32768)
        ? NaN
        : ((1 - blend) * a[i] + blend * b[i]) * 0.01;
    const im = mask.image,
      nc = im.data.length / (im.width * im.height);
    let count = 0;
    for (let y = 24; y < ny - 20; y += 65)
      for (let x = 24; x < nx - 55; x += 75) {
        for (let j = x; j < x + 52; j++) {
          const p = val(y * nx + j),
            q = val(y * nx + j + 1);
          if (!Number.isFinite(p) || !Number.isFinite(q) || p === q) continue;
          const c = Math.ceil(Math.min(p, q) / 2) * 2;
          if (c > Math.max(p, q)) continue;
          const u = (j + (c - p) / (q - p)) / (nx - 1),
            v = y / (ny - 1);
          const land =
            im.data[
              (Math.round(v * (im.height - 1)) * im.width + Math.round(u * (im.width - 1))) * nc
            ] > 127;
          if ((coverage === 1 && land) || (coverage === 2 && !land)) continue;
          // Match conservative four-corner shader mask (row y and y+1).
          if (
            !Number.isFinite(val((y + 1) * nx + j)) ||
            !Number.isFinite(val((y + 1) * nx + j + 1))
          )
            continue;
          labelAt(count++, c, -69 + 138 * u, surfaceHeight(o.source, u, v), 50 - 100 * v);
          break;
        }
      }
  }

  function hide() {
    hideLabels();
    labelState = null;
    labelPack = null;
    stager.clear();
    enabled = false;
    if (overlay) {
      scene.remove(overlay);
      overlay = null;
      source = null;
    }
    if (pack) {
      pack.a.dispose();
      if (pack.b !== pack.a) pack.b.dispose();
      pack = null;
    }
  }
  return {
    async load(model, t) {
      const d = await dataset(model);
      if (t < 0 || t >= d.m.times.length) throw Error("Plazo T2m inválido");
      return { d, t, m: d.m };
    },
    show(p) {
      if (activeDataset !== p.d) {
        hide();
        activeDataset = p.d;
      }
      pack = stager.replace(pack, p.t, Math.min(p.t + 1, p.m.times.length - 1), (k) => tex(p.d, k));
      material.uniforms.a.value = pack.a;
      material.uniforms.b.value = pack.b;
      labelPack = p;
      labelState = null;
      enabled = true;
    },
    hide,
    warm(p, r) {
      if (activeDataset === p.d)
        stager.warm(pack, p.t, Math.min(p.t + 1, p.m.times.length - 1), (k) => tex(p.d, k), r);
    },
    clearWarm: stager.clear,
    draw(blend) {
      if (!enabled) return;
      const next =
        scene.children.find(
          (o) =>
            o !== overlay &&
            o.isMesh &&
            o.geometry?.attributes?.color &&
            o.geometry?.attributes?.uv,
        ) || floor;
      if (source !== next) {
        if (overlay) scene.remove(overlay);
        source = next;
        overlay = new THREE.Mesh(source.geometry, material);
        overlay.position.copy(source.position);
        overlay.quaternion.copy(source.quaternion);
        overlay.scale.copy(source.scale);
        overlay.renderOrder = 1;
        overlay.frustumCulled = false;
        scene.add(overlay);
      }
      material.uniforms.coverage.value = Number(document.getElementById("coverage").value);
      material.uniforms.opacity2d.value =
        Number(document.getElementById("baseOpacity").value) / 100;
      material.uniforms.borders.value = 0;
      material.uniforms.blend.value = blend;
      material.uniforms.smoothness.value =
        Number(document.getElementById("tempSmooth").value) / 100;
      material.uniforms.colorGain.value =
        Number(document.getElementById("tempColorGain").value) / 100;
      material.uniforms.relief.value = source === floor ? 0 : 1;

      const contours = document.getElementById("tempContours").checked;
      material.uniforms.isotherms.value = Number(contours);

      if (contours && labelPack) {
        drawLabels({ source }, blend);
      } else {
        hideLabels();
        labelState = null;
      }
    },
  };
}
