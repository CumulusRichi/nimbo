# NIMBO

**Numerical Interactive Meteorological Browser & Observatory**

Plataforma web experimental para la visualización interactiva de pronósticos meteorológicos en 2D y 3D.

**[Explorar NIMBO](https://cumulusrichi.github.io/nimbo/)**

## Características

- Modelos globales ECMWF IFS y NOAA GFS, con dominio centrado en Sudamérica.
- Resolución de visualización: 0.25° en campos 2D y 0.5° en campos 3D y altura de congelación.
- Pronósticos hasta 120 horas, con intervalos de 3 horas.
- Relieve ETOPO 2022, navegación tridimensional y reproducción temporal con precarga opcional.

## Variables meteorológicas

| 2D | 3D |
| --- | --- |
| Temperatura a 2 m | Viento horizontal y circulación con omega |
| Presión a nivel medio del mar | Humedad relativa volumétrica |
| Precipitación acumulada | Isotermas en niveles isobáricos |
| Agua precipitable parcial | Vorticidad relativa volumétrica |
| Altura de la isoterma de 0 °C | |

## Tecnologías

Python · NetCDF · JavaScript · Three.js · WebGL2 · GLSL

Procesamiento de datos NetCDF y visualización en el navegador mediante binarios comprimidos y metadatos JSON.

## Estado del proyecto

**v0.18 | Desarrollo experimental.** Actualmente utiliza corridas de prueba. Las estelas de viento son ilustrativas y no constituyen trayectorias lagrangianas validadas. No es un servicio operativo de pronóstico.
