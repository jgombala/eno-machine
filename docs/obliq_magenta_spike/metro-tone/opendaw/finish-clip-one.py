"""Verify the openDAW break automation and match the audition to Tone G."""

import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
CAPTURES = HERE.parents[3] / ".cache/obliq-clip-one/captures"
sys.path.insert(0, str(HERE.parents[1] / "audio-ears"))
from compare import master


def capture(filename):
    rate, samples = wavfile.read(CAPTURES / filename)
    if rate != 48000 or samples.shape != (384000, 2) or not np.isfinite(samples).all():
        raise ValueError(f"Invalid stereo 48 kHz openDAW bounce: {filename}")
    return samples.astype(np.float64)


def mean_square(samples):
    return float(np.mean(samples ** 2))


def main():
    raw = CAPTURES / "clip-one-raw.wav"
    mix = capture(raw.name)
    kick = capture("clip-one-kick.wav")
    if any(mean_square(kick[frame:frame + 2400]) < 1e-5 for frame in range(0, len(kick), 24000)):
        raise ValueError("Expected all sixteen kicks on the 120 BPM grid")
    bounds = ((4.42, 4.78), (7.52, 7.98))
    reduction = []
    for first, last in bounds:
        window = slice(round(first * 48000), round(last * 48000))
        kick_power = mean_square(kick[window])
        residual = mean_square((mix - kick)[window])
        if kick_power < 1e-5 or residual > kick_power * 1e-4:
            raise ValueError(f"Kick-only check failed at {first}–{last} seconds: {kick_power=}, {residual=}")
        reduction.append(round(10 * np.log10(max(1e-16, residual / kick_power)), 2))
    if mean_square((mix - kick)[:4 * 48000]) < 1e-5:
        raise ValueError("OpenDAW rendered no audible music outside the breaks")

    reference = master(HERE.parent / "tone-g.wav")
    level = master(raw)
    gain = round(reference["lufs"] - level["lufs"], 2)
    output = CAPTURES / "clip-one-matched.wav"
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-i", str(raw), "-af", f"volume={gain}dB",
        "-c:a", "pcm_s24le", str(output),
    ], check=True)
    result = master(output)
    if abs(result["lufs"] - reference["lufs"]) > .1 or result["true_peak_dbtp"] > -1:
        raise ValueError(f"Unexpected level or true peak: {result}")

    output.replace(HERE / "clip-one.wav")
    metrics = json.loads((CAPTURES / "browser-metrics.json").read_text())
    metrics.update({
        "tone_g": reference,
        "clip_one": result,
        "post_render_gain_db": gain,
        "kick_only_checks": [
            {"seconds": window, "residual_relative_to_kick_db": difference}
            for window, difference in zip(bounds, reduction)
        ],
    })
    (HERE / "clip-one-metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
