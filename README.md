# NIMBO

**Navegación Interactiva de Modelos y Bases de Observación**

Servicio Nacional de Meteorología e Hidrología del Perú (SENAMHI)

Subdirección de Cambio Climático y Modelamiento Numérico

## Descripción

NIMBO es una plataforma web experimental para la visualización interactiva
de pronósticos meteorológicos en dos y tres dimensiones, orientada al
análisis de la estructura y dinámica de la atmósfera.

**[Explorar NIMBO](https://cumulusrichi.github.io/nimbo/)**

## Características

- Modelos globales ECMWF IFS y NOAA GFS.
- Dominio geográfico centrado en Sudamérica.
- Pronósticos hasta 120 horas, con intervalos de 3 horas.
- Actualización automatizada diaria.
- Navegación tridimensional y exageración vertical configurable.
- Reproducción temporal e interpolación entre plazos de pronóstico.
- Superposición de campos meteorológicos 2D, 2.5D y 3D.
- Precarga y almacenamiento de datos en el navegador.
- Calidad gráfica adaptativa y opción de calidad máxima.
- Interfaz adaptable a computadoras y dispositivos móviles.
- Modos claro y oscuro.
- Relieve basado en ETOPO 2022.
- Configuraciones reutilizables de visualización mediante JSON.

## Variables meteorológicas

| Superficie (2D) | Superficies atmosféricas (2.5D) | Estructuras atmosféricas (3D) |
| --- | --- | --- |
| Temperatura a 2 m | Altura de la isoterma de 0 °C | Viento |
| Punto de rocío a 2 m | Nubosidad | Humedad relativa |
| Presión a nivel medio del mar | Temperatura isobárica | Temperatura atmosférica |
| Precipitación acumulada | Viento isobárico | Vorticidad relativa |
| Agua precipitable parcial | Temperatura potencial | Advección térmica |
| Viento a 10 m | Altura geopotencial | Omega |

La plataforma permite combinar una variable de cada grupo y representar
simultáneamente múltiples niveles en las variables que lo admiten.

## Representaciones gráficas

- Mapas escalares con relleno cromático.
- Isobaras e isotermas.
- Isolíneas de temperatura de punto de rocío.
- Partículas de viento horizontales y tridimensionales.
- Tubos tridimensionales de líneas de corriente con partículas animadas.
- Volúmenes atmosféricos.
- Isosuperficies de variables atmosféricas.
- Campos sobre superficies isobáricas.
- Superficies isentrópicas.
- Isohipsas coloreadas sobre superficies isobáricas con viento opcional.

Las representaciones disponen de controles de opacidad, umbrales,
contraste cromático, densidad y velocidad visual, según corresponda.

## Circulación atmosférica

El viento puede representarse mediante partículas o tubos tridimensionales.

Los tubos permiten explorar estructuras de circulación mediante filtros de:

- Circulación general.
- Ascenso y descenso neto.
- Rotación ciclónica y anticiclónica.
- Vientos intensos.
- Convergencia y divergencia horizontal.

Las líneas de corriente pueden colorearse según omega, rapidez del
viento, vorticidad relativa o divergencia horizontal.

## Análisis isentrópico

NIMBO permite reconstruir superficies de temperatura potencial constante
a partir de los campos atmosféricos disponibles.

- 21 niveles entre 280 y 380 K, cada 5 K.
- Hasta cuatro superficies simultáneas.
- Coloreado por presión, humedad relativa, altura geopotencial o rapidez.
- Isobaras sobre las superficies cada 50 hPa.
- Representación opcional del viento sobre las superficies isentrópicas.

Esta herramienta experimental facilita la exploración de la estructura
vertical de la atmósfera, la circulación y el transporte de humedad.

La reconstrucción emplea los campos existentes, sin distribuir archivos
meteorológicos adicionales, y selecciona la rama estable más baja
sin extrapolación vertical.

## Altura geopotencial

Representación de isohipsas sobre superficies de presión constante,
orientada al análisis sinóptico de vaguadas, dorsales y circulación
atmosférica.

- Nueve niveles: 1000, 925, 850, 700, 600, 500, 400, 250 y 100 hPa.
- Nivel predeterminado: 500 hPa.
- Hasta cuatro niveles simultáneos.
- Intervalos de 30, 60 y 120 metros geopotenciales, con selección automática o manual.
- Isohipsas coloreadas mediante una escala cromática compartida con las superficies isentrópicas.
- Etiquetas de presión y altura geopotencial.
- Partículas de viento opcionales sobre las superficies seleccionadas.

La visualización utiliza directamente la altura geopotencial del modelo,
ya disponible en los campos isobáricos de viento, sin requerir archivos
meteorológicos adicionales.

## Configuraciones reutilizables

Las configuraciones de visualización pueden copiarse y cargarse mediante
JSON, permitiendo reproducir selecciones de variables, niveles, filtros,
opacidades, modos gráficos, relieve y posición de cámara.

El modelo y la fecha y plazo de pronóstico se mantienen independientes
de estas configuraciones.

## Resolución espacial

| Componente | Resolución |
| --- | --- |
| Temperatura y punto de rocío a 2 m | 0.25° |
| Presión a nivel medio del mar | 0.25° |
| Precipitación acumulada | 0.25° |
| Agua precipitable parcial | 0.25° |
| Nubosidad | 0.25° |
| Viento a 10 m | 0.5° |
| Campos atmosféricos multinivel | 0.5° |
| Altura de la isoterma de 0 °C | 0.5° |
| Superficies isentrópicas | 0.5° |
| Isohipsas de altura geopotencial | 0.5° |
| Relieve | 0.1° |

Los datos isobáricos utilizan 13 niveles entre 1000 y 50 hPa. La interfaz ofrece nueve niveles seleccionables entre 1000 y 100 hPa.

Los volúmenes atmosféricos correspondientes se reconstruyen en alturas
geopotenciales con un espaciamiento vertical de 500 m, hasta 22 km,
dentro de los límites de los datos disponibles.

## Tecnologías

Python · NetCDF · JavaScript · Three.js · WebGL2 · GLSL

El procesamiento automatizado de datos meteorológicos utiliza
codificación binaria comprimida y visualización acelerada mediante
GPU directamente en el navegador.

Los Web Workers permiten trasladar determinados cálculos fuera del
hilo principal de la interfaz.

## Organización del repositorio

- `src/`: procesamiento y codificación de datos meteorológicos.
- `site/`: módulos gráficos y de interacción.
- `config/`: configuración del procesamiento.
- `index.html`: interfaz principal.

La rama `main` contiene el código de desarrollo y la rama `gh-pages`
contiene la publicación web.

## Consideraciones técnicas

- Las partículas de viento son ilustrativas y no constituyen trayectorias
  lagrangianas validadas.
- Los tubos representan líneas de corriente instantáneas reconstruidas
  a partir de los campos del modelo.
- Los diagnósticos de convergencia, divergencia y rotación de los tubos
  corresponden a estimaciones numéricas del campo de viento.
- El viento a 10 m no incorpora ajustes adicionales al relieve.
- El agua precipitable corresponde a una integración parcial de la columna.
- La nubosidad de GFS corresponde a una estimación experimental.
- Las superficies isentrópicas son reconstrucciones aproximadas.
- La exageración vertical tiene fines de visualización.
- El suavizado gráfico no incrementa la resolución espacial real.

## Estado del proyecto

Plataforma experimental en desarrollo continuo, con actualización
automatizada de pronósticos meteorológicos.

Orientada a la exploración, interpretación y análisis de campos
atmosféricos, así como a la comunicación visual de fenómenos
meteorológicos.

NIMBO no sustituye los pronósticos ni avisos meteorológicos oficiales
del SENAMHI.
