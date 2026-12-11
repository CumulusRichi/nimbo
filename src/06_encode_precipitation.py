"""Accumulation from initialization, not sum of forecast fields."""
from encoder_common import *
def compute(g,t):
    g.units(apcpsfc=('mm','kg/m^2')); a=g.read('apcpsfc',t)
    if g.times[t]==0: return np.zeros_like(a)
    return a
if __name__=='__main__':run('precipitation',[401,553],.25,compute,'mm',{'accumulation':'from_initialization_assumed_from_test_cycle_diagnostics'})
