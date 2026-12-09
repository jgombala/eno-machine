import json,sys,subprocess
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import butter,sosfilt,welch

data=Path('_docs/obliq_magenta_spike')
source=data/'telemetry-reset/reset-reference.wav'
previous=data/'red-desert-original/heat-sink.wav'
work=Path('.cache/obliq-intercom-daw')
bands=[(25,55),(55,100),(100,180),(180,350),(350,750),(750,1550),(1550,3400),(3400,7000),(7000,14000)]
windows=[(0,14.4),(7.8,8.75),(8.75,9.15),(9.15,9.6),(9.6,10.6)]
rate=48000

def loudness(path):
    result=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-i',str(path),'-t','14.4','-af',
        'loudnorm=I=-19:TP=-1.2:LRA=8:print_format=json','-f','null','-'],
        capture_output=True,text=True,check=True)
    report=json.JSONDecoder().raw_decode(result.stderr[result.stderr.rfind('{'):])[0]
    return tuple(float(report[field]) for field in ['input_i','input_tp'])

def rms(wave,axis=None):
    return 20*np.log10(np.sqrt(np.mean(wave**2,axis=axis))+1e-10)

def scan(path,level=-19):
    wave,sr=sf.read(path)
    assert sr==rate and len(wave)>=691200 and wave.ndim==2 and np.isfinite(wave).all()
    original_db,original_peak=loudness(path)
    wave=wave[:691200]*10**((level-original_db)/20)
    f,p=welch(wave.mean(axis=1),sr,nperseg=32768)
    row=[]
    for lo,hi in bands:
        y=sosfilt(butter(3,[lo,hi],fs=sr,btype='bandpass',output='sos'),wave,axis=0)
        env=rms(y.reshape(144,4800,2),axis=(1,2))
        row.append({
            "band_hz":[lo,hi],
            "windows_dbfs":[round(float(rms(y[int(a*sr):int(b*sr)])),2) for a,b in windows],
            "image_side_dbfs":round(float(rms(np.diff(y,axis=1)/2)),2),
            "p10_p90_dbfs":np.round(np.quantile(env,[.1,.9]),2).tolist(),
        })
    sub=f[(f>25)&(f<55)][p[(f>25)&(f<55)].argmax()]
    return {"name":path.name,"raw_lufs":original_db,"raw_peak_db":original_peak,"carrier_hz":float(sub),"bands":row}

def differences(ref,item):
    rms_values=lambda entry: np.array([band["windows_dbfs"] for band in entry["bands"]])
    quantiles=lambda entry: np.array([band["p10_p90_dbfs"] for band in entry["bands"]])
    balance=np.abs(rms_values(item)-rms_values(ref))
    quantile_error=np.abs(quantiles(item)-quantiles(ref)).mean()
    return {"balance_error_db":round(float(balance.mean()),2),"full_error_db":round(float(balance[:,0].mean()),2),
            "break_error_db":round(float(balance[:,3].mean()),2),"upper_error_db":round(float(balance[7:].mean()),2),
            "dynamic_distribution_error_db":round(float(quantile_error),2)}

if __name__=='__main__':
    ref=scan(source)
    rows=[]
    print("Reference",ref["raw_lufs"],[x["windows_dbfs"] for x in ref["bands"]])
    for path in [previous,*sorted((work/'captures').glob("pressure-*.wav"))]:
        item=scan(path)
        item["difference"]=differences(ref,item)
        print(item["name"],"loudness/peak",item["raw_lufs"],item["raw_peak_db"],"f",round(item["carrier_hz"],2),item["difference"])
        print(np.array([x["windows_dbfs"] for x in item["bands"]]))
        rows.append(item)
    (work/'pressure-metrics.json').write_text(json.dumps({"reference":ref,"windows":windows,"renders":rows},indent=2)+"\n")
