# NIMBO

**Navegación Interactiva de Modelos y Bases de Observación**

Servicio Nacional de Meteorología e Hidrología del Perú (SENAMHI)

Subdirección de Cambio Climático y Modelamiento Numérico

## Descripción

NIMBO es una plataforma web experimental para la visualización
interactiva de pronósticos meteorológicos en dos y tres dimensiones,
orientada al análisis de la estructura y dinámica de la atmósfera.

**[Explorar NIMBO](https://cumulusrichi.github.io/nimbo/)**

## Características

- Modelos globales ECMWF IFS y NOAA GFS.
- Dominio geográfico centrado en Sudamérica.
- Pronósticos hasta 120 horas, con intervalos de 3 horas.
- Actualización automatizada diaria.
- Navegación tridimensional y exageración vertical configurable.
- Reproducción temporal e interpolación entre plazos de pronóstico.
- Precarga de datos y almacenamiento temporal en el navegador.
- Superposición de campos meteorológicos.
- Modos de visualización claro y oscuro.
- Relieve basado en ETOPO 2022.

## Variables meteorológicas

| Variables 2D | Variables 2.5D | Variables 3D |
| --- | --- | --- |
| Temperatura a 2 m | Altura de la isoterma de 0 °C | Viento |
| Presión a nivel medio del mar | Nubosidad | Humedad relativa |
| Precipitación acumulada | | Temperatura atmosférica |
| Agua precipitable parcial | | Vorticidad relativa |
| | | Advección térmica |
| | | Omega |

## Representaciones gráficas

- Mapas escalares con relleno cromático.
- Isobaras cada 2 hPa.
- Isotermas superficiales cada 2 °C.
- Partículas de viento horizontales y tridimensionales.
- Tubos de líneas de corriente tridimensionales.
- Volúmenes atmosféricos.
- Isosuperficies.
- Mapas térmicos sobre superficies isobáricas.
- Membranas de altura geopotencial.

Los tubos de viento permiten explorar estructuras de circulación
mediante filtros de ascenso, descenso, rotación y rapidez,
con opciones de coloreado por omega, rapidez y vorticidad.

## Resolución espacial

| Componente | Resolución |
| --- | --- |
| Campos de superficie y columna integrada | 0.25° |
| Campos atmosféricos multinivel | 0.5° |
| Altura de la isoterma de 0 °C | 0.5° |
| Relieve | 0.1° |

## Tecnologías

Python · NetCDF · JavaScript · Three.js · WebGL2 · GLSL

Procesamiento automatizado de datos meteorológicos, codificación
binaria comprimida y visualización acelerada mediante GPU
directamente en el navegador.

## Estado del proyecto

Plataforma experimental en desarrollo continuo, con actualización
automatizada de pronósticos meteorológicos.

Orientada a la exploración, interpretación y análisis de campos
atmosféricos, así como a la comunicación visual de fenómenos
meteorológicos.

## Consideraciones técnicas

- Las estelas de viento son ilustrativas y no constituyen
  trayectorias lagrangianas validadas.
- Los tubos representan líneas de corriente instantáneas.
- El viento a 10 m no incorpora ajustes adicionales al relieve.
- La exageración vertical tiene fines de visualización.
- La nubosidad de GFS corresponde a una estimación experimental.
- El suavizado gráfico no incrementa la resolución espacial real.
- La plataforma no sustituye los pronósticos ni avisos
  meteorológicos oficiales del SENAMHI.
