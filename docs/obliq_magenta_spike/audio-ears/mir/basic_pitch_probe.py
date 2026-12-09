"""Local note candidates from the Spotify Basic Pitch v0.4.0 Lite checkpoint.

The model and its input geometry come from Spotify AB's Apache-2.0 release
(https://github.com/spotify/basic-pitch/tree/9991303/basic_pitch).
The decoder here uses only explicit onset peaks and sustained note activation.
"""

import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess

from ai_edge_litert.interpreter import Interpreter
import numpy as np
from scipy.signal import find_peaks, resample_poly


MODEL_RATE = 22050
FRAME_HOP = 256
WINDOW_SAMPLES = 2 * MODEL_RATE - FRAME_HOP
OVERLAP_FRAMES = 30
EDGE_FRAMES = OVERLAP_FRAMES // 2
WINDOW_HOP = WINDOW_SAMPLES - OVERLAP_FRAMES * FRAME_HOP
MIN_MODEL_MIDI = 21
DEFAULT_MODEL = Path(__file__).resolve().parents[4] / ".cache/obliq-mir/nmp-0.4.0.tflite"
OFFICIAL_SHA256 = "3db297d54af8e01c6e5618245c956b1d71b6a2b978cb2dedb527173186552676"


class BasicPitchProbe:
    def __init__(self, model_path=DEFAULT_MODEL):
        model = Path(model_path).read_bytes()
        self.model_sha256 = hashlib.sha256(model).hexdigest()
        if self.model_sha256 != OFFICIAL_SHA256:
            raise ValueError("Expected Spotify's Basic Pitch v0.4.0 ICASSP 2022 Lite checkpoint")
        self._engine = Interpreter(model_content=model, num_threads=2)
        self._predict = self._engine.get_signature_runner()

    def _activations(self, mono):
        padded = np.pad(mono, (EDGE_FRAMES * FRAME_HOP, WINDOW_SAMPLES))
        times, frames, onsets = [], [], []
        input_ = np.zeros((1, WINDOW_SAMPLES, 1), dtype=np.float32)
        for start in range(0, len(mono), WINDOW_HOP):
            input_[0, :, 0] = padded[start:start + WINDOW_SAMPLES]
            output = self._predict(input_2=input_)
            stable = slice(EDGE_FRAMES, -EDGE_FRAMES)
            frames.append(output["note"][0, stable].copy())
            onsets.append(output["onset"][0, stable].copy())
            # Map each retained activation to the audio position of its window.
            times.append((start + np.arange(len(frames[-1])) * FRAME_HOP) / MODEL_RATE)

        time = np.concatenate(times)
        count = np.searchsorted(time, len(mono) / MODEL_RATE)
        return time[:count], np.concatenate(frames)[:count], np.concatenate(onsets)[:count]

    def transcribe(self, samples, rate, *, min_midi=21, max_midi=108):
        """Return estimated note events. Model activations are not calibrated probabilities."""
        mono = np.asarray(samples, dtype=np.float32)
        if mono.ndim == 2:
            mono = mono.mean(axis=1)
        if mono.ndim != 1 or not np.all(np.isfinite(mono)) or rate <= 0:
            raise ValueError("Expected finite mono or frame-by-channel audio with a positive sample rate")
        if not MIN_MODEL_MIDI <= min_midi <= max_midi <= 108:
            raise ValueError("MIDI limits must be in the range 21–108")
        if not len(mono):
            return []
        duration = len(mono) / rate
        if rate != MODEL_RATE:
            divisor = math.gcd(rate, MODEL_RATE)
            mono = resample_poly(mono, MODEL_RATE // divisor, rate // divisor)

        time, notes, onsets = self._activations(mono)
        candidates = []
        for midi in range(min_midi, max_midi + 1):
            note = notes[:, midi - MIN_MODEL_MIDI]
            onset = onsets[:, midi - MIN_MODEL_MIDI]
            # Keep onsets separated by at least ~47 ms to avoid duplicate peaks.
            starts = find_peaks(np.pad(onset, (1, 0)), height=0.5, distance=4)[0] - 1
            for index, start in enumerate(starts):
                stop = int(starts[index + 1]) if index + 1 < len(starts) else len(notes)
                if np.max(note[start:min(start + 5, stop)], initial=0) < 0.3:
                    continue
                end = start + 1
                while end < stop and (end < start + 3 or np.max(note[end:min(end + 3, stop)]) >= 0.3):
                    end += 1
                end_s = min(duration, float(time[end]) if end < len(time) else duration)
                if end_s - float(time[start]) < 0.055:
                    continue
                candidates.append({
                    "start_s": round(float(time[start]), 4),
                    "end_s": round(end_s, 4),
                    "midi": midi,
                    "activation": round(float(np.mean(note[start:end])), 3),
                    "onset_activation": round(float(onset[start]), 3),
                })
        return sorted(candidates, key=lambda event: (event["start_s"], event["midi"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio", type=Path)
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--min-midi", type=int, default=21)
    parser.add_argument("--max-midi", type=int, default=108)
    args = parser.parse_args()
    pcm = subprocess.run([
        "ffmpeg", "-v", "error", "-i", str(args.audio), "-map", "0:a:0",
        "-ar", str(MODEL_RATE), "-ac", "1", "-f", "f32le", "-",
    ], capture_output=True, check=True).stdout
    probe = BasicPitchProbe(args.model)
    candidates = probe.transcribe(np.frombuffer(pcm, "<f4"), MODEL_RATE, min_midi=args.min_midi, max_midi=args.max_midi)
    print(json.dumps({"model_sha256": probe.model_sha256, "candidates": candidates}, indent=2))
