"""IFS native total cover; GFS experimental maximum-random overlap of sampled isobaric levels."""
import numpy as np
from encoder_common import run

def compute(g,t):
    if g.ds.model=='ifs':
        g.units(tcdcclm='%'); a=g.read('tcdcclm',t)
        return np.where((a>=0)&(a<=100),a,np.nan)
    g.units(tcdcprs='%',pressfc='Pa'); ps=g.read('pressfc',t)
    clear=np.ones(ps.shape,dtype=np.float64); group=np.zeros_like(clear); missing=~np.isfinite(ps); count=np.zeros(ps.shape,dtype=np.int16)
    # Restrict the estimate to sampled levels from 1000 to 100 hPa.
    # Missing levels inside this range still invalidate the column.
    levels=sorted((p for p in g.lev if 100<=p<=1000),reverse=True)
    if not levels or levels[0]!=1000 or levels[-1]!=100:
        raise ValueError("Expected GFS cloud levels spanning 1000 to 100 hPa")
    for p in levels:
        above=np.isfinite(ps)&(ps>=p*100); a=g.read('tcdcprs',t,p)/100.
        valid=np.isfinite(a)&(a>=0)&(a<=1); missing|=above&~valid; count+=above&valid
        cloud=above&valid&(a>0); separated=above&valid&~cloud
        clear=np.where(separated,clear*(1-group),clear)
        group=np.where(cloud,np.maximum(group,a),np.where(separated,0,group))
    return np.where(~missing&(count>0),100*(1-clear*(1-group)),np.nan)

if __name__=='__main__':
    run('cloud_cover',[401,553],.25,compute,'%',{'method':'ifs_native_total_or_gfs_experimental_maximum_random_sampled_isobaric_levels','gfs_pressure_range_hpa':[100,1000]})
