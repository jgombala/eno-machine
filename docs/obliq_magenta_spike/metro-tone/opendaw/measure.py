"""Loudness-match the private openDAW captures and measure their spectra."""
import json
import re
import subprocess
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt


HERE = Path(__file__).resolve().parent
CAPTURES = HERE.parents[3] / ".cache/obliq-waveshaper-proof/captures"
BANDS = {"2.5_to_8_khz": (2500, 8000), "4_to_10_khz": (4000, 10000), "35_to_110_hz": (35, 110)}
TARGET = -20.0


def loudness(path):
    output = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "loudnorm=print_format=json", "-f", "null", "-"],
        check=True, capture_output=True, text=True,
    )
    values = json.loads(re.findall(r"\{[^{}]+\}", output.stderr)[-1])
    return float(values["input_i"]), float(values["input_tp"])


def render(name):
    source = CAPTURES / f"waveshaper-{name}.wav"
    target = HERE / f"waveshaper-{name}.wav"
    level, _ = loudness(source)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(source), "-af", f"volume={TARGET - level}dB", "-c:a", "pcm_s24le", str(target)],
        check=True,
    )
    integrated, peak = loudness(target)
    rate, samples = wavfile.read(source)
    mono = samples.mean(axis=-1) * 10 ** ((TARGET - level) / 20)
    def dbfs(limits):
        filtered = sosfilt(butter(4, limits, fs=rate, btype="bandpass", output="sos"), mono)
        return float(20 * np.log10(np.sqrt(np.mean(filtered ** 2))))
    return {"integrated_lufs": integrated, "true_peak_dbtp": peak, "frames": len(samples),
            "band_dbfs": {name: dbfs(limits) for name, limits in BANDS.items()}}


report = {name: render(name) for name in ("bypass", "hardclip")}
report["hardclip_minus_bypass_db"] = {
    band: report["hardclip"]["band_dbfs"][band] - report["bypass"]["band_dbfs"][band] for band in BANDS
}
if abs(report["hardclip"]["integrated_lufs"] - report["bypass"]["integrated_lufs"]) > .1:
    raise RuntimeError(f"Comparison requires better loudness matching: {report}")
(HERE / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report, indent=2))
