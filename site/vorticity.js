import {createVolume} from './volume_scalar.js?v=125';
export const createVorticity=(T,get,scene)=>createVolume(T,get,scene,'vorticity',false);
