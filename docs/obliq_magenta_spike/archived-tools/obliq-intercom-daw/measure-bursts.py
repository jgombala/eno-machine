import glob,importlib,json
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter,sosfilt,find_peaks
m=importlib.import_module('measure-pressure')
paths=[m.source,Path('_docs/obliq_magenta_spike/red-desert-original/fault-pressure.wav'),
       *map(Path,sorted(glob.glob(str(m.work/'captures/bursts-*.wav'))))]
rate=48000
def signals(path):
    level,peak=m.loudness(path)
    wave,sr=sf.read(path)
    assert sr==rate and wave.shape==(691200,2) and np.isfinite(wave).all()
    return wave*10**((-19.03-level)/20),level,peak
def rms(x):
    return 20*np.log10(np.sqrt(np.mean(x*x,axis=-1))+1e-11)
for p in paths:
    wave,level,peak=signals(p)
    print(p.name,level,peak)
    for span in [(2000,4500),(4000,9000),(7000,14000)]:
        y=sosfilt(butter(3,span,fs=rate,btype='bandpass',output='sos'),wave.mean(axis=1))
        env=rms(y.reshape(-1,480))
        active=np.r_[env[15:851],env[985:1410]]
        idx,_=find_peaks(env[:800],prominence=4,distance=10)
        print(span, 'p10/50/90/97:',np.percentile(active,[10,50,90,97]).round(2),
             'crest:',round(float(np.percentile(active,95)-np.percentile(active,50)),2),
             '8.4–9.0 / 9.15–9.6:',m.rms(y[403200:432000]).round(2),m.rms(y[439200:460800]).round(2),
             'first attacks:',idx[:12]/100)
