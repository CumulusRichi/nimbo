// Decorative ocean only. No wave or current observations, no geometry displacement.
export function createOcean(T,scene,floor,mask){
 const material=new T.ShaderMaterial({uniforms:{land:{value:mask},time:{value:0}},vertexShader:`varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 uv0;uniform sampler2D land;uniform float time;void main(){vec2 lm=texture2D(land,uv0).rg;if(lm.r>.5||lm.g>.25)discard;vec2 p=uv0*vec2(138.,100.);float a=sin(dot(p,vec2(12.,7.))+time*.8);float b=sin(dot(p,vec2(-7.,16.))-time*.53);float c=sin(dot(p,vec2(22.,-9.))+time*.32);float wave=.5+.5*(a*.45+b*.35+c*.2);vec3 col=mix(vec3(.07,.16,.24),vec3(.16,.32,.41),wave);gl_FragColor=vec4(col,.26);}`,transparent:true,depthWrite:false,depthTest:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:T.DoubleSide});
 const mesh=new T.Mesh(floor.geometry,material);mesh.quaternion.copy(floor.quaternion);mesh.position.copy(floor.position);mesh.position.y+=.002;mesh.renderOrder=0;scene.add(mesh);
 let last=-Infinity;
 return {draw(now,enabled){mesh.visible=enabled;if(enabled&&now-last>=50){last=now;material.uniforms.time.value=now/1000;}}};
}
