"""Partial-column water vapour integral, valid adjacent isobaric levels only."""
from encoder_common import *
def compute(g,t):
    g.units(spfhprs='kg/kg',pressfc='Pa'); ps=g.read('pressfc',t); total=np.zeros_like(ps); count=np.zeros_like(ps); prev=None
    for p in sorted(g.lev,reverse=True):
        q=g.read('spfhprs',t,p); valid=(ps>=p*100)&np.isfinite(q)&(q>=0)
        if prev is not None:
            p0,q0,v0=prev; ok=valid&v0; total[ok]+=(q0[ok]+q[ok])*.5*(p0-p)*100/9.80665; count[ok]+=1
        prev=p,q,valid
    return np.where(count>0,total,np.nan)
if __name__=='__main__':run('pwat',[401,553],.25,compute,'kg/m2',{'method':'partial_column_native_valid_isobaric_pairs_no_surface_extrapolation'})
