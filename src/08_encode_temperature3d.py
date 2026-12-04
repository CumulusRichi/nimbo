"""NIMBO: native isobaric temperature and geopotential, 0.5 degree.
Each selectable level has independent frames. Height is encoded in metres;
encoded temperature is tenths of a degree C. No interpolation in pressure.
"""
from encoder_common import *
SELECTED=[1000,925,850,700,600,500,400,250,100]
if __name__=='__main__':
    for pattern in ('ncep-gfs_*.nc','ecmwf-ifs_*.nc'):
        files=list((ROOT/'data').glob(pattern)); assert len(files)==1,pattern
        with Dataset(files[0]) as ds:
            g=Grid(ds); g.units(tmpprs='K',hgtprs='gpm',pressfc='Pa')
            root=ROOT/'data'/ds.model/'temperature_isobaric'
            for p in SELECTED:
                folder=root/str(p); folder.mkdir(parents=True,exist_ok=True); (folder/'meta.json').unlink(missing_ok=True)
            for t in range(len(g.times)):
                ps=g.read('pressfc',t,step=2)
                for p in SELECTED:
                    temp=g.read('tmpprs',t,p,2)-273.15; h=g.read('hgtprs',t,p,2)
                    valid=(ps>=p*100)&np.isfinite(temp)&np.isfinite(h)
                    # Common writer multiplies by 10; height/10 gives integer gpm.
                    write(root/str(p)/f'{t:03}.bin.gz',np.stack([np.where(valid,temp,np.nan),np.where(valid,h/10,np.nan)]))
                print(ds.model,'temperature_isobaric',t,flush=True)
            for p in SELECTED:
                m=dict(shape=[2,201,277],dx=.5,scale=.1,missing=-32768,encoding='delta-row-u16-gzip',times=g.times.tolist(),forecast_date=ds.forecast_date,time_units=ds['time'].units,units='degC',level=p,components=['temperature','geopotential_height'],component_scales=[.1,1],component_units=['degC','gpm'])
                (root/str(p)/'meta.json').write_text(json.dumps(m,allow_nan=False))
