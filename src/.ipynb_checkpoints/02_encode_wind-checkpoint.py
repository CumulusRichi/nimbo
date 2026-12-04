#!/usr/bin/env python3
"""Sampled 0.5 degree wind, shared pressure files, row delta + gzip 6."""
import gzip, json, time
from pathlib import Path
import numpy as np
from netCDF4 import Dataset
ROOT=Path(__file__).resolve().parents[1]
LEVELS=[1000,925,850,700,600,500,400,300,250,200,150,100,50]
NAMES=['ugrdprs','vgrdprs','hgtprs','vvelprs']; UNITS=['m/s','m/s','gpm','Pa/s']; SCALES=[.1,.1,1.,.001]; MISSING=-32768

def write_frame(path, packed):
    x=packed.view('<u2'); d=x.copy(); d[...,1:]=x[...,1:]-x[...,:-1]
    blob=gzip.compress(d.tobytes(),compresslevel=6,mtime=0)
    restored=np.cumsum(np.frombuffer(gzip.decompress(blob),dtype='<u2').reshape(x.shape),axis=-1,dtype=np.uint16).astype('<u2',copy=False)
    if restored.tobytes()!=packed.tobytes(): raise RuntimeError('Delta round trip failed')
    path.write_bytes(blob); return len(blob)

def encode(path):
    start=time.perf_counter()
    with Dataset(path) as ds:
        model=ds.model; lat=np.asarray(ds['latitude'][:]); lon=np.asarray(ds['longitude'][:]); lev=np.asarray(ds['lev'][:]); times=np.asarray(ds['time'][:])
        iy=np.flatnonzero((lat>=-70)&(lat<=30)); ix=np.flatnonzero((lon>=-144)&(lon<=-6)); ny,nx=len(iy),len(ix)
        if (ny,nx)!=(401,553) or not np.allclose(lat[iy],np.linspace(-70,30,401)) or not np.allclose(lon[ix],np.linspace(-144,-6,553)): raise ValueError('Unexpected grid')
        if ds['lev'].units not in ('millibars','hPa','mb') or ds['pressfc'].units!='Pa': raise ValueError('Unexpected pressure units')
        if not np.all(np.isfinite(times)) or not np.all(np.diff(times)>0): raise ValueError('Invalid times')
        if any(np.count_nonzero(lev==p)!=1 for p in LEVELS): raise ValueError('Missing or duplicate pressure level')
        for name,unit in zip(NAMES+['ugrd10m','vgrd10m'],UNITS+['m/s','m/s']):
            dims=('time','lev','latitude','longitude') if name in NAMES else ('time','latitude','longitude')
            if ds[name].units!=unit or ds[name].dimensions!=dims: raise ValueError(f'Unexpected {name} metadata')
        ny,nx=201,277
        folder=ROOT/'data'/model/'wind'; (folder/'surface').mkdir(parents=True,exist_ok=True); (folder/'pressure').mkdir(exist_ok=True)
        # A missing manifest prevents use of an incomplete run.
        (folder/'meta.json').unlink(missing_ok=True)
        def read(name,t,k=None):
            a=ds[name][t,iy,ix] if k is None else ds[name][t,k,iy,ix]
            return np.ma.asarray(a,dtype=np.float64).filled(np.nan)[::2,::2]
        def pack(fields,scales,masks):
            out=np.full((len(fields),ny,nx),MISSING,dtype='<i2')
            for c,(a,s,valid) in enumerate(zip(fields,scales,masks)):
                q=np.rint(a[valid]/s)
                if np.any((q<-32767)|(q>32767)): raise ValueError(f'{model}: int16 overflow, component {c}')
                if q.size and np.max(np.abs(a[valid]-q*s))>s/2+1e-8: raise RuntimeError('Quantization error')
                out[c][valid]=q.astype('<i2')
            return out
        total=0; frames=[]
        for t in range(len(times)):
            name=f'{t:03d}.bin.gz'; frames.append(name); ps=read('pressfc',t)
            fields=[read(n,t) for n in ['ugrd10m','vgrd10m']]; valid=np.logical_and.reduce([np.isfinite(a) for a in fields])
            total+=write_frame(folder/'surface'/name,pack(fields,SCALES[:2],[valid]*2))
            for p in LEVELS:
                k=int(np.flatnonzero(lev==p)[0]); fields=[read(n,t,k) for n in NAMES]
                valid=np.logical_and.reduce([np.isfinite(a) for a in fields[:3]]) & np.isfinite(ps) & (ps>=p*100)
                # Preserve horizontal validity even when omega alone is missing.
                total+=write_frame(folder/'pressure'/f'{p}_{name}',pack(fields,SCALES,[valid]*3+[valid & np.isfinite(fields[3])]))
            print(f'{model} +{times[t]} h | cumulative {total/2**20:.2f} MiB',flush=True)
        meta=dict(format_version=4,encoding='delta-row-u16-gzip',model=model,forecast_date=ds.forecast_date,levels=LEVELS,shape=[ny,nx],components=NAMES,scales=SCALES,units=UNITS,dtype='int16',byte_order='little',missing_value=MISSING,layout='component,latitude,longitude',grid=dict(west=-144,east=-6,south=-70,north=30,dx=.5,dy=.5),times=times.tolist(),time_units=ds['time'].units,frames=frames)
        (folder/'meta.json').write_text(json.dumps(meta,indent=2,allow_nan=False)); print(f'{model}: {total/2**20:.2f} MiB | {time.perf_counter()-start:.1f}s',flush=True)

if __name__=='__main__':
    for model,pattern in [('gfs','ncep-gfs_*.nc'),('ifs','ecmwf-ifs_*.nc')]:
        files=sorted((ROOT/'data').glob(pattern))
        if len(files)!=1: raise ValueError(f'Expected one {model} NetCDF, found {len(files)}')
        encode(files[0])
