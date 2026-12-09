"""Compare how the reference and the audition place energy around the break."""

import argparse
import json
from pathlib import Path
import sys

import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "audio-ears"))
from compare import RATE, bandpass, db_power, decode

BANDS = {
    "sub": (32, 62),
    "low_mid_texture": (280, 950),
    "upper_grit": (2800, 7000),
    "air": (7000, 14000),
}
WINDOWS = {
    "lead_in": (8.40, 8.88),
    "rest": (8.92, 9.00),
    "tail_during_sub_break": (9.16, 9.54),
    "bass_return": (9.75, 10.22),
}
DIAGNOSTIC_WINDOW = (7.8, 10.8)


def texture_profile(path):
    channels = decode(path)
    if len(channels) < round(max(end for _, end in WINDOWS.values()) * RATE):
        raise ValueError(f"Expected audio aligned to the full 14.4-second performance: {path}")
    left, right = channels.T
    mid, side = (left + right) * .5, (left - right) * .5
    profile = {label: {} for label in WINDOWS}
    for band, (low, high) in BANDS.items():
        filtered_mid = bandpass(mid, low, high)
        filtered_side = bandpass(side, low, high)
        for label, (start, end) in WINDOWS.items():
            section = slice(round(start * RATE), round(end * RATE))
            mid_db = float(db_power(np.mean(filtered_mid[section] ** 2)))
            side_db = float(db_power(np.mean(filtered_side[section] ** 2)))
            profile[label][band] = {
                "mid_dbfs": round(mid_db, 1),
                "side_dbfs": round(side_db, 1),
                "side_relative_to_mid_db": round(side_db - mid_db, 1),
            }
    return profile


def save_diagnostic_audio(path, directory, label):
    channels = decode(path)
    mid = channels.mean(axis=1)
    left, right = (bandpass(channel, *BANDS["low_mid_texture"]) for channel in channels.T)
    centered_grit = bandpass(mid, BANDS["upper_grit"][0], BANDS["air"][1])
    start, end = (round(time * RATE) for time in DIAGNOSTIC_WINDOW)
    # Use a single fixed lift for every file so level differences remain audible.
    gain = 10 ** (12 / 20)
    wavfile.write(directory / f"{label}-stereo-body.wav", RATE,
                  (np.column_stack((left[start:end], right[start:end])) * gain).astype(np.float32))
    wavfile.write(directory / f"{label}-centered-grit.wav", RATE,
                  (centered_grit[start:end] * gain).astype(np.float32))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path, nargs="?", default=HERE / "telemetry-room-reference.wav")
    parser.add_argument("audition", type=Path, nargs="?", default=HERE / "telemetry-room-voices.wav")
    parser.add_argument("--diagnostics", type=Path, help="Export the filtered listening excerpts")
    args = parser.parse_args()
    print(json.dumps({"windows_seconds": WINDOWS, "bands_hz": BANDS,
                      "reference": texture_profile(args.reference), "audition": texture_profile(args.audition)}, indent=2))
    if args.diagnostics:
        args.diagnostics.mkdir(parents=True, exist_ok=True)
        save_diagnostic_audio(args.reference, args.diagnostics, "reference")
        save_diagnostic_audio(args.audition, args.diagnostics, "audition")
