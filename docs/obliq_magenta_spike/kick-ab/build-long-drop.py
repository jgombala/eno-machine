"""Synthesize an original kick and match it to the room's recorded 808."""

import json
from pathlib import Path
import subprocess

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.signal import hilbert


HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[2] / "packages/oblique-engine/assets/relay"
SOURCE_RATE = 32_000
PLAYBACK_RATE = 48_000
BEAT_FRAMES = PLAYBACK_RATE // 2
BEATS = 16
KICK_GAIN = (112 / 127) * 0.69

PITCH_TIMES = np.array([0, 20, 60, 140, 210, 440]) / 1000
PITCH_HZ = np.array([260, 164, 82, 47, 43, 43])


def make_kick(frames):
    t = np.arange(frames) / SOURCE_RATE
    pitch = np.exp(PchipInterpolator(PITCH_TIMES, np.log(PITCH_HZ))(t))
    phase = (np.cumsum(pitch) - pitch[0]) * (2 * np.pi / SOURCE_RATE)
    attack = -np.expm1(-t / 0.00065)
    envelope = attack * np.exp(-t / 0.071)
    body = np.tanh(np.sin(phase) * (1.15 + 0.55 * np.exp(-t / 0.028))) * envelope
    click = 0.14 * attack * np.exp(-t / 0.0034) * (
        np.sin(2 * np.pi * 1_550 * t) + 0.3 * np.sin(2 * np.pi * 3_130 * t)
    )
    tail = np.minimum(1, (t[-1] - t) / 0.014)
    return tail * (body + click)


def measure(samples):
    # Match the room's linear resampling and render one unchanged hit per beat.
    position = np.arange(BEAT_FRAMES) * (SOURCE_RATE / PLAYBACK_RATE)
    kick = np.interp(position, np.arange(len(samples)), samples, right=0) * KICK_GAIN
    stereo = np.repeat(np.tile(kick, BEATS)[:, None], 2, axis=1)
    report = subprocess.run([
        "ffmpeg", "-nostdin", "-hide_banner", "-f", "f32le", "-ar", str(PLAYBACK_RATE),
        "-ac", "2", "-i", "pipe:0", "-af", "loudnorm=print_format=json", "-f", "null", "-",
    ], input=stereo.astype("<f4").tobytes(), capture_output=True, check=True)
    log = report.stderr.decode()
    result = json.JSONDecoder().raw_decode(log[log.rindex("{"):])[0]
    return {
        "integrated_lufs": float(result["input_i"]),
        "true_peak_dbtp": float(result["input_tp"]),
        "beat_rms_dbfs": float(20 * np.log10(np.sqrt(np.mean(kick ** 2)))),
        "source_peak_dbfs": float(20 * np.log10(np.max(np.abs(samples)))),
    }


def main():
    original = np.fromfile(ASSETS / "kick.pcm", dtype="<i2").astype(float) / 32_768
    candidate = make_kick(len(original))
    before, target = measure(candidate), measure(original)
    trim = target["integrated_lufs"] - before["integrated_lufs"]
    candidate *= 10 ** (trim / 20)
    peak = np.max(np.abs(candidate))
    if peak >= 1:
        raise ValueError(f"Level match would clip the one-shot: peak {peak:.4f}")
    pcm = np.rint(candidate * 32_768).astype("<i2")
    matched = pcm.astype(float) / 32_768
    final = measure(matched)
    delta = final["integrated_lufs"] - target["integrated_lufs"]
    assert abs(delta) <= 0.2 and final["true_peak_dbtp"] < -3
    phase = np.unwrap(np.angle(hilbert(matched)))
    frequency = np.gradient(phase) * SOURCE_RATE / (2 * np.pi)
    local_hz = {
        str(ms): round(float(np.median(frequency[(ms - 3) * 32:(ms + 3) * 32])), 1)
        for ms in (20, 60, 140)
    }
    report = {
        "duration_ms": len(pcm) * 1000 / SOURCE_RATE, "tempo_bpm": 120, "beats": BEATS,
        "source_rate": SOURCE_RATE, "measurement_rate": PLAYBACK_RATE,
        "target_pitch_hz_at_ms": {str(ms): hz for ms, hz in zip((20, 60, 140), (164, 82, 47))},
        "estimated_candidate_pitch_hz_at_ms": local_hz,
        "recorded_808": target, "long_drop": final,
        "match_delta_lu": round(delta, 2), "applied_trim_db": round(trim, 2),
    }
    pcm.tofile(ASSETS / "long-drop-kick.pcm")
    (HERE / "kick-match.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
