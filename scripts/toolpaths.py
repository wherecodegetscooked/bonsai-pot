"""Inspect extrusion moves from Studio, in local plate coordinates. Requires numpy and shapely 2."""
import json, re, sys
from pathlib import Path
import numpy as np
import shapely as geo

move = re.compile(r'([XYE])(-?\d*\.?\d+)')

def layers(path):
    x = y = z = 0
    width = .42
    paths = []
    active = False
    for line in open(path):
        if line.startswith('; CHANGE_LAYER'):
            if z:
                assert paths, (path, z)
                yield z, np.array(paths)
            paths = []
            active = False
        elif line.startswith('; Z_HEIGHT:'):
            z = float(line.split()[-1])
        elif line.startswith('; LAYER_HEIGHT:'):
            assert abs(float(line.split()[-1])-.2)<.001
        elif line.startswith('; LINE_WIDTH:'):
            width = float(line.split()[-1])
        elif line.startswith('; OBJECT_ID:'):
            active = True
        elif line.startswith('; FEATURE: Support'):
            raise ValueError('Support generated')
        elif line.startswith('; FEATURE: Custom'):
            active = False
        elif active and line.startswith(('G0 ', 'G1 ')):
            args = dict(move.findall(line))
            u, v = float(args.get('X', x)), float(args.get('Y', y))
            if float(args.get('E',0))>0 and (u!=x or v!=y):
                paths.append((x,y,u,v,width))
            x, y = u, v
    if paths:
        yield z, np.array(paths)

def field(parts, spec):
    dx, dy = [128-max(p[a]+p[b] for p in parts)/2 for a,b in [('x','w'),('y','l')]]
    centers, joins = [], {}
    for p in parts:
        def add(arr,u,v):
            x,y = (-v,u) if p['turn'] else (u,v)
            arr.append((dx+p['x']+p['w']/2+x,dy+p['y']+p['l']/2+y))
        # Base and walls can share a plate, with different layer schedules.
        courses = spec['floorLayers' if p['id']=='base' else 'sideLayers']
        probes = [[], []]
        for window in p.get('windows',[]):
            x,y = window['x'],window['y']
            for i in range(0,len(x),2):
                for j in range(0,len(y),2):
                    add(centers,(x[i]+x[i+1])/2,(y[j]+y[j+1])/2)
            for k,(a,b) in enumerate([(x,y),(y,x)]):
                for i in range(1,len(b)-1,2):
                    for sign in [-1,1]:
                        for edge,direction in [(a[0],-1),(a[-1],1)]:
                            for depth in [0,.12,.24,.36,.48]:
                                point = (edge+depth*direction,b[i]+.4+.19*sign)
                                add(probes[k],*point[::1-2*k])
        if probes[0]:
            layer = 0
            for k,count in enumerate(courses):
                for _ in range(count):
                    joins.setdefault(layer, []).extend(probes[k%2])
                    layer += 1
    return centers, joins

def polar(s):
    centers = []
    def pos(r,t):
        return (128+r*np.cos(t),128+r*np.sin(t))
    count = s['count']
    for prev,b in zip(s['radial'],s['radial'][1:]):
        if b['hole'] and not b['wire']:
            for i in range(0,count,b['group']):
                centers.append(pos((prev['to']+b['to'])/2,2*np.pi*(i+.7*b['group'])/count))
    wall = [pos((s['diameter']-s['wall'])/2,2*np.pi*(i+.7)/count) for i in range(count)]
    return centers,wall

def inspect(folder):
    result = json.load(open(folder/'result.json'))
    assert result['return_code']==0
    layout = json.load(open(folder/'layout.json'))
    s = layout['spec']
    flat = s['shape']=='rectangle'
    grams = seconds = probes = missed = 0
    gaps, vertical = [], []
    assert len(result['sliced_plates'])==len(layout['plates'])
    for plate,parts in zip(result['sliced_plates'],layout['plates']):
        grams += plate['filaments'][0]['total_used_g']
        seconds += plate['total_predication']
        assert len(plate['objects'])==len(parts)
        assert not plate['warning_message']
        path = folder/('plate_%s.gcode'%plate['id'])
        if flat:
            centers,joins = field(parts,s)
        else:
            centers,wall = polar(s)
            run = np.zeros(len(wall))
        clearance = np.full(len(centers),np.inf)
        for i,(z,paths) in enumerate(layers(path)):
            assert abs(z-(i+1)*.2)<.001 and paths[:,:4].min()>=5.9 and paths[:,:4].max()<=250.1, (folder,z,paths[:,:4].min(),paths[:,:4].max())
            if not centers: continue
            lines = geo.linestrings(paths[:,:4].reshape(-1,2,2))
            tree = geo.STRtree(lines)
            def distances(points):
                # A wider, more distant track may extend closer to the probe.
                probes_xy = geo.points(points)
                p, segment = tree.query(probes_xy, predicate='dwithin', distance=1.6)
                dist = geo.distance(probes_xy[p], lines[segment]) - paths[segment,4]/2
                out = np.full(len(points), np.inf)
                np.minimum.at(out, p, dist)
                return out
            if flat or z<=s['base']+.01:
                clearance = np.minimum(clearance,distances(centers))
            if flat and i in joins:
                d = distances(joins[i])
                missed += int((d>.02).sum())
                probes += len(d)
            elif not flat and z>s['base']+.01:
                opened = distances(wall)>.05
                vertical.extend(run[(~opened)&(run>0)])
                run = np.where(opened,run+.2,0)
        assert abs(z-max(p['bounds'][2] for p in parts))<.01
        gaps.extend(clearance*2)
    low, high = {'fine':(.8,1), 'medium':(1.2,1.8), 'coarse':(2,2.5)}[s['substrate']]
    assert gaps and min(gaps)>=low-.001 and max(gaps)<=high+.001, (folder,min(gaps),max(gaps))
    if flat:
        assert probes and not missed, (folder,missed,probes)
    else:
        assert len(vertical)==s['count']*((len(s['levels'])-4)//2)
        assert min(vertical)>=low-.001 and max(vertical)<=high+.001
    def summary(a):
        return [len(a), *np.round(np.percentile(a,[0,50,100]),3).tolist()]
    print(folder.name,len(layout['plates']),round(seconds/60),round(grams,1),summary(gaps),summary(vertical) if vertical else (missed,probes),flush=True)

if __name__ == '__main__':
    for name in sys.argv[1:]:
        inspect(Path(name))
