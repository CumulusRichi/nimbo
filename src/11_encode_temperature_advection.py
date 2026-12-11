"""Horizontal isobaric thermal advection, native spherical derivatives then decimation."""
import gzip,json
import numpy as np
from netCDF4 import Dataset
from encoder_common import ROOT,Grid,HEIGHTS,volume
SCALE=.01

def value(g,t,p):
    g.units(tmpprs='K',ugrdprs='m/s',vgrdprs='m/s',pressfc='Pa')
    ps=g.read('pressfc',t); valid=np.isfinite(ps)&(ps>=p*100)
    T=np.where(valid,g.read('tmpprs',t,p),np.nan)
    u=g.read('ugrdprs',t,p); v=g.read('vgrdprs',t,p)
    d=np.deg2rad(.25); c=np.cos(np.deg2rad(np.linspace(-70,30,401)))[:,None]
    a=-3600/(6371000.)*(u*np.gradient(T,d,axis=1)/c+v*np.gradient(T,d,axis=0))
    return np.where(valid,a,np.nan)[::2,::2]

def encode(a):
    q=np.full(a.shape,-32768,dtype='<i2'); ok=np.isfinite(a); v=np.rint(a[ok]/SCALE)
    if np.any(abs(v)>32767):raise ValueError('Advection int16 overflow')
    q[ok]=v.astype('<i2'); u=q.view('<u2'); d=u.copy(); d[...,1:]=u[...,1:]-u[...,:-1]
    return d.tobytes()

if __name__=='__main__':
    for pattern in ('ncep-gfs_*.nc','ecmwf-ifs_*.nc'):
        files=list((ROOT/'data').glob(pattern)); assert len(files)==1,pattern
        with Dataset(files[0]) as ds:
            g=Grid(ds); folder=ROOT/'data'/ds.model/'temperature_advection'; folder.mkdir(parents=True,exist_ok=True); (folder/'meta.json').unlink(missing_ok=True)
            for t in range(len(g.times)):
                a=volume(g,t,value); assert a.shape==(45,201,277)
                with gzip.open(folder/f'{t:03}.bin.gz','wb',compresslevel=6) as f:f.write(encode(a))
                ok=a[np.isfinite(a)]; print(ds.model,t,'min/max', (float(ok.min()),float(ok.max())) if ok.size else 'no valid data',flush=True)
            m=dict(shape=[45,201,277],dx=.5,scale=SCALE,missing=-32768,encoding='delta-row-u16-gzip',times=g.times.tolist(),forecast_date=ds.forecast_date,time_units=ds['time'].units,units='degC/h',heights=HEIGHTS.tolist(),method='horizontal_isobaric_spherical_derivatives_native_025_then_decimation')
            (folder/'meta.json').write_text(json.dumps(m,allow_nan=False))
