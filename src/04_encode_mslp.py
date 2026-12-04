#!/usr/bin/env python3
"""Presión a nivel del mar, malla nativa 0.25°; salida en hPa."""

import gzip,json
from pathlib import Path
import numpy as np
from netCDF4 import Dataset
ROOT=Path(__file__).resolve().parents[1]
def write(path,a):
    q=np.full(a.shape,-32768,dtype='<i2'); ok=np.isfinite(a); v=np.rint(a[ok]*10)
    if np.any((v<-32767)|(v>32767)): raise ValueError('int16 overflow')
    q[ok]=v.astype('<i2'); u=q.view('<u2'); d=u.copy(); d[...,1:]=u[...,1:]-u[...,:-1]
    with gzip.open(path,'wb',compresslevel=6) as f:f.write(d.tobytes())
for pattern in ('ncep-gfs_*.nc','ecmwf-ifs_*.nc'):
    files=list((ROOT/'data').glob(pattern)); assert len(files)==1,pattern
    with Dataset(files[0]) as ds:
        lat=np.asarray(ds['latitude'][:]); lon=np.asarray(ds['longitude'][:]); times=np.asarray(ds['time'][:]); iy=np.flatnonzero((lat>=-70)&(lat<=30)); ix=np.flatnonzero((lon>=-144)&(lon<=-6))
        assert np.allclose(lat[iy],np.linspace(-70,30,401)) and np.allclose(lon[ix],np.linspace(-144,-6,553))
        assert np.all(np.isfinite(times)) and np.all(np.diff(times)>0)
        name='prmslmsl' if ds.model=='gfs' else 'presmsl'
        assert ds[name].units=='Pa',(name,ds[name].units)
        def read(n,t,k=None):return np.ma.asarray(ds[n][t,iy,ix] if k is None else ds[n][t,k,iy,ix],dtype=np.float32).filled(np.nan)
        field,shape,dx='mslp',[401,553],.25
        folder=ROOT/'data'/ds.model/field;folder.mkdir(parents=True,exist_ok=True);(folder/'meta.json').unlink(missing_ok=True)
        for t in range(len(times)):
            a=read(name,t)/100
            write(folder/f'{t:03}.bin.gz',a);print(ds.model,field,t,flush=True)
        m=dict(shape=shape,dx=dx,scale=.1,missing=-32768,encoding='delta-row-u16-gzip',times=times.tolist(),forecast_date=ds.forecast_date,time_units=ds['time'].units,heights=None)
        (folder/'meta.json').write_text(json.dumps(m,allow_nan=False))
