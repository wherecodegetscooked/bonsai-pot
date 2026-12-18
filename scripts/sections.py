"""Independent probes through sliced frame slots, wall hooks and foot pads."""
from pathlib import Path
import sys, json, math
import numpy as np
import shapely as geo
from toolpaths import layers


def positions(span):
    return np.linspace(22-span/2, span/2-22, math.ceil((span-44)/68)+1)


def inspect(folder):
    layout = json.load(open(folder/'layout.json'))
    spec = layout['spec']
    wall, cap = spec['wall'], spec['cap']
    slots, hooks, pads, reliefs = [], [], [], []
    for index, parts in enumerate(layout['plates'], 1):
        dx, dy = [128-max(p[a]+p[b] for p in parts)/2 for a,b in [('x','w'),('y','l')]]
        for z,paths in layers(folder/('plate_%s.gcode'%index)):
            # Inspect first, middle and last slices of each individual part.
            selected = [p for p in parts if round(z*5) in
                        (1, round(p['bounds'][2]*2.5), round(p['bounds'][2]*5))
                        or (p['id']=='base' and round(z*5) in (round(cap*2.5),round(cap*5)))]
            if not selected:
                continue
            lines = geo.linestrings(paths[:,:4].reshape(-1,2,2))
            tree = geo.STRtree(lines)
            for part in selected:
                def distance(x,y):
                    if part['turn']:
                        x,y = -y,x
                    pos = geo.Point(dx+part['x']+part['w']/2+x, dy+part['y']+part['l']/2+y)
                    ids = tree.query(pos,predicate='dwithin',distance=3)
                    assert len(ids)
                    return min(geo.distance(pos,lines[ids])-paths[ids,4]/2)
                if part['id'] in ('base','frame'):
                    if z <= cap:
                        w,l = spec['width'],spec['length']
                        for sign in [-1,1]:
                            for x in positions(w):
                                slots.append(distance(x,sign*(l-wall)/2)-wall/2)
                            for y in positions(l):
                                slots.append(distance(sign*(w-wall)/2,y)-wall/2)
                    else:
                        def supports(span):
                            d = span/2-wall-5.6
                            n = math.ceil((2*d+spec['rib'])/(spec['floorBay']+spec['rib']))
                            return [-d-2.8,*np.linspace(-d-spec['rib']/2,d+spec['rib']/2,n+1)[1:-1],d+2.8]
                        for x in supports(spec['width']):
                            for y in supports(spec['length']):
                                pads.append(distance(x,y))
                else:
                    for pin in positions(part['bounds'][0]):
                        for sign in [-1,1]:
                            for end in [-1,1]:
                                # At the projection of the catch past the narrow neck.
                                hooks.append(distance(pin+sign*5.25,end*(spec['rise']/2+spec['shoulder']+.35)))
                                # Both channels must stay open beside each spring arm.
                                for depth in (1.2, spec['rootDepth']/2, spec['rootDepth']-.8):
                                    for offset in (2.4, 5.4):
                                        reliefs.append(2*distance(pin+sign*offset,end*(spec['rise']/2-depth)))
    print(folder.name, 'slot clearance', round(min(slots),3), round(max(slots),3),
          'hooks',len(hooks), 'feet',len(pads), 'relief width', round(min(reliefs),3),
          round(max(reliefs),3),flush=True)
    assert min(slots)>.15 and max(slots)<.45
    assert max(hooks)<.02 and max(pads)<.04
    assert min(reliefs)>1.1 and max(reliefs)<1.3


for arg in sys.argv[1:]:
    inspect(Path(arg))
