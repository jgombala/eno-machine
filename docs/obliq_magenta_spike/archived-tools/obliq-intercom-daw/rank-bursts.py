import importlib
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter,sosfilt
m=importlib.import_module('measure-pressure')
rate=48000
root=m.work/'captures'
ref=m.source
old=Path('_docs/obliq_magenta_spike/red-desert-original/fault-pressure.wav')
probes=[(2000,4500),(4000,9000),(7000,14000)]
levels={}

def read(path,norm=True):
    x,r=sf.read(path)
    assert x.shape==(691200,2) and r==rate and np.isfinite(x).all()
    if norm:
        level=m.loudness(path)[0]
        levels[path.name]=level
        x=x*10**((-19.03-level)/20)
    return x

def band(x,span):
    return sosfilt(butter(4,span,fs=rate,btype='bandpass',output='sos'),x,axis=0)

def features(a):
    features=[]
    for span in probes:
        windows=band(a,span).reshape(-1,480,2)
        energy=m.rms(windows,axis=(1,2))
        normal=np.r_[energy[15:851],energy[985:1410]]
        med=np.percentile(normal, [10,50,90,97])
        features.append([*med, np.percentile(normal,95)-med[1], m.rms(windows[840:900]),m.rms(windows[915:960])])
    return np.asarray(features)
target=features(read(ref))
baseline=read(root/'bursts-0.wav',False)
anchor=band(baseline,(25,55))
def residual(path):
    data=read(path)
    candidate=features(data)
    print(path.name,'LUFS',levels[path.name],'feature error',np.mean(abs(candidate-target),axis=1).round(2),
          'mean:',round(float(np.mean(abs(candidate-target))),2),
          'top contrast:',round(candidate[-1,4],2),'top peak:',round(candidate[-1,3],2),'quiet top:',round(candidate[-1,0],2))
    if path.name.startswith('bursts-'):
        dry=root/(path.name.replace('bursts-','bursts-clean-'))
        if dry.exists():
            x=read(path,False)
            lo=band(x,(25,55))
            d=band(x-read(dry,False), (3500,14000))
            parts=[(0,8.6),(8.6,9.12),(9.15,9.6),(9.66,14.4)]
            print('  clipped-vs-bypass residual and band-level differences:',round(m.rms(d),2),
                  [round(float(m.rms(lo[int(a*rate):int(b*rate)])-m.rms(anchor[int(a*rate):int(b*rate)])),4) for a,b in parts])
            print('  sub residual vs original:',round(m.rms(lo-anchor),2))
print('Ref', target.round(2))
for path in [old,*sorted(root.glob('bursts-[1-7].wav'))]:
    residual(path)
