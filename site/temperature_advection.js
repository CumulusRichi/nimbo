import {scalarLoader} from './data.js?v=120';
import {createAtmosphericVolume} from './atmospheric_volume.js?v=139';
export function createTemperatureAdvection(T,get,scene){return createAtmosphericVolume(T,scene,scalarLoader(get,'temperature_advection',[45,201,277],.01),{prefix:'adv',scale:.01,colorMax:3});}
