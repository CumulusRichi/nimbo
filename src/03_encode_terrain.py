#!/usr/bin/env python3
"""Prepare static ETOPO relief for NIMBO. Run in an environment with GDAL and NumPy."""
import argparse
import gzip
import json
from pathlib import Path
import numpy as np
from osgeo import gdal

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_TIF = Path('/home/smn_014/3d/ETOPO_2022_v1_60s_N90W180_surface.tif')
WEST, SOUTH, EAST, NORTH = -144., -70., -6., 30.
NODATA = -99999.
MISSING = -32768

gdal.UseExceptions()

def encode(source, resolution, name):
    nx = round((EAST-WEST)/resolution)+1
    ny = round((NORTH-SOUTH)/resolution)+1
    half = resolution/2
    # GDAL bounds are pixel edges; NIMBO coordinates are node centres.
    # Explicitly use horizontal CRS only: preserve EGM2008 elevation values.
    ds = gdal.Warp('', str(source), format='MEM', srcSRS='EPSG:4326',
                   dstSRS='EPSG:4326', outputBounds=(WEST-half,SOUTH-half,EAST+half,NORTH+half),
                   width=nx, height=ny, resampleAlg='average', outputType=gdal.GDT_Float32,
                   srcNodata=NODATA, dstNodata=NODATA, multithread=False)
    if ds is None:
        raise RuntimeError('GDAL Warp failed')
    gt=ds.GetGeoTransform()
    expected=(WEST-half,resolution,0.,NORTH+half,0.,-resolution)
    if not np.allclose(gt,expected,rtol=0,atol=1e-8):
        raise ValueError(f'Unexpected geotransform: {gt}')
    # North-to-south raster -> south-to-north node order, matching wind assets.
    z=ds.ReadAsArray()[::-1].astype(np.float64)
    if z.shape!=(ny,nx): raise ValueError(f'Unexpected shape: {z.shape}')
    valid=np.isfinite(z)&(z!=NODATA)
    if not valid.all():
        raise ValueError(f'{np.count_nonzero(~valid)} missing terrain nodes; inspect source before publishing')
    # Ocean bathymetry is not atmospheric terrain. For this pilot all negative
    # elevations, including land depressions, are flattened to sea level.
    z=np.maximum(z,0.)
    if z.max()>32767: raise ValueError('Int16 overflow')
    q=np.rint(z).astype('<i2')
    out=ROOT/'data'/'terrain'/name
    out.mkdir(parents=True,exist_ok=True)
    binary=out/'terrain.bin.gz'
    with gzip.open(binary,'wb',compresslevel=6) as f: f.write(q.tobytes(order='C'))
    with gzip.open(binary,'rb') as f: recovered=np.frombuffer(f.read(),dtype='<i2').reshape(ny,nx)
    if not np.array_equal(q,recovered): raise RuntimeError('Binary verification failed')
    err=float(np.max(np.abs(recovered-z)))
    if err>0.500001: raise RuntimeError('Quantization error exceeds tolerance')
    meta={'format_version':1,'source':source.name,'vertical_datum':'EGM2008',
          'units':'m','dtype':'int16','byte_order':'little','compression':'gzip',
          'scale_factor':1,'add_offset':0,'missing_value':MISSING,
          'shape':[ny,nx],'dimensions':['latitude','longitude'],'order':'C',
          'grid':{'west':WEST,'east':EAST,'south':SOUTH,'north':NORTH,'dx':resolution,'dy':resolution,'nx':nx,'ny':ny},
          'resampling':'average','negative_elevations':'clamped_to_zero',
          'minimum':int(q.min()),'maximum':int(q.max()),'binary_file':binary.name}
    (out/'meta.json').write_text(json.dumps(meta,indent=2,allow_nan=False)+'\n')
    print(f'{name}: {nx} x {ny} | {q.min()} to {q.max()} m | {binary.stat().st_size/1024:.1f} KiB gzip | max error {err:.3f} m | OK')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--tif',type=Path,default=DEFAULT_TIF)
    args=p.parse_args()
    if not args.tif.is_file(): p.error(f'TIFF not found: {args.tif}')
    for resolution,name in [(0.25,'025deg'),(0.10,'010deg')]: encode(args.tif,resolution,name)
