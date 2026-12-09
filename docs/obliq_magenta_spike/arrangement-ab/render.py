"""Render an original phrase and arrangement experiment over the same 120 BPM drums."""

import json
from pathlib import Path
import subprocess
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import render_relay_production as production


# Each phrase uses related cells. A gap in the bass exposes the return from the stereo layer.
CALL = ((1, 41, 107, .38), (3, 41, 85, .49), (6, 41, 95, .83),
        (9, 48, 115, .43), (11, 39, 83, 1.15), (12, 41, 111, .65))
PICKUP = ((2, 41, 112, .62), (3, 39, 87, .54), (7, 41, 106, .60),
          (10, 48, 107, .81), (11, 46, 90, 1.09), (12, 41, 118, .72), (15, 41, 88, .40))
SPACE = ((1, 41, 113, .44), (5, 41, 83, .63), (15, 39, 91, .53))
DRIVE = ((1, 41, 118, .45), (2, 41, 83, .38), (5, 41, 99, .45),
         (7, 48, 110, 1.15), (8, 41, 90, .82), (11, 39, 94, 1.10), (12, 41, 118, .82),
         (14, 41, 83, .56))
CELLS = (SPACE, CALL, CALL, PICKUP, DRIVE, CALL, DRIVE, PICKUP,
         SPACE, (), SPACE, PICKUP, DRIVE, DRIVE, CALL, PICKUP)


def note_events():
    events = []
    for bar, cell in enumerate(CELLS):
        for step, pitch, velocity, gate in cell:
            frame = bar * production.BAR + step * production.STEP
            frame += 312 if step % 2 else 0
            events += [(frame, pitch, velocity), (frame + round(gate * production.STEP), pitch, 0)]
    return sorted(events)


def answer_layer():
    rate = production.RATE
    t = np.arange(round(.31 * rate)) / rate
    stereo = np.zeros((production.LENGTH, 2))
    # Original inharmonic FM strike. A short onset and detuned partials keep it out of the acid line.
    for bar, step, note, gain in (
        (1, 14, 65, .115), (3, 12, 68, .135), (3, 14, 65, .09),
        (5, 14, 65, .125), (7, 13, 63, .13), (7, 15, 60, .085),
        (8, 5, 65, .125), (8, 10, 63, .092), (9, 2, 60, .13), (9, 11, 65, .105),
        (10, 7, 63, .115), (11, 12, 65, .14), (13, 14, 72, .125),
        (15, 12, 68, .15), (15, 14, 65, .11),
    ):
        hz = 440 * 2 ** ((note - 69) / 12)
        env = np.minimum(t / .005, 1) * np.exp(-16 * t)
        tone = np.sin(production.TAU * hz * t + np.exp(-23 * t) * 3.1
                      * np.sin(production.TAU * hz * 2.37 * t))
        strike = production.filter_band(np.tanh(tone * env * 1.35), (650, 5800))
        frame = bar * production.BAR + step * production.STEP
        production.overlay(stereo, frame, production.pan(strike, .42, .95), gain)
        production.overlay(stereo, frame + 3 * production.STEP, production.pan(strike, .8, .15), gain * .37)
        production.overlay(stereo, frame + 6 * production.STEP, production.pan(strike, .13, .63), gain * .22)
    stereo[-2400:] *= np.linspace(1, 0, 2400)[:, None]
    return stereo


def render():
    events = note_events()
    original_driver = production.DRIVER
    driver = original_driver
    for original, new in (
        ("245, 290, 390, 630, 340, 290, 640, 450, 260", "190, 280, 760, 980, 220, 180, 820, 1050, 420"),
        ("55, 62, 68, 83, 71, 68, 86, 74, 61", "67, 64, 78, 90, 59, 63, 92, 82, 73"),
        ("38.0 + 13.0 * blend + 8.0 * scan", "40.0 + 20.0 * blend + 10.0 * scan"),
    ):
        if original not in driver:
            raise ValueError(f"The Open303 reference driver changed near {original!r}")
        driver = driver.replace(original, new)
    production.DRIVER = driver
    try:
        acid = production.render_acid(events)
    finally:
        production.DRIVER = original_driver
    alternate = production.mix(events, acid_audio=acid) + answer_layer()
    baseline = production.OUTPUT
    original = np.frombuffer(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(baseline), "-f", "f32le", "-",
    ]), dtype="<f4").reshape(-1, 2)

    # Match integrated loudness by global gain, keeping both bounces clear of full scale.
    measurements = [production.loudness(clip) for clip in (original, alternate)]
    target = min(-16, *(float(m["input_i"]) - float(m["input_tp"]) - 1.25 for m in measurements))
    report = {"bpm": 120, "bars": production.BARS, "target_lufs": target, "clips": {}}
    for name, clip, before in zip(("A_open303_reference", "B_phrase_and_answer"), (original, alternate), measurements):
        rendered = clip * 10 ** ((target - float(before["input_i"])) / 20)
        capture = HERE / (name + ".wav")
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(production.RATE), "-ac", "2",
            "-i", "pipe:0", "-c:a", "pcm_s24le", "-y", str(capture),
        ], input=rendered.astype("<f4").tobytes(), check=True)
        measured = production.loudness(rendered)
        report["clips"][name] = {"integrated_lufs": float(measured["input_i"]),
                                 "true_peak_dbtp": float(measured["input_tp"]), "frames": len(rendered)}
    (HERE / "metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    render()
