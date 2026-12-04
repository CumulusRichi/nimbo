#!/usr/bin/env python3
"""Generate 1-degree pressure-coordinate wind volumes; preserve existing horizontal assets."""
import argparse, gzip, json, time
from pathlib import Path
import numpy as np
from netCDF4 import Dataset
ROOT=Path(__file__).resolve().parents[1]
LEVELS=[1000,925,850,700,600,500,400,300,250,200,150,100,50]
NAMES=['ugrdprs','vgrdprs','hgtprs','vvelprs']
UNITS=['m/s','m/s','gpm','Pa/s']
SCALES=[.1,.1,1.,.001]
MISSING=-32768
STRIDE=4

def encode_volume(path):
    start=time.perf_counter()
    with Dataset(path) as ds:
        model=ds.model
        lat=np.asarray(ds['latitude'][:]);lon=np.asarray(ds['longitude'][:]);lev=np.asarray(ds['lev'][:]);times=np.asarray(ds['time'][:])
        iy=np.flatnonzero((lat>=-70)&(lat<=30));ix=np.flatnonzero((lon>=-144)&(lon<=-6))
        if len(iy)!=401 or len(ix)!=553 or not np.allclose(lat[iy],np.linspace(-70,30,401)) or not np.allclose(lon[ix],np.linspace(-144,-6,553)): raise ValueError('Unexpected native grid')
        if ds['lev'].units not in ('millibars','hPa','mb') or ds['pressfc'].units!='Pa': raise ValueError('Unexpected pressure units')
        if not np.all(np.isfinite(times)) or not np.all(np.diff(times)>0): raise ValueError('Invalid times')
        if any(np.count_nonzero(lev==p)!=1 for p in LEVELS): raise ValueError('Missing or duplicate common pressure level')
        for name,unit in zip(NAMES,UNITS):
            if ds[name].units!=unit or ds[name].dimensions!=('time','lev','latitude','longitude'): raise ValueError(f'Unexpected {name} metadata')
        iy,ix=iy[::4],ix[::4]; ny,nx=len(iy),len(ix)
        folder=ROOT/'data'/model/'wind_volume_1deg';folder.mkdir(parents=True,exist_ok=True)
        def read(name,t,k=None):
            a=ds[name][t,iy,ix] if k is None else ds[name][t,k,iy,ix]
            return np.ma.asarray(a,dtype=np.float64).filled(np.nan)
        errors=np.zeros(4);total=0;missing=0;frames=[]
        for t in range(len(times)):
            ps=read('pressfc',t); packed=np.full((len(LEVELS),4,ny,nx),MISSING,dtype='<i2')
            for j,p in enumerate(LEVELS):
                k=int(np.flatnonzero(lev==p)[0]); fields=[read(n,t,k) for n in NAMES]
                valid=np.logical_and.reduce([np.isfinite(a) for a in fields]) & np.isfinite(ps) & (ps>=p*100)
                missing+=int((~valid).sum())
                for c,(a,s) in enumerate(zip(fields,SCALES)):
                    q=np.rint(a[valid]/s)
                    if np.any((q<-32767)|(q>32767)): raise ValueError(f'{model} {NAMES[c]} overflow at {p} hPa, frame {t}; adjust scale explicitly')
                    packed[j,c][valid]=q.astype('<i2')
                    if q.size: errors[c]=max(errors[c],float(np.max(np.abs(a[valid]-q*s))))
            raw=packed.tobytes();name=f'{t:03d}.bin.gz';target=folder/name
            target.write_bytes(gzip.compress(raw,compresslevel=6,mtime=0))
            if gzip.decompress(target.read_bytes())!=raw: raise RuntimeError('Round trip failed')
            frames.append(name);total+=target.stat().st_size
        if np.any(errors>np.array(SCALES)/2+1e-8): raise RuntimeError('Quantization error')
        meta=dict(format_version=3,model=model,forecast_date=ds.forecast_date,levels=LEVELS,shape=[len(LEVELS),4,ny,nx],components=NAMES,scales=SCALES,units=UNITS,dtype='int16',byte_order='little',missing_value=MISSING,layout='level,component,latitude,longitude',grid=dict(west=-144,east=-6,south=-70,north=30,dx=1,dy=1),times=times.tolist(),time_units=ds['time'].units,frames=frames)
        (folder/'meta.json').write_text(json.dumps(meta,indent=2,allow_nan=False))
        print(f'{model}: {total/1024**2:.2f} MiB | missing={missing} | max errors={errors.tolist()} | {time.perf_counter()-start:.2f}s',flush=True)
