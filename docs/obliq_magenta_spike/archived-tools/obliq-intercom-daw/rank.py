"""Level-match native DAW bounces before comparing exact Listening Lab cells."""
from pathlib import Path
import json, subprocess, sys
import numpy as np
import soundfile
from scipy import signal
sys.path.insert(0,'packages/oblique-web/scripts/spectral-reconstruction')
from run import loudness

folder=Path(sys.argv[1]).resolve()
reference=Path('_docs/obliq_magenta_spike/intercom-reconstruction/intercom-reference.wav').resolve()
scope=Path('.cache/obliq-intercom-reconstruction/scope.json').resolve()
target=loudness(reference)
level_dir=folder/'matched'
level_dir.mkdir(exist_ok=True)
ref,sr=soundfile.read(reference)

def signature(x):
    values=[]
    for band in [(32,120),(150,1200),(1200,2500),(2500,4500),(4500,8200),(8200,16000)]:
        filtered=signal.sosfilt(signal.butter(3,band,btype='bandpass',fs=sr,output='sos'),x,axis=0).reshape(16,24000,2)
        values.extend(10*np.log10(np.mean(filtered[:,start:end]**2))
            for start,end in [(0,4800),(5760,20160)])
    return np.array(values)

reference_signature=signature(ref)
files=[]
metrics={}
for source in sorted((folder/'captures').glob('take-*.wav')):
    target_file=level_dir/source.name
    original=soundfile.read(source)[0]
    assert original.shape==(384000,2) and np.isfinite(original).all()
    delta=target-loudness(source)
    assert np.abs(original).max()*10**(delta/20)<.999
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(source),'-af',f'volume={delta:.5f}dB',
                    '-c:a','pcm_s24le',str(target_file)],check=True)
    assert abs(loudness(target_file)-target)<.08
    rendered=soundfile.read(target_file)[0]
    acoustic=signature(rendered)
    metrics[str(target_file)]={'mean_band_balance_error_db':round(float(np.mean(abs(acoustic-reference_signature))),3),
      'band_signature_dbfs':np.round(acoustic,2).tolist(),'lufs':loudness(target_file)}
    files.append(str(target_file))
assert files
result=subprocess.run(['node','packages/oblique-web/scripts/spectral-reconstruction/score.mjs',str(scope),str(reference),*files],
    check=True,text=True,capture_output=True)
rows=[]
for line in result.stdout.splitlines():
    row=json.loads(line)
    row.update(metrics[row['file']])
    normalized_distance=max(row[k]['meanAbsoluteErrorDb'] for k in ['full','focus'])
    row['exact_gate_percent']=min(row[k][j] for k in ['full','focus'] for j in ['exact','exactAboveFloor'])
    rows.append(row)
summary={'reference_band_signature_dbfs':np.round(reference_signature,2).tolist(),
         'primary_gate_threshold_percent':98.,'gate_passed':any(r['exact_gate_percent']>98 for r in rows),
         'ranked':sorted(rows,key=lambda r:-r['exact_gate_percent'])}
(folder/'scores.json').write_text(json.dumps(summary,indent=2)+'\n')
for row in summary['ranked']:
    print(Path(row['file']).name, 'full/focus',row['full']['exact'],row['focus']['exact'], 'gate',row['exact_gate_percent'],
          'balance error',row['mean_band_balance_error_db'], 'within 3dB',row['full']['withinThreeDb'])
