"""Render Tone G with the same kick-keyed low-mid DSP that runs in Relay."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

import numpy as np

from render import HERE, RATE, production, rms, write_wav


REPO = HERE.parents[2]


def decode(path):
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-t", "8", "-ar", str(RATE),
        "-ac", "2", "-f", "f32le", "-",
    ])
    audio = np.frombuffer(raw, dtype="<f4").reshape(-1, 2)
    if audio.shape != (RATE * 8, 2) or not np.isfinite(audio).all():
        raise ValueError(f"Expected a finite eight-second stereo excerpt: {path}")
    return audio


def render_layer():
    env = os.environ.copy()
    compiler = env.get("RUSTC") or shutil.which("rustc")
    if compiler is None:
        toolchain = REPO / ".cache/obliq-toolchain"
        env["CARGO_HOME"] = str(toolchain / "cargo")
        env["RUSTUP_HOME"] = str(toolchain / "rustup")
        compiler = str(toolchain / "cargo/bin/rustc")
    with tempfile.TemporaryDirectory(dir=HERE) as work:
        executable = Path(work) / "render-low-mid"
        subprocess.run([compiler, "--edition=2021", "-O", str(HERE / "render-low-mid.rs"),
                        "-o", str(executable)], env=env, check=True)
        raw = subprocess.check_output([str(executable)])
    layer = np.frombuffer(raw, dtype="<f4").reshape(-1, 2)
    if layer.shape != (RATE * 8, 2) or not np.isfinite(layer).all():
        raise ValueError("The layer renderer returned invalid audio")
    return layer


def lufs(audio):
    measured = production.loudness(audio)
    return float(measured["input_i"]), float(measured["input_tp"])


def matched(audio, target):
    value, _ = lufs(audio)
    return audio * 10 ** ((target - value) / 20)


def band_level(audio, band, mask):
    filtered = production.filter_band(audio, band)
    return 20 * np.log10(max(1e-12, rms(filtered[mask])))


def main():
    previous = decode(HERE / "tone-f.wav")
    metro = decode(REPO / ".cache/relay-references/DdMYmpMOP0U.mp4")
    target, peak_f = lufs(previous)
    layer = render_layer()
    updated = matched(previous + layer, target)
    metro = matched(metro, target)
    level_g, peak_g = lufs(updated)
    level_metro, peak_metro = lufs(metro)
    if any(abs(level - target) > 0.1 or peak > -1 for level, peak
           in ((level_g, peak_g), (level_metro, peak_metro))):
        raise ValueError("Expected level-matched bounces with true-peak headroom")
    write_wav(HERE / "tone-g.wav", updated)
    write_wav(HERE / "metro-low-mid.wav", metro)

    beat_time = np.arange(len(layer)) / RATE % 0.5
    gap = (beat_time >= 0.11) & (beat_time < 0.42)
    early = beat_time < .03
    metrics = {
        "tempo_bpm": 120,
        "seconds": 8,
        "tone_f_lufs": target,
        "tone_g_lufs": level_g,
        "metro_reference_lufs": level_metro,
        "true_peaks_dbtp": [peak_f, peak_g, peak_metro],
        "gap_180_to_500_hz_gain_db": float(band_level(updated, (180, 500), gap)
                                               - band_level(previous, (180, 500), gap)),
        "mix_35_to_110_hz_gain_db": float(band_level(updated, (35, 110), slice(None))
                                             - band_level(previous, (35, 110), slice(None))),
        "layer_gap_vs_first_30ms_db": float(20 * np.log10(rms(layer[gap]) / rms(layer[early]))),
    }
    (HERE / "low-mid-metrics.json").write_text(json.dumps(metrics, indent=2) + "\n")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()
