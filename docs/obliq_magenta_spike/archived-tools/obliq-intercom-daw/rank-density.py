import base64,importlib,json,subprocess
from pathlib import Path
import numpy as np
m=importlib.import_module('measure-pressure')
ref=m.scan(m.source)
paths=[m.source,m.previous]
paths.extend(m.work/'captures'/f'pressure-{i}.wav' for i in (10,12,13,14,15))
matched=[]
for i, p in enumerate(paths):
    out=m.work/f'density-{i}.wav'
    level,_=m.loudness(p)
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(p),'-t','14.4','-af',f'volume={-19.03-level}dB','-c:a','pcm_s24le',str(out)],check=True)
    matched.append(str(out))
grids=[]
for line in subprocess.run(['node',str(m.work/'plot-pressure.mjs'),*matched],capture_output=True,text=True,check=True).stdout.splitlines():
    g=json.loads(line)
    grids.append(np.frombuffer(base64.b64decode(g['pixels']),dtype=np.uint8).reshape(g['height'],g['width']).astype(float)*66/255.-84)
def profiles(g):
    sections=[g[i:i+45] for i in (0,45,90,135)]
    result=[]
    for section in sections:
        # Thresholds reveal persistent energy between transients and the hottest pixels.
        result.append([round(float(np.mean(section>x)*100),1) for x in (-72,-62,-52,-42)])
    return result
for path,grid in zip(paths,grids):
    v=m.scan(path)
    print(path.name, v['raw_lufs'],m.differences(ref,v), 'density by quartile',profiles(grid),
        'mean absolute log-mel offset',round(float(np.abs(grids[0]-grid).mean()),1))
