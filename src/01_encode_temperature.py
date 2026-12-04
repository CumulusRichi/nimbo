#!/usr/bin/env python3

import gzip
import json
import time
from pathlib import Path

import numpy as np
from netCDF4 import Dataset


# ============================================================
# CONFIGURACION
# ============================================================

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"

VARIABLE = "tmp2m"

WEST, EAST = -144, -6
SOUTH, NORTH = -70, 30

SCALE = 0.01
MISSING = -32768
COMPRESSION = 6


# ============================================================
# CONVERSION
# ============================================================

def encode(nc_file):

    start = time.perf_counter()

    with Dataset(nc_file) as ds:

        model = ds.model
        forecast_date = ds.forecast_date

        lat = np.asarray(ds["latitude"][:])
        lon = np.asarray(ds["longitude"][:])
        times = np.asarray(ds["time"][:])

        iy = np.where((lat >= SOUTH) & (lat <= NORTH))[0]
        ix = np.where((lon >= WEST) & (lon <= EAST))[0]

        lat = lat[iy]
        lon = lon[ix]

        ny = len(lat)
        nx = len(lon)
        nt = len(times)

        if nx < 2 or ny < 2:
            raise ValueError("Dominio sin suficientes puntos")

        if not np.allclose(np.diff(lat), 0.25):
            raise ValueError("Latitudes discontinuas o desordenadas")

        if not np.allclose(np.diff(lon), 0.25):
            raise ValueError("Longitudes discontinuas o desordenadas")

        var = ds[VARIABLE]

        if var.dimensions != ("time", "latitude", "longitude"):
            raise ValueError("Dimensiones inesperadas")

        if var.units != "K":
            raise ValueError(f"Unidad inesperada: {var.units}")

        output = DATA / model
        output.mkdir(exist_ok=True)

        binary_file = output / f"{VARIABLE}.bin.gz"

        minimum = np.inf
        maximum = -np.inf
        max_error = 0.0
        missing_count = 0

        print()
        print("=" * 60)
        print(f"NIMBO | {model.upper()}")
        print("=" * 60)
        print(f"Archivo    : {nc_file.name}")
        print(f"Variable   : {VARIABLE}")
        print(f"Grilla     : {nx} x {ny}")
        print(f"Tiempos    : {nt}")
        print(f"Resolucion : 0.25 grados")

        # ----------------------------------------------------
        # Codificar cada tiempo
        # ----------------------------------------------------

        with gzip.open(binary_file, "wb",
                       compresslevel=COMPRESSION) as stream:

            for t in range(nt):

                field = np.ma.asarray(
                    var[t, iy, ix],
                    dtype=np.float64
                ).filled(np.nan)

                # Kelvin -> Celsius
                field -= 273.15

                valid = np.isfinite(field)

                missing_count += int(np.count_nonzero(~valid))

                packed = np.full(
                    (ny, nx),
                    MISSING,
                    dtype="<i2"
                )

                if np.any(valid):

                    quantized = np.rint(field[valid] / SCALE)

                    if np.any(
                        (quantized < -32767) |
                        (quantized > 32767)
                    ):
                        raise ValueError("Desbordamiento de int16")

                    packed[valid] = quantized.astype("<i2")

                    recovered = packed[valid] * SCALE

                    error = np.max(
                        np.abs(field[valid] - recovered)
                    )

                    max_error = max(max_error, float(error))

                    minimum = min(
                        minimum,
                        float(np.min(field[valid]))
                    )

                    maximum = max(
                        maximum,
                        float(np.max(field[valid]))
                    )

                stream.write(packed.tobytes(order="C"))

        if not np.isfinite(minimum):
            raise ValueError("No se encontraron datos validos")

        # ----------------------------------------------------
        # Metadatos
        # ----------------------------------------------------

        metadata = {
            "format_version": 1,
            "model": model,
            "forecast_date": forecast_date,

            "variable": VARIABLE,
            "long_name": "Temperature at 2 meters",
            "units": "degC",

            "dtype": "int16",
            "byte_order": "little",
            "compression": "gzip",

            "scale_factor": SCALE,
            "add_offset": 0,
            "missing_value": MISSING,

            "dimensions": ["time", "latitude", "longitude"],
            "shape": [nt, ny, nx],
            "order": "C",

            "grid": {
                "nx": nx,
                "ny": ny,
                "west": float(lon[0]),
                "east": float(lon[-1]),
                "south": float(lat[0]),
                "north": float(lat[-1]),
                "dx": 0.25,
                "dy": 0.25
            },

            "times": times.tolist(),
            "time_units": ds["time"].units,

            "minimum": minimum,
            "maximum": maximum,

            "binary_file": binary_file.name
        }

        with open(output / "meta.json", "w") as stream:
            json.dump(metadata, stream, indent=2, allow_nan=False)

        # ----------------------------------------------------
        # Estadisticas
        # ----------------------------------------------------

        original_bytes = nt * ny * nx * 4
        packed_bytes = nt * ny * nx * 2
        compressed_bytes = binary_file.stat().st_size

        elapsed = time.perf_counter() - start

        print("-" * 60)
        print(f"Temperatura minima : {minimum:.2f} C")
        print(f"Temperatura maxima : {maximum:.2f} C")
        print(f"Datos faltantes    : {missing_count}")
        print(f"Float32 original  : {original_bytes / 1024**2:.2f} MiB")
        print(f"Int16 sin gzip     : {packed_bytes / 1024**2:.2f} MiB")
        print(f"Int16 con gzip     : {compressed_bytes / 1024**2:.2f} MiB")
        print(f"Reduccion          : {100 * (1 - compressed_bytes / original_bytes):.2f}%")
        print(f"Error maximo       : {max_error:.6f} C")
        print(f"Tiempo de proceso  : {elapsed:.2f} s")
        print(f"Salida             : {output}")
        print("=" * 60)


# ============================================================
# EJECUCION
# ============================================================

if __name__ == "__main__":

    files = sorted(DATA.glob("*.nc"))

    if not files:
        raise FileNotFoundError("No se encontraron NetCDF")

    for nc_file in files:
        encode(nc_file)
