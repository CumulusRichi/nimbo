import {createScalar2D} from './scalar2d.js';
export const createPWAT=(T,get,scene,floor,mask)=>createScalar2D(T,get,scene,floor,mask,'pwat',80,`return x<.5?mix(vec3(.38,.20,.10),vec3(.92,.85,.35),x*2.):mix(vec3(.92,.85,.35),vec3(.08,.48,.78),(x-.5)*2.);`);
