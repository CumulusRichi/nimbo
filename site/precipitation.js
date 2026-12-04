import {createScalar2D} from './scalar2d.js';
export const createPrecipitation=(T,get,scene,floor,mask)=>createScalar2D(T,get,scene,floor,mask,'precipitation',600,`vec3 a=vec3(.10,.25,.55),b=vec3(.15,.72,.65),c=vec3(.96,.86,.24),d=vec3(.85,.22,.18),e=vec3(.65,.15,.75);return x<.083333?mix(a,b,x*12.):x<.25?mix(b,c,(x-.083333)*6.):x<.5?mix(c,d,(x-.25)*4.):mix(d,e,(x-.5)*2.);`);
