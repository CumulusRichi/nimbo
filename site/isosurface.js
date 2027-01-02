// Shared first-hit ray marching, adapted from volume_scalar.js.
// sampleIso(pos) returns physical value and conservative validity (0/1).
// isoColor(value) returns the existing field-specific palette.
export const isoSurfaceGLSL = `
float isoCross(float a0,float a1,float target){
 if(a0==a1)return 2.;
 float t=(target-a0)/(a1-a0);return t>=0.&&t<=1.?t:2.;
}
float isoDerivative(vec3 p,vec3 d,float center){
 vec2 a0=sampleIso(p-d),a1=sampleIso(p+d);
 return ((a1.y>.5?a1.x:center)-(a0.y>.5?a0.x:center))/(2.*length(d));
}
vec4 traceIso(vec3 dir,float start,float end,float targetA,float targetB,bool useA,bool useB,float opacity){
 if(opacity<=0.)return vec4(0.);
 vec3 stepVec=dir*(end-start)/128.,p0=cameraPosition+dir*start;
 vec2 prev=sampleIso(p0);
 for(int i=1;i<=128;i++){
  vec3 p1=p0+stepVec;vec2 next=sampleIso(p1);
  if(prev.y>.5&&next.y>.5){
   float ta=useA?isoCross(prev.x,next.x,targetA):2.;
   float tb=useB?isoCross(prev.x,next.x,targetB):2.;
   float t=min(ta,tb);
   if(t<=1.){
    float target=ta<=tb?targetA:targetB;
    vec3 hit=mix(p0,p1,t);vec2 atHit=sampleIso(hit);
    if(atHit.y>.5){
     vec3 g=vec3(isoDerivative(hit,vec3(.5,0.,0.),target),isoDerivative(hit,vec3(0.,height/44.,0.),target),isoDerivative(hit,vec3(0.,0.,.5),target));
     vec3 n=length(g)>1e-6?normalize(g):-dir;
     if(dot(n,dir)>0.)n=-n;
     float light=.63+.37*max(0.,dot(n,normalize(vec3(-.5,.8,.6))));
     return vec4(isoColor(target)*light,opacity);
    }
   }
  }
  p0=p1;prev=next;
 }
 return vec4(0.);
}
`;
