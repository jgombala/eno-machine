"""Export the Open303 score and drum bus, then assemble a matched Cubed A/B."""

from pathlib import Path
import argparse
import importlib.util
import json
import struct
import subprocess

import numpy as np

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("production", HERE.parent / "render_relay_production.py")
production = importlib.util.module_from_spec(spec)
spec.loader.exec_module(production)
RATE = production.RATE
LENGTH = production.LENGTH
PPQ = 24_000  # At 120 BPM one MIDI tick equals one frame at 48 kHz.
HOST_FRAMES_PER_TICK = 25  # openDAW uses 960 PPQ at 120 BPM.


def write_wav(path, samples, codec):
    floats = np.asarray(samples, dtype="<f4")
    channels = 1 if floats.ndim == 1 else floats.shape[1]
    subprocess.run([
        "ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", str(channels), "-i", "pipe:0",
        "-c:a", codec, "-y", str(path),
    ], input=floats.tobytes(), check=True)


def variable_length(value):
    encoded = [value & 127]
    while value > 127:
        value >>= 7
        encoded.append((value & 127) | 128)
    return bytes(reversed(encoded))


def write_midi(path, events):
    body = bytearray(b"\x00\xff\x51\x03\x07\xa1\x20")  # 500,000 microseconds per quarter.
    previous = 0
    for frame, pitch, velocity in events:
        body += variable_length(frame - previous) + bytes((0x90 if velocity else 0x80, pitch, velocity))
        previous = frame
    body += variable_length(LENGTH - previous) + b"\xff\x2f\x00"
    path.write_bytes(b"MThd" + struct.pack(">IHHH", 6, 0, 1, PPQ) + b"MTrk" + struct.pack(">I", len(body)) + body)


def note_ranges(events):
    playing = {}
    notes = []
    for frame, pitch, velocity in events:
        if velocity:
            assert pitch not in playing
            playing[pitch] = (frame, velocity)
            continue
        start, note_velocity = playing.pop(pitch)
        notes.append(dict(start=start, end=frame, pitch=pitch, velocity=note_velocity))
    assert not playing
    return sorted(notes, key=lambda note: note["start"])


def fixture(stage):
    stage.mkdir(parents=True, exist_ok=True)
    events = production.score()
    write_midi(HERE / "open303_performance.mid", events)
    notes = note_ranges(events)
    quantised = [dict(
        position=round(note["start"] / HOST_FRAMES_PER_TICK), end=round(note["end"] / HOST_FRAMES_PER_TICK),
        pitch=note["pitch"], velocity=note["velocity"],
    ) for note in notes]
    for n, q in zip(notes, quantised):
        assert abs(q["position"] * HOST_FRAMES_PER_TICK - n["start"]) <= 12
        assert abs(q["end"] * HOST_FRAMES_PER_TICK - n["end"]) <= 12
    slides = [i for i, n in enumerate(notes[1:], 1) if n["start"] < notes[i - 1]["end"]]
    assert all(quantised[i]["position"] < quantised[i - 1]["end"] for i in slides)
    write_wav(stage / "relay_808_bus.wav", production.mix(events, drum_bus_only=True), "pcm_f32le")
    (stage / "relay-fixture.json").write_text(json.dumps(dict(
        sampleRate=RATE, bpm=120, frames=LENGTH, duration=16 * 3840, notes=quantised,
        originalNotes=notes, slideIndices=slides, accents=sum(n["velocity"] >= 100 for n in notes),
    ), indent=2))


def mixdown(stem):
    audio = np.fromfile(stem, dtype="<f4").astype(np.float64)
    alternate = production.mix(production.score(), acid_audio=audio)
    baseline_bytes = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(production.OUTPUT), "-f", "f32le", "-",
    ])
    baseline = np.frombuffer(baseline_bytes, dtype="<f4").reshape(-1, 2).astype(np.float64)
    target = min(-16.0, *[
        -1.25 + float(m["input_i"]) - float(m["input_tp"])
        for m in [production.loudness(baseline), production.loudness(alternate)]
    ])
    output = {}
    for name, samples in [("A_open303", baseline), ("B_cubed", alternate)]:
        delta = target - float(production.loudness(samples)["input_i"])
        matched = samples * (10 ** (delta / 20))
        path = HERE / (name + ".wav")
        write_wav(path, matched, "pcm_s24le")
        metrics = production.loudness(matched)
        output[name] = dict(lufs=float(metrics["input_i"]), truePeak=float(metrics["input_tp"]), gainDb=delta)
    assert abs(output["A_open303"]["lufs"] - output["B_cubed"]["lufs"]) <= .05
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("fixture", "mixdown"))
    parser.add_argument("path", type=Path)
    args = parser.parse_args()
    (fixture if args.operation == "fixture" else mixdown)(args.path)