def encode_horizontal(path):
    start = time.perf_counter()
    with Dataset(path) as ds:
        model = ds.model
        lat = np.asarray(ds['latitude'][:])
        lon = np.asarray(ds['longitude'][:])
        times = np.asarray(ds['time'][:])
        lev = np.asarray(ds['lev'][:])
        iy = np.flatnonzero((lat >= -70) & (lat <= 30))
        ix = np.flatnonzero((lon >= -144) & (lon <= -6))
        if len(iy) != 401 or len(ix) != 553 or not np.allclose(lat[iy], np.linspace(-70,30,401)) or not np.allclose(lon[ix], np.linspace(-144,-6,553)):
            raise ValueError('Unexpected grid')
        if ds['lev'].units not in ('millibars', 'hPa', 'mb'):
            raise ValueError('Unexpected pressure level units')
        if not np.all(np.isfinite(times)) or not np.all(np.diff(times)>0):
            raise ValueError('Invalid time coordinate')
        iy, ix = iy[::STRIDE], ix[::STRIDE]
        if (len(iy), len(ix)) != (101, 139):
            raise ValueError('Unexpected 1-degree grid')
        out = ROOT / 'data' / model / 'wind_1deg'
        out.mkdir(parents=True, exist_ok=True)
        ny,nx = len(iy),len(ix)
        def read(name,t,k=None):
            v=ds[name]
            a=v[t,iy,ix] if k is None else v[t,k,iy,ix]
            return np.ma.asarray(a,dtype=np.float64).filled(np.nan)
        for level in ("10m", *LEVELS):
            surface=level=='10m'
            if not surface and np.count_nonzero(lev == level) != 1:
                raise ValueError(f'{model}: required level {level} missing or duplicated')
            k=None if surface else int(np.flatnonzero(lev==level)[0])
            names=['ugrd10m','vgrd10m'] if surface else ['ugrdprs','vgrdprs','hgtprs']
            units=['m/s','m/s'] if surface else ['m/s','m/s','gpm']
            scales=[.1,.1] if surface else [.1,.1,1.]
            for name,unit in zip(names,units):
                if ds[name].units != unit: raise ValueError(f'{name}: unexpected units {ds[name].units}')
            if not surface and ds['pressfc'].units!='Pa': raise ValueError('Invalid surface pressure units')
            # Independent gzip frame files allow incremental loading and avoid large downloads.
            folder=out/str(level); folder.mkdir(exist_ok=True)
            errors=np.zeros(len(names)); missing=0; total=0
            for t in range(len(times)):
                fields=[read(n,t,k) for n in names]
                valid=np.logical_and.reduce([np.isfinite(a) for a in fields])
                if not surface:
                    ps=read('pressfc',t)
                    valid &= np.isfinite(ps) & (ps >= level*100)
                missing += int((~valid).sum())
                packed=[]
                for i,(a,scale) in enumerate(zip(fields,scales)):
                    p=np.full((ny,nx),MISSING,dtype='<i2')
                    q=np.rint(a[valid]/scale)
                    if np.any((q < -32767)|(q >32767)): raise ValueError(f'{names[i]} overflow')
                    p[valid]=q.astype('<i2')
                    if q.size: errors[i]=max(errors[i],float(np.max(np.abs(a[valid]-p[valid]*scale))))
                    packed.append(p.tobytes())
                target=folder/f'{t:03d}.bin.gz'
                raw=b''.join(packed)
                target.write_bytes(gzip.compress(raw,compresslevel=6,mtime=0))
                if gzip.decompress(target.read_bytes())!=raw: raise RuntimeError('Round trip failed')
                total+=target.stat().st_size
            meta=dict(format_version=2,source_resolution=.25,resolution=1.,sampling='native_nodes_stride_4',model=model,forecast_date=ds.forecast_date,level=level,shape=[ny,nx],times=times.tolist(),time_units=ds['time'].units,grid=dict(west=-144,east=-6,south=-70,north=30,dx=1.,dy=1.),components=names,scales=scales,missing_value=MISSING,dtype='int16',byte_order='little',layout='component,latitude,longitude',frames=[f'{t:03d}.bin.gz' for t in range(len(times))])
            (folder/'meta.json').write_text(json.dumps(meta,indent=2,allow_nan=False))
            if np.any(errors > np.asarray(scales)/2 + 1e-8):
                raise RuntimeError('Quantization error exceeds tolerance')
            print(f'{model} {level}: {total/1024**2:.2f} MiB | missing={missing} | max errors={errors.tolist()}',flush=True)
    print(f'{model}: {time.perf_counter()-start:.2f}s',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument('--volume-only',action='store_true',help='Reuse previously generated horizontal wind packages'); args=parser.parse_args()
    files=sorted((ROOT/'data').glob('*.nc'))
    if not files: raise FileNotFoundError('No NetCDF files')
    for f in files:
        if not args.volume_only: encode_horizontal(f)
        encode_volume(f)
