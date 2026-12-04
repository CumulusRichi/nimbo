# NIMBO v0.5

Copiar index.html y temperature.html a la raíz, site/* (sin borrar assets) y src/02_encode_wind.py. Los nombres numerados de los otros procesadores se cambian localmente con git mv. El encoder 02 genera viento horizontal (formato existente) y volumen U/V/HGT/omega; --volume-only conserva paquetes horizontales ya generados. Los paquetes de volumen son por plazo y contienen 13 niveles. La interfaz muestra ocho niveles de origen; a 10 m no se aplica omega. El modo 3D integra presión en hPa con omega Pa/s y utiliza interpolación lineal en presión, espacio horizontal y tiempo. Es una visualización acelerada experimental. El filtro es de rapidez horizontal de la cabeza de cada estela y no altera la simulación. El relieve y su máscara no cambian.

No incluir NetCDF ni archivos TIFF en Git. Publicar data/{ifs,gfs}/wind_volume_1deg en site/assets/{ifs,gfs}/. Conservar wind_1deg y terrain existentes. El enlace anterior site/wind.html redirige al index principal. La temperatura 2D sigue accesible por separado.

Validación: sintaxis Python y JS, prueba del empaquetamiento mediante arreglos sintéticos con máscara. No se pudo crear contexto WebGL2 en el Chromium de pruebas. Pendiente ejecutar con NetCDF reales y probar shaders en navegador.
