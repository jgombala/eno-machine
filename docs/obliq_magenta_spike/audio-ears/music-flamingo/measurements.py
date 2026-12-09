"""Compare the local, level-matched Metro, Relay F and Relay G WAVs."""

import importlib.util
import json
from pathlib import Path
import sys

import numpy as np


HERE = Path(__file__).resolve().parent
MIR = HERE.parent / "mir"
sys.path.insert(0, str(MIR))
spec = importlib.util.spec_from_file_location("metro_fx", MIR / "metro-fx.py")
fx = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fx)

CLIPS = {
    "metro": ("metro-low-mid.wav", 0.020),
    "relay_f": ("tone-f.wav", 0.0),
    "relay_g": ("tone-g.wav", 0.0),
}
BANDS = ((180, 500), (500, 2500), (2500, 8000), (8000, 14000))
WINDOWS = ((0.015, 0.075), (0.115, 0.215), (0.225, 0.335), (0.345, 0.445))
STEREO_WINDOWS = ((4.63, 4.71), (4.76, 4.84))


def beat_windows(samples, phase):
    windows = [
        [np.mean(samples[round((beat + start) * fx.RATE):round((beat + end) * fx.RATE)] ** 2)
         for start, end in WINDOWS]
        for beat in phase + np.arange(16) * 0.5
    ]
    db = fx.db_power(windows)
    return {
        "windows_dbfs": np.round(db, 2).tolist(),
        "first4_medians_dbfs": np.round(np.median(db[:8], axis=0), 2).tolist(),
        "last4_medians_dbfs": np.round(np.median(db[8:], axis=0), 2).tolist(),
    }


def stereo_spot_checks(mix):
    checks = {}
    for low, high in BANDS:
        left, right = [fx.bandpass(channel, low, high) for channel in mix.T]
        checks[f"{low}-{high}"] = {}
        for start, end in STEREO_WINDOWS:
            window = slice(round(start * fx.RATE), round(end * fx.RATE))
            l, r = left[window], right[window]
            powers = {
                "stereo": (l ** 2 + r ** 2) / 2,
                "mid": ((l + r) / 2) ** 2,
                "side": ((l - r) / 2) ** 2,
            }
            checks[f"{low}-{high}"][f"{start}-{end}"] = {
                f"{name}_dbfs": round(float(fx.db_power(np.mean(power))), 2)
                for name, power in powers.items()
            }
    return checks


def analyze(name, phase):
    path = HERE.parents[1] / "metro-tone" / name
    mix = fx.cut(fx.decode(path), 0, 8)
    harmonic, percussive = fx.split_harmonic_percussive(mix)
    report = fx.analyze(path, phase)
    report["input_lufs"] = fx.master(path)["lufs"]
    report["stereo_spot_checks_hz_s"] = stereo_spot_checks(mix)
    report["by_beat_windows_ms_15_75_115_215_225_335_345_445"] = {
        label: {
            f"{low}-{high}": beat_windows(fx.bandpass(samples.mean(axis=1), low, high), phase)
            for low, high in BANDS
        }
        for label, samples in (
            ("mix", mix), ("harmonic_proxy", harmonic), ("percussive_proxy", percussive)
        )
    }
    return report


if __name__ == "__main__":
    measurements = {label: analyze(*clip) for label, clip in CLIPS.items()}
    (HERE / "measurements.json").write_text(
        json.dumps(measurements, indent=2, ensure_ascii=False) + "\n"
    )
