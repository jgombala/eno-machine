"""Private probes using reference magnitudes and independently generated phase."""
from pathlib import Path
import argparse
import subprocess

import numpy as np
import soundfile
from scipy import fft, ndimage, signal

WORK = Path(".cache/obliq-telemetry-density")
FILES = Path("_docs/obliq_magenta_spike/telemetry-reset")
RATE = 48_000


def integrated(path):
    result = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", str(path),
                             "-af", "ebur128=metadata=1,ametadata=print:key=lavfi.r128.I:file=-",
                             "-f", "null", "-"], check=True, text=True, capture_output=True)
    return float(result.stdout.rsplit("lavfi.r128.I=", 1)[1].splitlines()[0])


class Transform:
    def __init__(self, length, size, hop, nfft):
        self.length, self.size, self.hop, self.nfft = length, size, hop, nfft
        self.count = (length + hop - 1) // hop + 1
        self.padded = (self.count - 1) * hop + size
        self.win = signal.windows.hann(size, sym=False).astype(np.float32)
        indices = np.arange(self.count) * hop
        denom = np.zeros(self.padded, dtype=np.float32)
        for start in indices:
            denom[start:start + size] += self.win**2
        self.incidence = np.maximum(denom[size // 2:size // 2 + length], 1e-8)

    def forward(self, wave):
        padded = np.pad(wave, (self.size // 2, self.padded - self.size // 2 - self.length))
        windows = np.lib.stride_tricks.sliding_window_view(padded, self.size)[::self.hop]
        return fft.rfft(windows * self.win, n=self.nfft, axis=-1, workers=4)

    def inverse(self, spectra):
        segments = fft.irfft(spectra, n=self.nfft, axis=-1, workers=4)[:, :self.size] * self.win
        reconstructed = np.zeros(self.padded, dtype=np.float32)
        # Accumulate nonoverlapping frames of each offset in a single vector operation.
        for lane in range(self.size // self.hop):
            offset = lane * self.hop
            partial = segments[lane::self.size // self.hop].ravel()
            reconstructed[offset:offset + len(partial)] += partial
        return reconstructed[self.size // 2:self.size // 2 + self.length] / self.incidence


def synthesize(transform, magnitudes, initial, steps, mode):
    projection = transform.forward(initial)
    previous = np.zeros_like(projection)
    for step in range(steps):
        phase = projection - .58 * previous
        phase /= np.maximum(1e-10, np.abs(phase))
        guess = transform.inverse(magnitudes * phase)
        if step + 1 == steps:
            return guess
        previous, projection = projection, transform.forward(guess)
        if (step + 1) % 30 == 0:
            relative = np.abs(np.abs(projection) - magnitudes)
            print(mode, step + 1, "relative magnitude L1", round(float(relative.sum() / magnitudes.sum()), 4), flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["bands", "magnitude", "texture"], required=True)
    parser.add_argument("--steps", type=int, default=100)
    parser.add_argument("--size", type=int, default=2048)
    parser.add_argument("--seed", type=int, default=6704)
    args = parser.parse_args()
    ref, rate = soundfile.read(FILES / "reset-reference.wav", dtype="float32")
    prior, rate2 = soundfile.read(FILES / "break-grit-industrial.wav", dtype="float32")
    assert rate == rate2 == RATE and ref.shape == prior.shape
    ref_ms = (ref[:, 0] + ref[:, 1]) * .5, (ref[:, 0] - ref[:, 1]) * .5
    prior_ms = (prior[:, 0] + prior[:, 1]) * .5, (prior[:, 0] - prior[:, 1]) * .5
    transform = Transform(len(ref), args.size, args.size // 8, args.size * 2)
    rng = np.random.default_rng(args.seed)
    channels = []
    for i, (target_audio, original) in enumerate(zip(ref_ms, prior_ms)):
        magnitude = np.abs(transform.forward(target_audio))
        initial = rng.standard_normal(len(ref), dtype=np.float32) * .04
        if args.mode == "bands":
            # Estimate a spectral envelope on a coarse grid, independent of Listening Lab pixels.
            magnitude = np.sqrt(ndimage.gaussian_filter(magnitude**2, sigma=(2.8, 3.5)))
            initial += original
        elif args.mode == "texture":
            # Keep the openDAW sub's phase and low rhythmic carrier as the initial excitation.
            lowpass = signal.butter(4, 136, fs=rate, output="sos")
            initial += signal.sosfilt(lowpass, original).astype(np.float32)
        assert np.all(np.isfinite(magnitude))
        channels.append(synthesize(transform, magnitude, initial, args.steps, f"{args.mode}-{i}"))
    mid, side = channels
    output = np.column_stack((mid + side, mid - side))
    raw = WORK / f"{args.mode}-{args.size}-{args.seed}.float.wav"
    target = WORK / f"{args.mode}-{args.size}-{args.seed}.wav"
    soundfile.write(raw, output, RATE, subtype="FLOAT")
    gain = 10 ** ((-19.0 - integrated(raw))/20)
    assert np.max(np.abs(output)) * gain < .95
    soundfile.write(target, output * gain, RATE, subtype="PCM_24")
    print(target, flush=True)


if __name__ == "__main__":
    main()
