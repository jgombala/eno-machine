"""Check Cubed's recorded automation, articulation, and 808 bus in headless runs."""

import argparse
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy import signal

RATE = 48_000
FRAMES = RATE * 32


def read(captures, name, frames):
    audio = np.fromfile(captures / (name + ".f32"), dtype="<f4").astype(np.float64)
    assert audio.shape == (frames,) and np.isfinite(audio).all(), name
    return audio


def rms(audio):
    return np.sqrt(np.mean(audio ** 2))


def db_ratio(a, b):
    return float(20 * np.log10(rms(a) / rms(b)))


def band(audio, limits, zero_phase=False):
    filters = signal.butter(3, limits, fs=RATE, btype="bandpass", output="sos")
    apply = signal.sosfiltfilt if zero_phase else signal.sosfilt
    return apply(filters, audio)


def pitch_trace(audio):
    phase = np.unwrap(np.angle(signal.hilbert(band(audio, (50, 205), zero_phase=True))))
    hz = np.diff(phase) * RATE / (2 * np.pi)
    return [
        float(np.median(hz[round((2.5 + offset) * RATE):round((2.51 + offset) * RATE)]))
        for offset in (.010, .025, .050, .090, .135)
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", type=Path)
    args = parser.parse_args()
    captures = args.stage / "captures"
    automated = read(captures, "cubed-automated", FRAMES)
    fixed = read(captures, "cubed-fixed", FRAMES)
    with_kit = read(captures, "cubed-with-808", FRAMES)
    articulation = read(captures, "articulation", RATE * 4)
    no_accent = read(captures, "no-accent", RATE * 4)
    no_slide = read(captures, "no-slide", RATE * 4)
    kit = np.frombuffer(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(args.stage / "public" / "relay_808_bus.wav"),
        "-f", "f32le", "-",
    ]), dtype="<f4").reshape(-1, 2).mean(1)
    drum_correlation = float(np.corrcoef(with_kit - automated, kit)[0, 1])
    assert drum_correlation > .999, "Headless mix did not contain the supplied 808 bus"

    window = slice(12 * RATE, 15 * RATE)
    ratio = lambda audio: db_ratio(band(audio[window], (850, 2600)), band(audio[window], (70, 350)))
    automation_db = ratio(automated) - ratio(fixed)
    assert automation_db > 1.0, "The cutoff lane did not brighten the synth"

    accent_window = slice(6240, 10800)
    accent_db = db_ratio(articulation[accent_window], no_accent[accent_window])
    assert accent_db > .6, "The accented note did not have the expected attack emphasis"

    sliding = pitch_trace(articulation)
    rearticulated = pitch_trace(no_slide)
    assert np.array_equal(articulation[:119800], no_slide[:119800])
    assert rearticulated[0] - sliding[0] > 20.0
    assert abs(rearticulated[-1] - sliding[-1]) < 2.0

    result = json.loads((captures / "browser-metrics.json").read_text())
    assert result["notes"] == 118 and result["accents"] == 48 and result["slides"] == 29
    live = result["live"]
    live_db = live["openedRatio"] - live["closedRatio"]
    assert live["positionAfter"] > live["positionBefore"] and live_db > 2.0
    assert live["playedWhileClosed"] and live["playedWhileOpen"] and abs(live["applied"] - .82) < .001
    scheduled = result["scheduled"]
    scheduled_db = scheduled["openedRatio"] - scheduled["closedRatio"]
    assert scheduled["positionBefore"] < 1440 < 1920 < scheduled["positionAfter"]
    assert scheduled_db > 2.0 and abs(scheduled["applied"] - .19) < .001
    assert scheduled["playedWhileClosed"] and scheduled["playedWhileOpen"]
    print(json.dumps({
        "browser": result, "offline_cutoff_gain_relative_db": automation_db,
        "live_cutoff_gain_relative_db": live_db, "scheduled_cutoff_gain_relative_db": scheduled_db,
        "accent_attack_gain_db": accent_db,
        "slide_hz": sliding, "fresh_attack_hz": rearticulated,
        "drum_bus_correlation": drum_correlation,
    }, indent=2))


if __name__ == "__main__":
    main()
