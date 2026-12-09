"""Prepare a gain-matched audition from the raw reference and the fresh openDAW bounce."""

import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
STAGE = ROOT / ".cache/obliq-telemetry-reset"
sys.path.insert(0, str(HERE.parent / "audio-ears"))
from compare import RATE, bandpass, db_power, decode, master

SECONDS = 14.4


def integrated(path):
    result = subprocess.run([
        "ffmpeg", "-nostdin", "-v", "error", "-i", str(path), "-af",
        "ebur128=metadata=1,ametadata=print:key=lavfi.r128.I:file=-", "-f", "null", "-",
    ], check=True, capture_output=True, text=True)
    return float(result.stdout.rsplit("lavfi.r128.I=", 1)[1].strip())


def publish(source, break_grit=False):
    stage = STAGE.with_name("obliq-telemetry-break-grit") if break_grit else STAGE
    captures = stage / "captures"
    reference = HERE / "reset-reference.wav"
    raw_reference = reference if break_grit else stage / "raw-reference.wav"
    if not break_grit:
        subprocess.run(["ffmpeg", "-nostdin", "-y", "-v", "error", "-i", str(source),
                        "-map", "0:a:0", "-t", str(SECONDS), "-ar", str(RATE), "-ac", "2", "-c:a", "pcm_f32le",
                        str(raw_reference)], check=True)
    inputs = {"A": raw_reference, "B": captures / "reset.wav"}
    clean = decode(captures / "reset-clean-guitar.wav")
    wet = decode(inputs["B"])
    if wet.shape != (round(SECONDS * RATE), 2) or clean.shape != wet.shape:
        raise ValueError("Expected two complete stereo renders from openDAW")
    delta = float(db_power(np.mean((wet - clean)**2)))
    if delta < -48:
        raise ValueError(f"The two guitar drive stages changed too little ({delta:.1f} dBFS)")
    outputs = {"A": reference, "B": HERE / ("break-grit-industrial.wav" if break_grit else "reset-industrial.wav")}
    input_lufs = {name: integrated(path) for name, path in inputs.items()}
    target = min(-19, *(input_lufs[name] - master(path)["true_peak_dbtp"] - 2 for name, path in inputs.items()))
    if break_grit:
        no_grit = decode(captures / "reset-no-grit.wav")
        core = slice(round(9.16 * RATE), round(9.54 * RATE))
        tail = slice(round(9.46 * RATE), round(9.58 * RATE))
        match_gain = target - input_lufs["B"]
        grit_db = float(db_power(np.mean(bandpass((wet - no_grit).T, 4000, 8000).T[tail]**2))) + match_gain
        if grit_db < -55:
            raise ValueError(f"The grit track is too quiet in the pause ({grit_db:.1f} dBFS at 4–8 kHz)")
    info = {}
    for name, path in inputs.items():
        out = outputs[name]
        gain = target - input_lufs[name]
        if path != out:
            subprocess.run(["ffmpeg", "-nostdin", "-y", "-v", "error", "-i", str(path), "-af", f"volume={gain:.4f}dB",
                            "-c:a", "pcm_s24le", str(out)], check=True)
        samples = decode(out)
        lufs = integrated(out)
        true_peak = master(out)["true_peak_dbtp"]
        if samples.shape != wet.shape or abs(lufs - target) > .08 or true_peak > -1.5:
            raise ValueError(f"Invalid matched take {name}: {lufs} LUFS, {true_peak} dBTP")
        mid = samples.mean(axis=1)
        side = (samples[:, 0] - samples[:, 1]) * .5
        focus = slice(round(9.16 * RATE), round(9.54 * RATE))
        lead = slice(round(8.4 * RATE), round(8.8 * RATE))
        low = bandpass(mid, 32, 62)
        info[name] = {
            "lufs": lufs, "true_peak_dbtp": true_peak,
            "sub_dip_db": round(float(db_power(np.mean(low[focus]**2) / np.mean(low[lead]**2))), 2),
            "break_stereo_body_dbfs": round(float(db_power(np.mean(bandpass(side, 280, 950)[focus]**2))), 2),
            "break_centered_grit_dbfs": round(float(db_power(np.mean(bandpass(mid, 2800, 7000)[focus]**2))), 2),
        }
        if break_grit:
            def band_level(low, high, span):
                return round(float(db_power(np.mean(bandpass(samples.T, low, high).T[span]**2))), 2)

            info[name].update(break_low_dbfs=band_level(32, 120, core),
                              break_mid_dbfs=band_level(150, 1200, core),
                              late_break_grit_dbfs=band_level(4000, 8000, tail))
    shutil.copyfile(captures / "reset.odb", HERE / ("obliq-break-grit.odb" if break_grit else "obliq-industrial-study.odb"))
    result = {"openDAW": json.loads((captures / "browser-metrics.json").read_text()),
              "guitar_drive_bypass_delta_dbfs": round(delta, 2), "playback": info}
    if break_grit:
        result["late_break_grit_track_delta_dbfs"] = round(grit_db, 2)
    (HERE / ("break-grit-measurements.json" if break_grit else "measurements.json")).write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path, nargs="?", default=ROOT / ".cache/relay-references/DeTB8NtTvOj.mp4")
    parser.add_argument("--break-grit", action="store_true", help="Reuse the published Telemetry reference for the revised break")
    args = parser.parse_args()
    publish(args.reference, args.break_grit)
