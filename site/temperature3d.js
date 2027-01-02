import { scalarLoader } from "./data.js?v=194";
import { createAtmosphericVolume } from "./atmospheric_volume.js?v=194";

export function createTemperature3D(T, get, scene) {
  return createAtmosphericVolume(
    T,
    scene,
    scalarLoader(get, "temperature_volume", [45, 201, 277]),
    { prefix: "thermal", scale: 0.1, thermal: true, colorMax: 50 },
  );
}
