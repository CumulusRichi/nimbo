import {createVolume} from './volume_scalar.js';
export const createTemperature3D=(T,get,scene)=>createVolume(T,get,scene,'temperature3d',true);
