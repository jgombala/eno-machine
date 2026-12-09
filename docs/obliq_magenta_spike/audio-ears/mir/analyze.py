"""Measure the known Metro and Relay excerpts with local audio tools."""

import argparse
import json
from pathlib import Path
import sys

import numpy as np
from scipy import ndimage, signal


HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from compare import RATE, bandpass, cut, decode, embed_comparison, low_pulse, master

REPO = HERE.parents[3]
TONE = HERE.parent.parent / "metro-tone"
BEAT_SECONDS = 0.5
EXCERPT_SECONDS = 8
CLIPS = {
    "metro": (REPO / ".cache/relay-references/DdMYmpMOP0U.mp4", 0.020),
    "relay_baseline": (TONE / "tone-a.wav", 0.0),
    "relay_envelope": (TONE / "tone-c.wav", 0.0),
    "relay_hat_build": (TONE / "tone-d.wav", 0.0),
    "relay_hard_drive": (TONE / "tone-e.wav", 0.0),
}


def split_harmonic_percussive(audio):
    """Complementary median masks for sustained tones and short transients."""
    channels = audio.T
    settings = dict(fs=RATE, nperseg=2048, noverlap=1536)
    _, _, spectrum = signal.stft(channels, **settings)
    magnitude = np.sqrt(np.mean(np.abs(spectrum) ** 2, axis=0))
    sustained = ndimage.median_filter(magnitude, size=(1, 17)) ** 2
    transient = ndimage.median_filter(magnitude, size=(17, 1)) ** 2
    harmonic_mask = sustained / np.maximum(sustained + transient, 1e-16)
    harmonic = signal.istft(spectrum * harmonic_mask, **settings)[1].T[:len(audio)]
    return harmonic, audio - harmonic


def energy(audio, low, high):
    return float(np.mean(bandpass(audio.T, low, high) ** 2))


def offbeat_activity(percussive, phase):
    """Measure bright transients near the eighth-note offbeat across 16 beats."""
    audio = bandpass(percussive.T, 8000, 14000).T
    windows = []
    peaks = []
    for beat in np.arange(16) * BEAT_SECONDS + phase:
        first = round((beat + .235) * RATE)
        end = round((beat + .325) * RATE)
        window = audio[first:end]
        powers = np.mean(window.reshape(-1, 240, window.shape[1]) ** 2, axis=(1, 2))
        windows.append(float(np.mean(powers)))
        peaks.append(round((first + 240 * (np.argmax(powers) + .5)) / RATE, 4))
    first, second = (10 * np.log10(max(1e-16, np.mean(section))) for section in (windows[:8], windows[8:]))
    return {
        "window_ms_after_downbeat": [235, 325],
        "first_4s_dbfs": round(first, 2),
        "last_4s_dbfs": round(second, 2),
        "change_db": round(second - first, 2),
        "brightest_offbeat_times_s": peaks,
    }


def between_hits(harmonic, phase):
    audio = bandpass(harmonic.T, 2500, 8000).T
    windows = []
    for beat in np.arange(16) * BEAT_SECONDS + phase:
        for start, end in ((.100, .200), (.345, .445)):
            frames = audio[round((beat + start) * RATE):round((beat + end) * RATE)]
            windows.append(np.mean(frames ** 2))
    return round(float(10 * np.log10(max(1e-16, np.median(windows)))), 2)


def evaluate_clips(args):
    results = {}
    mixes = []
    pitch = None
    if args.pitch_model:
        from basic_pitch_probe import BasicPitchProbe
        pitch = BasicPitchProbe(args.pitch_model)
    for label, (path, phase) in CLIPS.items():
        audio = cut(decode(path), 0, EXCERPT_SECONDS)
        lufs = master(path)["lufs"]
        audio = audio * 10 ** ((-17 - lufs) / 20)
        harmonic, percussive = split_harmonic_percussive(audio)
        upper = energy(harmonic, 2500, 8000)
        middle = energy(harmonic, 300, 2500)
        results[label] = {
            "file": str(path.relative_to(REPO)),
            "duration_s": EXCERPT_SECONDS,
            "low_pulse": low_pulse(audio.mean(axis=1)),
            "harmonic_high_to_mid_db": round(10 * np.log10(max(upper, 1e-16) / max(middle, 1e-16)), 2),
            "harmonic_2_5_to_8_khz_between_hits_dbfs": between_hits(harmonic, phase),
            "percussive_offbeat_8_to_14_khz": offbeat_activity(percussive, phase),
        }
        if pitch:
            results[label]["pitched_candidates"] = pitch.transcribe(harmonic, RATE)
        mixes.append(audio)
    report = {"clips": results, "separation": "harmonic/percussive median masks", "analysis_target_lufs": -17}
    if args.musiccoca:
        report["embedding_comparison"] = embed_comparison(mixes, list(CLIPS), args.musiccoca)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--musiccoca", type=Path, help="Existing resources directory for the optional audio encoder")
    parser.add_argument("--pitch-model", type=Path, help="Spotify Basic Pitch TFLite checkpoint")
    parser.add_argument("--output", type=Path, default=HERE / "metro-relay.json")
    args = parser.parse_args()
    args.output.write_text(json.dumps(evaluate_clips(args), indent=2) + "\n")


if __name__ == "__main__":
    main()
