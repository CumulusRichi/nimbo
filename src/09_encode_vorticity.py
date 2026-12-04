"""Relative vorticity on sphere, computed at 0.25 degrees before decimation."""
from encoder_common import *
def value(g,t,p):
    g.units(ugrdprs='m/s',vgrdprs='m/s'); u=g.read('ugrdprs',t,p); v=g.read('vgrdprs',t,p); ps=g.read('pressfc',t); valid=ps>=p*100; u=np.where(valid,u,np.nan); v=np.where(valid,v,np.nan); c=np.cos(np.deg2rad(np.linspace(-70,30,401)))[:,None]; d=np.deg2rad(.25); z=(np.gradient(v,d,axis=1)-np.gradient(u*c,d,axis=0))/(6371000*c); z[~valid]=np.nan; return (z*1e5)[::2,::2]
if __name__=='__main__':run('vorticity',[45,201,277],.5,lambda g,t:volume(g,t,value),'1e-5 s-1',{'heights':HEIGHTS.tolist()})
