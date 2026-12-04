import {createVolume} from './volume_scalar.js';
export const createVorticity=(T,get,scene)=>createVolume(T,get,scene,'vorticity',false);
