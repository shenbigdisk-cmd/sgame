"""Regenerate the compact data bundle from the attributed source snapshot.

Usage (from repository root): python gta/tools/prepare-melbourne.py /path/to/melbourne-rail-explorer
"""
import json, math, sys
from pathlib import Path
R = str(Path(sys.argv[1]).resolve()) + '/'
origin=[144.96744388,-37.81743988]
def project(lon,lat):
 e=(lon-origin[0])*87939;s=-(lat-origin[1])*111320
 return [round(2040+1.34*(.938*e-.346*s),1),round(1510+1.16*(.346*e+.938*s),1)]
d=json.load(open(R+'public/data/buildings.json'));out=[]
for b in d['buildings']:
 if b['base']>3 or b['kind'] not in ('Structure','Building'):continue
 ring=[project(144.9671+p[0]/87939,-37.8183-p[1]/111320) for p in b['ring']]
 xs=[p[0] for p in ring];ys=[p[1] for p in ring]; w=max(xs)-min(xs);h=max(ys)-min(ys)
 if not(100<sum(xs)/len(xs)<3400 and 100<sum(ys)/len(ys)<2400) or w<7 or h<7 or w>180 or h>180:continue
 out.append({'p':ring,'h':round(min(b['height'],80))})
raw=json.load(open(R+'src/data/corridor-source.json'));roads=[]
for f in raw['layers']['roads']['features']:
 name=f['properties'].get('ezi_road_name',''); typ=f['geometry']['type'];
 if typ!='LineString' or not(name.startswith('LITTLE ') or name.endswith(' LANE') or name.endswith(' PLACE')):continue
 pts=[project(*p) for p in f['geometry']['coordinates']]
 if any(0<x<3500 and 0<y<2500 for x,y in pts):roads.append({'name':name,'p':pts})
river=json.load(open(R+'src/data/river-source.json'))['geometry']['coordinates'][0]
river=[project(*p) for p in river]
geo={'footprints':out,'lanes':roads,'river':river}
with open('gta/data/melbourne-geography.js','w') as f:f.write("'use strict';\n// Derived from CC BY 4.0 datasets; see data/ATTRIBUTION.md.\nconst MELBOURNE_GEO = "+json.dumps(geo,separators=(',',':'))+';\nif (typeof module !== \'undefined\') module.exports = MELBOURNE_GEO;\n')
print('shapes',len(out),'lanes',len(roads),'river',len(river))
