import {scalarLoader} from './data.js?v=120';
import {createAtmosphericVolume} from './atmospheric_volume.js?v=120';
export function createVorticity(T,get,scene){return createAtmosphericVolume(T,scene,scalarLoader(get,'vorticity',[45,201,277],.5),{prefix:'vort',scale:.5,colorMax:40,negLow:0x90c7ff,negHigh:0x385fc8,posLow:0xff9ea6,posHigh:0xb5163a});}
