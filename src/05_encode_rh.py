#!/usr/bin/env python3
"""Humedad relativa 0.5°, volumen en alturas geopotenciales cada 500 m."""

import gzip,json
from pathlib import Path
import numpy as np
from netCDF4 import Dataset
ROOT=Path(__file__).resolve().parents[1]
LEVELS=[1000,925,850,700,600,500,400,300,250,200,150,100,50]
HEIGHTS=np.arange(0,22001,500)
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
        lev=list(ds['lev'][:])
        for n,u in [('pressfc','Pa'),('rhprs','%'),('hgtprs','gpm')]:assert ds[n].units==u,(n,ds[n].units)
        def read(n,t,k=None):return np.ma.asarray(ds[n][t,iy,ix] if k is None else ds[n][t,k,iy,ix],dtype=np.float32).filled(np.nan)
        field,shape,dx='rh',[len(HEIGHTS),201,277],.5
        folder=ROOT/'data'/ds.model/field;folder.mkdir(parents=True,exist_ok=True);(folder/'meta.json').unlink(missing_ok=True)
        for t in range(len(times)):
            ps=read('pressfc',t)[::2,::2];a=np.full(shape,np.nan,np.float32)
            prev=None
            for p in LEVELS:
                k=lev.index(p);h=read('hgtprs',t,k)[::2,::2];r=read('rhprs',t,k)[::2,::2];valid=(ps>=p*100)&np.isfinite(h)&np.isfinite(r)&(r>=0)&(r<=100)
                if prev is not None:
                    h0,r0,v0=prev;good=valid&v0&(h>h0)
                    for j,z in enumerate(HEIGHTS):
                        mask=good&(z>=h0)&(z<=h)
                        a[j,mask]=r0[mask]+(r[mask]-r0[mask])*(z-h0[mask])/(h[mask]-h0[mask])
                prev=h,r,valid
            write(folder/f'{t:03}.bin.gz',a);print(ds.model,field,t,flush=True)
        m=dict(shape=shape,dx=dx,scale=.1,missing=-32768,encoding='delta-row-u16-gzip',times=times.tolist(),forecast_date=ds.forecast_date,time_units=ds['time'].units,heights=HEIGHTS.tolist() if field=='rh' else None)
        (folder/'meta.json').write_text(json.dumps(m,allow_nan=False))
