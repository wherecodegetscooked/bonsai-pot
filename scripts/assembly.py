"""Check the indexed meshes read back from the export. Requires manifold3d and numpy."""
import sys, json, itertools, re
from pathlib import Path
from zipfile import ZipFile
import numpy as np
from manifold3d import Manifold, Mesh, Error

def check(folder):
    layout = json.load(open(folder/'layout.json'))
    parts = {}
    with ZipFile(str(folder)+'.3mf') as archive:
        for i,part in enumerate(itertools.chain(*layout['plates']),1):
            xml = archive.read('3D/Objects/object_%d.model'%i)
            vertices = np.array(re.findall(rb'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/>',xml),np.float32)
            faces = np.array(re.findall(rb'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/>',xml),np.uint32)
            assert np.isfinite(vertices).all()
            a,b,c = vertices[faces].transpose(1,0,2)
            assert np.linalg.norm(np.cross(b-a,c-a),axis=1).min()>0
            solid = Manifold(Mesh(vertices,faces))
            assert solid.status()==Error.NoError and solid.volume()>0 and len(solid.decompose())==1, (part['id'],solid.status())
            assert np.allclose(np.ptp(vertices,axis=0),part['bounds']) and vertices[:,2].min()==0
            parts[part['id']] = solid
    placed = []
    for obj in layout.get('assembly',[]):
        matrix = np.zeros((3,4))
        for i,axis in enumerate(obj['axes']):
            matrix[i,abs(axis)-1] = np.sign(axis)
        matrix[:,3] = obj['offset']
        placed.append(parts[obj['id']].transform(matrix))
    # Float32 coordinates of contacting faces can differ by a few microns.
    overlap = max((abs((a^b).volume()) for a,b in itertools.combinations(placed,2)),default=0)
    print(folder.name,len(parts),round(overlap,6),flush=True)
    assert overlap<.05

for folder in sys.argv[1:]:
    check(Path(folder))
