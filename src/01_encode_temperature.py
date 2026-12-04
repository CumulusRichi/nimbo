#!/usr/bin/env python3
"""T2m at 0.5 degrees, native node subsampling, row delta + gzip."""
import gzip,json
from pathlib import Path
import numpy as np
from netCDF4 import Dataset
ROOT=Path(__file__).resolve().parents[1]
for pattern in ('ncep-gfs_*.nc','ecmwf-ifs_*.nc'):
    files=list((ROOT/'data').glob(pattern))
    if len(files)!=1: raise ValueError(f'Expected one file: {pattern}')
    with Dataset(files[0]) as ds:
        lat=np.asarray(ds['latitude'][:]); lon=np.asarray(ds['longitude'][:]); times=np.asarray(ds['time'][:])
        iy=np.flatnonzero((lat>=-70)&(lat<=30)); ix=np.flatnonzero((lon>=-144)&(lon<=-6))
        if len(iy)!=401 or len(ix)!=553 or not np.allclose(lat[iy],np.linspace(-70,30,401)) or not np.allclose(lon[ix],np.linspace(-144,-6,553)): raise ValueError('Unexpected grid')
        iy=iy[::2]; ix=ix[::2]; var=ds['tmp2m']
        if var.units!='K' or var.dimensions!=('time','latitude','longitude'): raise ValueError('Unexpected temperature metadata')
        if not np.all(np.isfinite(times)) or not np.all(np.diff(times)>0): raise ValueError('Invalid times')
        folder=ROOT/'data'/ds.model; folder.mkdir(exist_ok=True); (folder/'meta.json').unlink(missing_ok=True)
        with gzip.open(folder/'tmp2m.bin.gz','wb',compresslevel=6) as f:
            for t in range(len(times)):
                a=np.ma.asarray(var[t,iy,ix],dtype=np.float64).filled(np.nan)-273.15
                valid=np.isfinite(a); q=np.rint(a[valid]/.01)
                if np.any((q<-32767)|(q>32767)): raise ValueError('int16 overflow')
                out=np.full(a.shape,-32768,dtype='<i2'); out[valid]=q.astype('<i2'); x=out.view('<u2'); d=x.copy(); d[:,1:]=x[:,1:]-x[:,:-1]; f.write(d.tobytes())
        m=dict(format_version=2,encoding='delta-row-u16-gzip',model=ds.model,forecast_date=ds.forecast_date,variable='tmp2m',units='degC',dtype='int16',byte_order='little',scale_factor=.01,missing_value=-32768,shape=[len(times),201,277],grid=dict(west=-144,east=-6,south=-70,north=30,dx=.5,dy=.5),times=times.tolist(),time_units=ds['time'].units,binary_file='tmp2m.bin.gz')
        (folder/'meta.json').write_text(json.dumps(m,indent=2,allow_nan=False)); print(ds.model,(folder/'tmp2m.bin.gz').stat().st_size/2**20,'MiB')
