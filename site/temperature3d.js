import {scalarLoader} from './data.js?v=120';
import {createAtmosphericVolume} from './atmospheric_volume.js?v=170';

export function createTemperature3D(T,get,scene){
 return createAtmosphericVolume(
  T,scene,
  scalarLoader(get,'temperature_volume',[45,201,277]),
  {prefix:'thermal',scale:.1,thermal:true,colorMax:50}
 );
}
