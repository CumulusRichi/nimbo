"""Lowest resolved 0 C crossing in valid adjacent isobaric levels; km gpm."""
from encoder_common import *
def compute(g,t):
    g.units(tmpprs='K',hgtprs='gpm',pressfc='Pa'); ps=g.read('pressfc',t,step=2); a=np.full_like(ps,np.nan); prev=None
    for p in sorted(g.lev,reverse=True):
        h=g.read('hgtprs',t,p,2); v=g.read('tmpprs',t,p,2)-273.15; good=(ps>=100*p)&np.isfinite(h)&np.isfinite(v)
        if prev is not None:
            h0,v0,g0=prev; ok=good&g0&(h>h0)&np.isnan(a)&((v0*v<=0)&(v0!=v)); a[ok]=(h0[ok]-v0[ok]*(h[ok]-h0[ok])/(v[ok]-v0[ok]))/1000
        prev=h,v,good
    return a
if __name__=='__main__':run('freezing_level',[201,277],.5,compute,'km',{'method':'lowest_resolved_crossing_no_surface_extrapolation'})
