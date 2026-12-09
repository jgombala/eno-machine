from pathlib import Path
import sys

import numpy as np
from scipy import signal

sys.path.insert(0, "_docs/obliq_magenta_spike/audio-ears")
from compare import decode, master, bandpass, db_power, low_pulse, RATE

root = Path("_docs/obliq_magenta_spike/telemetry-reset")
for file in ("reset-reference.wav", "reset-industrial.wav"):
    path = root / file
    audio = decode(path)
    print(file, master(path))
    print("LOW PULSE", low_pulse(audio.mean(axis=1)))
    for low, high in ((32,120),(150,1200),(4000,8000),(8000,16000)):
        lane = bandpass(audio.T, low, high).T
        def energy(start, stop):
            return float(db_power(np.mean(lane[round(start*RATE):round(stop*RATE)]**2)))
        print((low,high), "pre/break/post", np.round([energy(8.1,9.16), energy(9.16,9.54), energy(9.54,10.5)], 1))
        step = RATE//200
        frame = np.mean(lane[:len(lane)//step*step].reshape(-1, step, 2)**2,axis=(1,2))
        def local_envelopes(start, stop):
            region = frame[round(200*start):round(200*stop)]
            return np.round(np.quantile(db_power(region),[.1,.5,.9]),1)
        print("envelope P10/50/90 0.5–8.9", local_envelopes(.5,8.9))
        if low==8000:
            vals=np.log(np.maximum(frame[100:1700],1e-13))
            vals -= vals.mean()
            correlation = signal.correlate(vals, vals, method="fft")
            normalized = correlation[len(vals)-1:] / correlation[len(vals)-1]
            peaks = signal.find_peaks(normalized[:250])[0]
            peaks = sorted([v for v in peaks if v>12], key=lambda v: normalized[v], reverse=True)[:6]
            print("HF envelope repeating intervals (s, autocorr):",[(round(i/200,3),round(float(normalized[i]),2)) for i in peaks])
