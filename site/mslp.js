import { createPairStager } from "./texture_pair.js?v=194";
import { scalarLoader } from "./data.js?v=194";
export function createMSLP(T, get, scene, floor, mask) {
  const load = scalarLoader(get, "mslp", [401, 553]);
  let pressure = null;
  const labelPool = [],
    labelTextures = new Map();
  let lastLabelTime = -Infinity,
    labelState = null;
  function dispose(o) {
    if (!o) return;
    if (o.mesh) scene.remove(o.mesh);
    o.mat.dispose();
    o.a.dispose();
    if (o.b !== o.a) o.b.dispose();
    if (o.geometry) o.geometry.dispose();
  }
  function ptex(q) {
    const a = new Float32Array(q.length * 4);
    for (let i = 0; i < q.length; i++) {
      a[4 * i] = q[i] === -32768 ? 0 : q[i] * 0.1;
      a[4 * i + 1] = q[i] === -32768 ? 0 : 1;
    }
    const t = new T.DataTexture(a, 553, 401, T.RGBAFormat, T.FloatType);
    t.needsUpdate = true;
    return t;
  }
  const stager = createPairStager();
  function showPressure(p) {
    if (p && pressure && pressure.ka === p.a && pressure.kb === p.b) {
      stager.clear();
      return;
    }
    hideLabels();
    labelState = null;
    if (!p) {
      stager.clear();
      dispose(pressure);
      pressure = null;
      return;
    }
    if (pressure) {
      const pair = stager.replace(pressure, p.a, p.b, ptex);
      Object.assign(pressure, pair, { pack: p });
      pressure.mat.uniforms.a.value = pair.a;
      pressure.mat.uniforms.b.value = pair.b;
      return;
    }
    const { a, b, ka, kb } = stager.replace(null, p.a, p.b, ptex);
    const mat = new T.ShaderMaterial({
      uniforms: {
        land: { value: mask },
        coverage: { value: 0 },
        opacity2d: { value: 0.65 },
        borders: { value: 0 },
        fill: { value: 1 },
        a: { value: a },
        b: { value: b },
        blend: { value: 0 },
      },
      vertexShader: `varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 uv0;uniform sampler2D a,b,land;uniform float coverage,opacity2d,borders,fill;uniform float blend;vec2 sampleP(sampler2D t){vec2 s=vec2(553.,401.),q=clamp(uv0,0.,1.)*(s-1.),p=min(floor(q),s-2.),f=q-p,u=(p+.5)/s,d=1./s;vec2 x=texture2D(t,u).rg,y=texture2D(t,u+vec2(d.x,0.)).rg,z=texture2D(t,u+vec2(0.,d.y)).rg,w=texture2D(t,u+d).rg;return vec2(mix(mix(x.r,y.r,f.x),mix(z.r,w.r,f.x),f.y),min(min(x.g,y.g),min(z.g,w.g)));}void main(){vec2 x=blend>=1.?sampleP(b):sampleP(a);vec2 y=blend>0.&&blend<1.?sampleP(b):x;if(min(x.g,y.g)<.5)discard;float p=mix(x.r,y.r,blend),v=clamp((p-980.)/60.,0.,1.);vec3 c=mix(vec3(.19,.35,.65),vec3(.95,.87,.63),min(v*2.,1.));c=mix(c,vec3(.65,.19,.24),max(v*2.-1.,0.));float d=abs(fract(p/2.+.5)-.5)*2.;float line=1.-smoothstep(0.,max(.08,fwidth(p)*1.1),d);vec2 lm=texture2D(land,clamp(uv0,0.,1.)).rg;float visible=coverage<.5?1.:coverage<1.5?1.-lm.r:lm.r;float edge=lm.g*borders;float l=line*visible;gl_FragColor=vec4(mix(c,vec3(.08,.12,.17),max(l,edge)),max(max(opacity2d*visible*fill,l*.85),edge*.85));}`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: T.DoubleSide,
    });
    pressure = { a, b, ka, kb, mat, mesh: null, source: null, pack: p };
  }
  // Use a sparse set of true crossings of the 2 hPa contours on the current field.
  // Same UV convention and coverage mask as the pressure shader. Labels are refreshed
  // at most ~7 times/s during playback; always use the exact blend at a refresh.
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
      ctx.strokeText(String(value), 64, 24);
      ctx.fillStyle = "#152433";
      ctx.fillText(String(value), 64, 24);
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      labelTextures.set(value, tex);
    }
    return labelTextures.get(value);
  }
  function labelAt(i, value, x, y, z) {
    let sprite = labelPool[i];
    if (!sprite) {
      sprite = new T.Sprite(
        new T.SpriteMaterial({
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
    const { a, b } = o.pack,
      nx = 553,
      ny = 401;
    const val = (i) =>
      (blend < 1 && a[i] === -32768) || (blend > 0 && b[i] === -32768)
        ? NaN
        : ((1 - blend) * a[i] + blend * b[i]) * 0.1;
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
  function draw(blend) {
    if (pressure) {
      const o = pressure,
        next =
          scene.children.find(
            (x) =>
              x !== o.mesh &&
              x.isMesh &&
              x.geometry?.attributes?.color &&
              x.geometry?.attributes?.uv,
          ) || floor;
      if (o.source !== next) {
        if (o.mesh) scene.remove(o.mesh);
        o.source = next;
        o.mesh = new T.Mesh(next.geometry, o.mat);
        o.mesh.position.copy(next.position);
        o.mesh.quaternion.copy(next.quaternion);
        o.mesh.scale.copy(next.scale);
        o.mesh.renderOrder = 1;
        scene.add(o.mesh);
      }
      o.mat.uniforms.coverage.value = Number(document.getElementById("coverage").value);
      o.mat.uniforms.opacity2d.value = Number(document.getElementById("baseOpacity").value) / 100;
      o.mat.uniforms.borders.value = 0;
      o.mat.uniforms.fill.value = +document.getElementById("pressureFill").checked;
      o.mat.uniforms.blend.value = blend;
      drawLabels(o, blend);
    }
  }
  return {
    load,
    show: showPressure,
    draw,
    warm: (p, r) => stager.warm(pressure, p.a, p.b, ptex, r),
    clearWarm: stager.clear,
  };
}
