// Reduced-resolution pass for the active volume only.
export function createVolumeRenderer(T, renderer, scene, camera) {
  const pass = new T.Scene(),
    size = new T.Vector2(),
    clear = new T.Color();
  const proxy = new T.Mesh();
  proxy.matrixAutoUpdate = false;
  proxy.frustumCulled = false;
  pass.add(proxy);
  let target = null,
    failed = false,
    passCalls = 0;

  const composite = new T.ShaderMaterial({
    uniforms: { image: { value: null } },
    vertexShader: `varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 uv0;uniform sampler2D image;void main(){gl_FragColor=texture2D(image,uv0);}`,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });

  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), composite);
  quad.frustumCulled = false;
  quad.visible = false;
  quad.renderOrder = 3;
  scene.add(quad);

  function render(scale) {
    passCalls = 0;
    const source =
      scale < 1 && !failed ? scene.children.find((o) => o.visible && o.userData.nimboVolume) : null;

    if (!source) {
      renderer.render(scene, camera);
      return 1;
    }

    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, Math.round(size.x * scale)),
      h = Math.max(1, Math.round(size.y * scale));
    const oldTarget = renderer.getRenderTarget(),
      oldAlpha = renderer.getClearAlpha(),
      oldAuto = renderer.autoClear;
    renderer.getClearColor(clear);

    try {
      if (!target)
        target = new T.WebGLRenderTarget(w, h, {
          minFilter: T.LinearFilter,
          magFilter: T.LinearFilter,
          depthBuffer: false,
          stencilBuffer: false,
        });
      else if (target.width !== w || target.height !== h) target.setSize(w, h);

      source.updateMatrixWorld(true);
      proxy.geometry = source.geometry;
      proxy.material = source.material;
      proxy.matrix.copy(source.matrixWorld);
      proxy.matrixWorldNeedsUpdate = true;

      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.autoClear = true;
      renderer.render(pass, camera);
      if (renderer.info?.autoReset) passCalls = renderer.info.render.calls;
    } catch (e) {
      failed = true;
      console.warn("Render volumétrico reducido no disponible:", e);
    } finally {
      renderer.setRenderTarget(oldTarget);
      renderer.setClearColor(clear, oldAlpha);
      renderer.autoClear = oldAuto;
    }

    if (failed) {
      renderer.render(scene, camera);
      return 1;
    }

    composite.uniforms.image.value = target.texture;
    quad.position.copy(source.position);
    quad.visible = true;
    source.visible = false;

    try {
      renderer.render(scene, camera);
    } finally {
      source.visible = true;
      quad.visible = false;
    }

    return scale;
  }

  return { render, extraCalls: () => passCalls };
}
