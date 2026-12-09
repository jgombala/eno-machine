"""Alternate continuous waveform consistency and mel-energy projections."""
import argparse
import math

import numpy as np
import soundfile
from scipy import fft, signal, sparse

from resynth import WORK, FILES, RATE, integrated

SIZE, NFFT, BANDS = 2048, 4096, 180
QUANT = 66/255


def filters():
    mel = lambda hz: 2595 * np.log10(1 + hz / 700)
    centers = np.linspace(mel(32), mel(16000), BANDS + 1)
    step = centers[1] - centers[0]
    centers = (centers[:-1] + centers[1:]) / 2
    indices, values, offsets = [], [], [0]
    for center in centers:
        left, peak, right = 700 * (10 ** ((center + np.array([-step,0,step]))/2595) - 1) * NFFT / RATE
        bins = np.arange(math.ceil(left), math.floor(right)+1)
        weights = np.where(bins <= peak, (bins-left)/(peak-left), (right-bins)/(right-peak))
        indices.extend(bins)
        values.extend(weights)
        offsets.append(len(indices))
    return sparse.csr_matrix((np.array(values, np.float32), indices, offsets), shape=(BANDS, NFFT//2+1))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--steps", type=int, default=180)
    parser.add_argument("--input", default="consensus-120.float.wav")
    args = parser.parse_args()
    raw, rate = soundfile.read(FILES / "reset-reference.wav", dtype="float32")
    candidate, _ = soundfile.read(WORK / args.input, dtype="float32")
    win = signal.windows.hann(SIZE, sym=True).astype(np.float32)
    watts_per_square = 1/(NFFT * np.sum(win**2))
    filterbank = filters()
    adjoint = filterbank.T.tocsr()
    weight_sum = np.maximum(np.asarray(adjoint.sum(axis=1)).ravel(), 1e-8)
    centers_for = lambda start, seconds: np.round((start + (np.arange(320)+.5)*seconds/320)*rate).astype(int)
    display_centers = set(centers_for(0,14.4)).union(centers_for(7.8,2.8))
    centers = np.array(sorted(display_centers.union(range(263,len(raw), 647))))
    frame_weights = np.array([7 if center in display_centers else .32 for center in centers], dtype=np.float32)
    pulse = np.arange(SIZE)[None,:] + centers[:,None]

    def forward(wave):
        extended = np.pad(wave.T, ((0,0),(SIZE//2,SIZE//2)))
        return fft.rfft(extended[:,pulse] * win, n=NFFT, axis=-1, workers=4)

    denom = np.zeros(len(raw) + SIZE, dtype=np.float32)
    for i, ix in enumerate(centers):
        denom[ix:ix+SIZE] += win**2 * frame_weights[i]
    denom = np.maximum(denom[SIZE//2:SIZE//2+len(raw)], 1e-10)

    def inverse(spectral):
        frames = fft.irfft(spectral, n=NFFT, axis=-1, workers=4)[:,:,:SIZE] * win
        out = np.zeros((2,len(raw)+SIZE), dtype=np.float32)
        for i, ix in enumerate(centers):
            out[:,ix:ix+SIZE] += frame_weights[i] * frames[:,i,:]
        return (out[:,SIZE//2:SIZE//2+len(raw)]/denom).T

    def mel_power(spectrum):
        return np.maximum((filterbank @ (np.abs(spectrum)**2).sum(0).T) * watts_per_square, 1e-12)

    goals = mel_power(forward(raw))
    targets = ((10*np.log10(goals)+84)/QUANT).round().clip(0,255)
    intended = np.array([center in display_centers for center in centers])
    target_db = 10 * np.log10(goals)
    midpoint = targets * QUANT - 84
    minimum = midpoint - .5 * QUANT
    maximum = midpoint + .5 * QUANT
    inward = .038
    minimum += np.minimum(inward, np.maximum(0, target_db-minimum)*.7)
    maximum -= np.minimum(inward, np.maximum(0, maximum-target_db)*.7)
    minimum = np.where(targets == 0, -150, minimum)
    maximum = np.where(targets == 255, 5, maximum)
    lower = 10**(np.where(intended, minimum, target_db - .65)/10)
    upper = 10**(np.where(intended, maximum, target_db + .65)/10)
    prior = candidate.copy()
    dual = np.zeros_like(forward(candidate))
    for i in range(1,args.steps+1):
        coherent = forward(candidate)
        shifted = coherent + dual
        corrections = np.ones_like(shifted[0].real)
        power = (np.abs(shifted)**2).sum(axis=0).T
        for _ in range(8):
            measured = np.maximum((filterbank @ power) * watts_per_square, 1e-12)
            desired = np.clip(measured, lower, upper)
            errors = np.log(desired / measured).clip(-.55,.55)
            adjust = np.exp((adjoint @ errors) / weight_sum[:,None])
            corrections *= adjust.T
            power *= adjust
        projected_spectrum = shifted * corrections**.5
        next = inverse(projected_spectrum - dual)
        candidate = .99985 * next + .00015 * prior
        dual *= .9993
        dual += .54 * (forward(candidate) - projected_spectrum)
        if i % 30 == 0 or i == args.steps:
            raw_path = WORK / f"gradient-consensus-{i}.float.wav"
            export = WORK / f"gradient-consensus-{i}.wav"
            soundfile.write(raw_path, candidate, rate, subtype="FLOAT")
            lufs = integrated(raw_path)
            gain = 1 if abs(lufs+19) <= .08 else 10**((-19-lufs)/20)
            soundfile.write(export, candidate * gain, rate, subtype="PCM_24")
            exp = ((10*np.log10(mel_power(forward(candidate)))+84)/QUANT).round().clip(0,255)
            print(i, "exact against project grid", float((exp[:,intended] == targets[:,intended]).mean()), flush=True)


if __name__ == "__main__":
    main()
