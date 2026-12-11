"""Common NetCDF-only grid and binary utilities for NIMBO."""
import gzip,json
from pathlib import Path
import numpy as np
from netCDF4 import Dataset
ROOT=Path(__file__).resolve().parents[1]
LEVELS=[1000,925,850,700,600,500,400,300,250,200,150,100,50]
HEIGHTS=np.arange(0,22001,500)
class Grid:
    def __init__(self,ds):
        self.ds=ds; self.times=np.asarray(ds['time'][:]); self.lev=[float(p) for p in ds['lev'][:]]; lat=np.asarray(ds['latitude'][:]); lon=np.asarray(ds['longitude'][:]); self.iy=np.flatnonzero((lat>=-70)&(lat<=30)); self.ix=np.flatnonzero((lon>=-144)&(lon<=-6))
        if not(np.allclose(lat[self.iy],np.linspace(-70,30,401)) and np.allclose(lon[self.ix],np.linspace(-144,-6,553))): raise ValueError('Unexpected grid')
        if not np.all(np.isfinite(self.times)) or not np.all(np.diff(self.times)>0): raise ValueError('Invalid time')
    def read(self,n,t,p=None,step=1):
        d=self.ds[n]; a=d[t,self.iy,self.ix] if p is None else d[t,self.lev.index(p),self.iy,self.ix]
        return np.ma.asarray(a,dtype=np.float32).filled(np.nan)[::step,::step]
    def units(self,**kwargs):
        for n,u in kwargs.items():
            if self.ds[n].units not in (u if isinstance(u,tuple) else (u,)): raise ValueError((n,self.ds[n].units,u))
def write(path,a):
    q=np.full(a.shape,-32768,dtype='<i2'); ok=np.isfinite(a); v=np.rint(a[ok]*10)
    if np.any((v<-32767)|(v>32767)): raise ValueError('int16 overflow')
    q[ok]=v.astype('<i2'); u=q.view('<u2'); d=u.copy(); d[...,1:]=u[...,1:]-u[...,:-1]
    with gzip.open(path,'wb',compresslevel=6) as f:f.write(d.tobytes())
def run(field,shape,dx,compute,units,extra=None):
    for pattern in ('ncep-gfs_*.nc','ecmwf-ifs_*.nc'):
        files=list((ROOT/'data').glob(pattern)); assert len(files)==1,pattern
        with Dataset(files[0]) as ds:
            g=Grid(ds); folder=ROOT/'data'/ds.model/field; folder.mkdir(parents=True,exist_ok=True); (folder/'meta.json').unlink(missing_ok=True)
            for t in range(len(g.times)):
                a=compute(g,t); assert list(a.shape)==shape,(field,a.shape); write(folder/f'{t:03}.bin.gz',a); print(ds.model,field,t,flush=True)
            m=dict(shape=shape,dx=dx,scale=.1,missing=-32768,encoding='delta-row-u16-gzip',times=g.times.tolist(),forecast_date=ds.forecast_date,time_units=ds['time'].units,units=units,**(extra or {})); (folder/'meta.json').write_text(json.dumps(m,allow_nan=False))
def volume(g,t,read_value):
    g.units(pressfc='Pa',hgtprs='gpm'); ps=g.read('pressfc',t,step=2); a=np.full((45,201,277),np.nan,np.float32); prev=None
    for p in LEVELS:
        h=g.read('hgtprs',t,p,2); r=read_value(g,t,p); valid=(ps>=p*100)&np.isfinite(h)&np.isfinite(r)
        if prev is not None:
            h0,r0,v0=prev; good=valid&v0&(h>h0)
            for j,z in enumerate(HEIGHTS):
                mask=good&(z>=h0)&(z<=h); a[j,mask]=r0[mask]+(r[mask]-r0[mask])*(z-h0[mask])/(h[mask]-h0[mask])
        prev=h,r,valid
    return a
