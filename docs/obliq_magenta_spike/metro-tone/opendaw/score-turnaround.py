"""Pick a filtered turnaround against the same openDAW phrase without a break."""

import importlib.util
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("finish_clip_one", HERE / "finish-clip-one.py")
finish = importlib.util.module_from_spec(spec)
spec.loader.exec_module(finish)
RATE = 48000
WINDOW = slice(round(4.44 * RATE), round(4.74 * RATE))
# The score favors a preserved body with an audible upper-frequency dip.
BANDS = {"body": (400, 1200), "upper": (2500, 8000)}
TARGET_DB = {"body": -2, "upper": -8}


def band_power(samples, band):
    filtered = sosfilt(butter(3, band, "bandpass", fs=RATE, output="sos"), samples, axis=0)
    return max(1e-16, finish.mean_square(filtered[WINDOW]))


def main():
    kick = finish.capture("clip-one-kick.wav")
    open_mix = finish.capture("turnaround-20000.wav")
    control = {name: band_power(open_mix - kick, band) for name, band in BANDS.items()}
    results = []
    sources = [("Hard mute", "clip-one-raw.wav")]
    for cutoff in (1100, 1700, 2500, 3300, 4100, 5000):
        sources.append((f"{cutoff} Hz", f"turnaround-{cutoff}.wav"))
    for label, filename in sources:
        samples = finish.capture(filename)
        measured = {
            name: 10 * np.log10(band_power(samples - kick, band) / control[name])
            for name, band in BANDS.items()
        }
        cost = sum(abs(measured[name] - target) for name, target in TARGET_DB.items())
        meets_target = -5 <= measured["body"] <= 1 and -13 <= measured["upper"] <= -5
        results.append({
            "id": label, "capture": filename, "relative_to_open_db": measured,
            "error_db": cost, "within_target": bool(meets_target),
        })
    eligible = [take for take in results if take["within_target"]]
    report = {
        "window_seconds": [4.44, 4.74],
        "target_db": TARGET_DB,
        "comparison": "Band power of the stereo mix minus the same kick-only render",
        "candidates": results,
        "selected": None,
    }
    if eligible:
        selected = min(eligible, key=lambda take: take["error_db"])
        source = finish.CAPTURES / selected["capture"]
        matched = finish.CAPTURES / "turnaround-matched.wav"
        baseline = finish.master(HERE / "clip-one.wav")
        gain = round(baseline["lufs"] - finish.master(source)["lufs"], 2)
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-i", str(source), "-af", f"volume={gain}dB",
            "-c:a", "pcm_s24le", str(matched),
        ], check=True)
        level = finish.master(matched)
        if abs(level["lufs"] - baseline["lufs"]) > .1 or level["true_peak_dbtp"] > -1:
            raise ValueError(f"Candidate failed loudness and true peak checks: {level}")
        matched.replace(HERE / "clip-one-turnaround.wav")
        report["selected"] = {"id": selected["id"], **level}
    (HERE / "turnaround-metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
