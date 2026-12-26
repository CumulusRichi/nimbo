import { scalarLoader } from "./data.js?v=194";
import { createAtmosphericVolume } from "./atmospheric_volume.js?v=194";
export function createTemperatureAdvection(T, get, scene) {
  return createAtmosphericVolume(
    T,
    scene,
    scalarLoader(get, "temperature_advection", [45, 201, 277], 0.01),
    { prefix: "adv", scale: 0.01, colorMax: 3 },
  );
}
