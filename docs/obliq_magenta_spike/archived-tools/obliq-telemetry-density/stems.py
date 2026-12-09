import sys
from pathlib import Path

import numpy as np
import soundfile
from scipy import signal

source = Path(sys.argv[1])
dest = Path(sys.argv[2])
mix, rate = soundfile.read(source, dtype="float32")
low = signal.oaconvolve(mix, signal.firwin(1801, 150, fs=rate)[:,None], mode="same", axes=0).astype(np.float32)
low_mid = signal.oaconvolve(mix, signal.firwin(641, 2850, fs=rate)[:,None], mode="same", axes=0).astype(np.float32)
mid = (low_mid - low).astype(np.float32)
high = (mix - low_mid).astype(np.float32)
assert np.max(abs(low+mid+high-mix)) < 2e-7
for name, samples in zip(("low", "mid", "texture"), (low, mid, high)):
    soundfile.write(dest/(name+".wav"), samples, rate, subtype="FLOAT")
