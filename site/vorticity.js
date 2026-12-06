import {createVolume} from './volume_scalar.js?v=124';
export const createVorticity=(T,get,scene)=>createVolume(T,get,scene,'vorticity',false);
