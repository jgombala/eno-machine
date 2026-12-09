"""Compare the Metro and Relay E eight-second excerpts on the 120 BPM beat grid."""

import json
from pathlib import Path
import sys

import numpy as np

from analyze import split_harmonic_percussive

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from compare import RATE, bandpass, cut, db_power, decode, feature_stats, master

REPO = HERE.parents[3]
SOURCES = {
    "metro": (REPO / ".cache/relay-references/DdMYmpMOP0U.mp4", .020),
    "relay_e": (HERE.parent.parent / "metro-tone/tone-e.wav", 0.),
}
WINDOWS_S = ((.020, .070), (.100, .200), (.235, .325), (.345, .445))
BANDS_HZ = ((180, 500), (500, 2500), (2500, 8000), (8000, 14000))
TARGET_LUFS = -17


def distribution(audio, phase):
    frames_per_bin = round(.020 * RATE)
    power_by_bin = np.mean(audio.reshape(-1, frames_per_bin) ** 2, axis=1)
    downbeats = phase + np.arange(16) * .5
    folded = {}
    powers = []
    for first, last in WINDOWS_S:
        power = [np.mean(audio[round((beat + first) * RATE):round((beat + last) * RATE)] ** 2)
                 for beat in downbeats]
        powers.append(power)
        folded[f"{round(first * 1000)}–{round(last * 1000)}"] = round(float(db_power(np.median(power))), 2)
    late_minus_early = db_power(powers[-1]) - db_power(powers[0])
    return {
        "twenty_ms_bin_percentiles_dbfs": {
            f"p{p}": round(float(db_power(np.percentile(power_by_bin, p))), 2) for p in (10, 50, 90)
        },
        "median_power_by_ms_after_downbeat_dbfs": folded,
        "late_minus_early_paired_db": round(float(np.median(late_minus_early)), 2),
        "beats_with_late_above_early": int(np.count_nonzero(late_minus_early > 0)),
    }


def analyze(path, phase):
    mix = cut(decode(path), 0., 8.) * 10 ** ((TARGET_LUFS - master(path)["lufs"]) / 20)
    harmonic, _ = split_harmonic_percussive(mix)
    bands = {}
    for kind, samples in (("mix", mix), ("harmonic_proxy", harmonic)):
        mid = samples.mean(axis=1)
        side = (samples[:, 0] - samples[:, 1]) / 2
        bands[kind] = {
            f"{low}–{high} Hz": {
                "mid": distribution(bandpass(mid, low, high), phase),
                "side": distribution(bandpass(side, low, high), phase),
            }
            for low, high in BANDS_HZ
        }
    return {
        "input": str(path.relative_to(REPO)),
        "downbeat_phase_s": phase,
        "side_over_mid_db": feature_stats(mix)["side_over_mid_db"],
        "bands": bands,
    }


if __name__ == "__main__":
    report = {
        "analysis_target_lufs": TARGET_LUFS,
        "tempo_bpm": 120,
        "window_s": [0, 8],
        "approximate_separation": "harmonic/percussive median masks",
        "clips": {name: analyze(*source) for name, source in SOURCES.items()},
    }
    (HERE / "metro-fx.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
