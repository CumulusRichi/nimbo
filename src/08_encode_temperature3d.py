"""Temperature volume at 0.5°, 500 m geopotential spacing; no extrapolation."""
from encoder_common import Grid, HEIGHTS, run, volume

def value(g,t,p):
    g.units(tmpprs='K')
    return g.read('tmpprs',t,p,2)-273.15

if __name__=='__main__':
    run('temperature_volume',[45,201,277],.5,lambda g,t:volume(g,t,value),'degC',{'heights':HEIGHTS.tolist()})
