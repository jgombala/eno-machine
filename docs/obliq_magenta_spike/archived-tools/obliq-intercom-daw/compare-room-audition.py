import argparse
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter, correlate, sosfilt

rate=48_000
audio_root=Path('_docs/obliq_magenta_spike/red-desert-original')
raw_root=Path('.cache/obliq-intercom-daw')
bands=[(28,90),(90,180),(180,350),(350,900),(900,2200),(2200,8000),(8000,15000)]
windows=[(0.18,1.75),(2.35,3.55),(3.55,5.95),(6.7,7.8),(8.2,9.8),(10.5,12.8),(13.25,14.3)]
def rms(a):return 20*np.log10(np.sqrt(np.mean(a*a))+1e-11)
def stereo(a):return rms((a[:,0]-a[:,1])*.5)-rms((a[:,0]+a[:,1])*.5)
def take(a,w):return a[int(w[0]*rate):int(w[1]*rate)]
def load(p):
 if p.suffix=='.f32':return np.fromfile(p,dtype='<f4').reshape(-1,2)
 a,r=sf.read(p);assert r==rate;return a
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument("candidate",type=Path)
 p.add_argument("--reference",type=Path,default=audio_root/'glass-chamber.wav')
 args=p.parse_args()
 x,y=load(args.reference),load(args.candidate)
 # Align on the first half second of sub and kick.
 extent=18_000
 probe=x[120:extent,0]
 reference=correlate(y[:extent+480,0],probe,mode='valid')
 lag=np.argmax(reference)-120
 x=x[max(-lag,0):]
 y=y[max(lag,0):]
 n=min(len(x),len(y))
 x,y=x[:n],y[:n]
 print('lag',lag,'full rms difference',round(rms(y)-rms(x),2),'relative null db',round(rms(x-y)-rms(x),2))
 for w in windows:
  print(w,'rms differences',np.round([rms(take(sosfilt(butter(3,b,fs=rate,btype='bandpass',output='sos'),y,axis=0),w))-rms(take(sosfilt(butter(3,b,fs=rate,btype='bandpass',output='sos'),x,axis=0),w)) for b in bands],1),
   'side',round(stereo(take(x,w)),1),round(stereo(take(y,w)),1))
 print('audio waveform correlation',np.corrcoef(x.flatten(),y.flatten())[0,1])
