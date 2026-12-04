from encoder_common import *
def value(g,t,p):
    g.units(tmpprs='K'); return g.read('tmpprs',t,p,2)-273.15
if __name__=='__main__':run('temperature3d',[45,201,277],.5,lambda g,t:volume(g,t,value),'degC',{'heights':HEIGHTS.tolist()})
