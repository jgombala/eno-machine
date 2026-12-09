import json,subprocess
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter,sosfilt
rate=48000
seconds=24*60/95
root=Path('.cache/obliq-intercom-daw')
source=root/'wobbles-analysis.wav'
windows=[(0.1,1.75),(2.35,3.55),(3.55,5.95),(6.7,7.8),(8.2,9.8),(10.5,12.8),(13.25,14.7)]
bands=[(29,90),(90,180),(180,350),(350,900),(900,2200),(2200,8000),(8000,15000)]
def levels(path):
    result=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-i',str(path),'-t',str(seconds),
       '-af','loudnorm=I=-19:TP=-1.2:LRA=8:print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
    data=json.JSONDecoder().raw_decode(result.stderr[result.stderr.rfind('{'):])[0]
    return float(data['input_i']),float(data['input_tp'])
def get(path):
    audio,sr=sf.read(path)
    assert sr==rate and audio.shape[1]==2 and np.isfinite(audio).all()
    assert len(audio)>=int(seconds*rate)
    return audio[:round(seconds*rate)]
def rms(a):return 20*np.log10(np.sqrt(np.mean(a*a))+1e-11)
def stereo(a):return rms((a[:,0]-a[:,1])*.5)-rms((a[:,0]+a[:,1])*.5)
def take(audio,t):return audio[int(t[0]*rate):int(t[1]*rate)]
def profile(path):
    a=get(path)
    level,peak=levels(path)
    a=a*10**((-19-level)/20)
    filters=[sosfilt(butter(3,band,fs=rate,btype='bandpass',output='sos'),a,axis=0) for band in bands]
    print(path.name,'Raw LUFS, peak:',level,peak)
    print('Band RMS per window:')
    print(np.round([[rms(take(y,t)) for y in filters] for t in windows],1))
    print('Side to mid', [round(stereo(take(a,t)),1) for t in windows])
    if 'glass-' in path.name:
        wet=get(path)
        index=path.stem.rsplit('-',1)[1]
        tail=(13.25,14.7)
        for check in ('room','drive'):
            cmp=path.parent/f'glass-no-{check}-{index}.wav'
            if cmp.exists():
                dry=get(cmp)
                print(check,'difference RMS:',round(rms(wet-dry),2),'tail rms Δ',round(rms(take(wet,tail))-rms(take(dry,tail)),2),
                      'unprocessed tail',round(rms(take(dry,tail)),1))
if __name__=="__main__":
    profile(source)
    for path in sorted((root/'captures').glob('glass-[0-7].wav')):
        profile(path)
