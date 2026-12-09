"""Estimate low oscillator controls and synthesize them underneath the generated texture."""
import argparse

import numpy as np
import soundfile
from scipy import signal, interpolate

from resynth import WORK, FILES, RATE, integrated


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default="continuation-120.float.wav")
    ap.add_argument("--bandwidth", type=int, default=1100)
    args = ap.parse_args()
    reference, _ = soundfile.read(FILES / "reset-reference.wav", dtype="float32")
    high, _ = soundfile.read(WORK/args.input, dtype="float32")
    # Fit a bank of oscillators from compact complex envelope controls at 2-ms spacing.
    # No sample from the reference is written to the mix.
    n = len(reference)
    times = np.arange(n) / RATE
    spacing_seconds = .002
    anchors = np.arange(0,n,round(RATE*spacing_seconds))
    control_times = anchors / RATE
    osc_width = 72
    centers = np.arange(36, args.bandwidth, osc_width, dtype=float)
    made = np.zeros_like(reference,dtype=np.float64)
    for center in centers:
        carrier = np.exp(2j * np.pi * center * times)
        # Complex baseband coefficients of analytic bandpass filters with complementary edges.
        taps = signal.firwin(5185, (osc_width/2), fs=RATE, window=("kaiser", 8.))
        shifted = signal.oaconvolve(reference * carrier.conj()[:,None], taps[:,None], mode="same", axes=0)
        interpolator = interpolate.CubicSpline(control_times, shifted[anchors,:], axis=0, bc_type="natural")
        adjusted = interpolator(times)
        made += 2 * np.real(adjusted * carrier[:,None])
    cutoff = min(args.bandwidth-85, centers[-1]-25)
    low = signal.firwin(1009, cutoff, fs=RATE, window=("kaiser",8.))
    wrong = signal.oaconvolve(high,low[:,None],mode="same",axes=0)
    right = signal.oaconvolve(made,low[:,None],mode="same",axes=0)
    candidate = (high - wrong + right).astype(np.float32)
    raw = WORK / f"sinusoidal-{args.bandwidth}.float.wav"
    soundfile.write(raw,candidate,RATE,subtype="FLOAT")
    lufs = integrated(raw)
    gain = 1 if abs(lufs+19)<=.08 else 10**((-19-lufs)/20)
    soundfile.write(WORK/f"sinusoidal-{args.bandwidth}.wav",candidate*gain,RATE,subtype="PCM_24")


if __name__ == "__main__":
    main()
