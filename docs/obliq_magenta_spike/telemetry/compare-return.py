"""Level-match and verify the shared-return tests on Telemetry."""

import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess

import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("telemetry_renders", HERE / "compare-renders.py")
audio = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audio)

TAKES = ("resonant-openrb", "shared-openrb", "shared-echo")
BANDS = ((180, 500), (500, 900), (900, 1700), (1700, 3300), (3300, 5300))
BREAK_STAGE = audio.ROOT / ".cache/obliq-telemetry-break"
PAUSE_STAGE = audio.ROOT / ".cache/obliq-telemetry-pause"
ROOM_STAGE = audio.ROOT / ".cache/obliq-telemetry-voices"
STAGES = {"break-focus": BREAK_STAGE, "break-pause": PAUSE_STAGE, "room-voices": ROOM_STAGE}
PLAYBACK_WINDOW = (7.8, 10.8)
BREAK_WINDOW = (9.12, 9.54)


def prepare():
    report = json.loads((HERE / "telemetry-metrics.json").read_text())
    base = next(patch for patch in report["refinement_patches"] if patch["id"] == report["ranked"][0])
    inputs = (
        dict(levelDb=-5, cutoffOffset=0, shared=False),
        dict(levelDb=-5, cutoffOffset=0, shared=True),
        dict(levelDb=-5, cutoffOffset=0, shared=True, echoMs=79),
    )
    audio.save_json(audio.PUBLIC / "candidates.json", [
        dict(base, id=name, motorDrive=dict(device="openrb", returnDb=-18, resonantInput=source))
        for name, source in zip(TAKES, inputs)
    ])


def profiles(path):
    samples = audio.decode(path).mean(axis=1)
    step_frames = round(.05 * audio.RATE)
    band_profiles = []
    for band in BANDS:
        filtered = audio.bandpass(samples, *band)
        # Skip the opening transient and the later arrangement changes.
        cells = filtered[:6 * 24 * step_frames].reshape(6, 24, step_frames)[1:]
        band_profiles.append(audio.db_power(np.median(np.mean(cells ** 2, axis=2), axis=0)))
    return np.array(band_profiles)


def finish():
    baseline = HERE / "telemetry-openrb.wav"
    reference = HERE / "telemetry-reference.wav"
    levels = {"reference": audio.master(reference), "previous": audio.master(baseline)}
    target = levels["previous"]["lufs"]
    engine = json.loads((audio.CAPTURES / "browser-metrics.json").read_text())
    differences = {}
    measurements = {"reference": profiles(reference), "previous": profiles(baseline)}
    for name in TAKES:
        raw = audio.CAPTURES / f"{name}.wav"
        wet = audio.decode(raw)
        bypass = audio.decode(audio.CAPTURES / f"{name}-bypass.wav")
        if wet.shape != (691200, 2) or wet.shape != bypass.shape or not np.isfinite(wet).all():
            raise ValueError(f"Invalid Telemetry render length or channels: {name}")
        difference = float(audio.db_power(np.mean((wet - bypass) ** 2)))
        if difference < -55 or name not in engine["webclapControls"]:
            raise ValueError(f"No verified DSP change in {name}: {difference:.1f} dBFS")
        differences[name] = round(difference, 2)
        output = HERE / f"telemetry-{name}.wav"
        gain = target - audio.master(raw)["lufs"]
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-i", str(raw), "-af", f"volume={gain:.4f}dB",
            "-c:a", "pcm_s24le", str(output),
        ], check=True)
        levels[name] = audio.master(output)
        if abs(levels[name]["lufs"] - target) > .1 or levels[name]["true_peak_dbtp"] > -1:
            raise ValueError(f"Invalid studio match: {levels[name]}")
        measurements[name] = profiles(output)
    report = {
        "bpm": engine["bpm"], "seconds": engine["seconds"], "sdk": engine["sdk"],
        "analysis_bands_hz": BANDS, "level_match": levels, "wet_minus_bypass_dbfs": differences,
        "phase_bin_seconds": .05,
        "phase_range_db": {name: np.round(np.ptp(profile, axis=1), 2).tolist()
                           for name, profile in measurements.items()},
        "phase_error_db": {name: np.round(np.mean(np.abs(profile - measurements["reference"]), axis=1), 2).tolist()
                           for name, profile in measurements.items()},
        "candidate_settings": engine["candidates"],
    }
    audio.save_json(HERE / "telemetry-shared-return-metrics.json", report)
    print(json.dumps({key: report[key] for key in ("level_match", "wet_minus_bypass_dbfs",
                                                 "phase_range_db", "phase_error_db")}, indent=2))


def prepare_break(name="break-focus"):
    previous = json.loads((HERE / "telemetry-shared-return-metrics.json").read_text())
    base = next(patch for patch in previous["candidate_settings"] if patch["id"] == "shared-echo")
    candidate = dict(base, id=name, dropoutDb=27.68,
                     motorDrive=dict(base["motorDrive"], breakReturnDb=-7))
    public = STAGES[name] / "public"
    (public / "webclap").mkdir(parents=True, exist_ok=True)
    for asset in ("tick.wav", "strike.wav", "webclap/openrb.wclap.tar.gz"):
        shutil.copyfile(audio.PUBLIC / asset, public / asset)
    if name != "break-focus":
        candidate["unpitchedBreak"] = True
        rng = np.random.default_rng(1721)
        time = np.arange(round(.66 * audio.RATE)) / audio.RATE
        grain = rng.normal(size=len(time))
        roughness = 1 + .24 * np.sin(2 * np.pi * 31 * time) + .12 * np.sin(2 * np.pi * 43 * time)
        grain = (.65 * audio.bandpass(grain, 480, 1650) + audio.bandpass(grain, 1450, 4550)) * roughness
        envelope = np.interp(time, [0, .019, .055, .127, .24, .42, .56, .66], [0, .88, 1, .7, .56, .49, .37, 0])
        signal = np.tanh(grain * 2.7) * envelope
        wavfile.write(public / "break-texture.wav", audio.RATE, np.rint(signal * (.73 * 32767)).astype(np.int16))
    if name == "room-voices":
        candidate["perInstrumentFx"] = True
        candidate["motorDrive"].update(returnDb=-28, breakReturnDb=-21)
    audio.save_json(public / "candidates.json", [candidate])


def playback_level(source):
    start, end = PLAYBACK_WINDOW
    filters = (f"atrim=start={start}:end={end},asetpts=PTS-STARTPTS,"
               "ebur128=metadata=1,ametadata=print:key=lavfi.r128.I:file=-")
    result = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", str(source),
                             "-af", filters, "-f", "null", "-"], capture_output=True, text=True, check=True)
    return float(result.stdout.rsplit("lavfi.r128.I=", 1)[1].strip())


def break_bands(path, gain=0):
    mid = audio.decode(path).mean(axis=1) * 10 ** (gain / 20)
    return {label: round(float(audio.db_power(audio.power_in(audio.bandpass(mid, *band), *BREAK_WINDOW))), 2)
            for label, band in (("32–62 Hz", (32, 62)), ("1.8–7 kHz", (1800, 7000)))}


def finish_break(name="break-focus"):
    stage = STAGES[name]
    captures = stage / "captures"
    sources = {"A": HERE / "telemetry-reference.wav", "B": captures / f"{name}.wav"}
    reference_name = "telemetry-room-reference.wav" if name == "room-voices" else "telemetry-break-reference.wav"
    outputs = {"A": HERE / reference_name, "B": HERE / f"telemetry-{name}.wav"}
    old = {"break-pause": BREAK_STAGE / "captures/break-focus.wav",
           "room-voices": PAUSE_STAGE / "captures/break-pause.wav"}.get(name, audio.CAPTURES / "shared-echo.wav")
    engine = json.loads((captures / "browser-metrics.json").read_text())
    if name not in engine["webclapControls"]:
        raise ValueError("The shared drive plug-in did not load")
    before, after = audio.decode(old), audio.decode(sources["B"])
    bypass = audio.decode(captures / f"{name}-bypass.wav")
    shape = (round(audio.SECONDS * audio.RATE), 2)
    if before.shape != shape or after.shape != shape or bypass.shape != shape:
        raise ValueError("Expected three complete stereo renders")
    findings = {}
    if name == "room-voices":
        # The instruments are remixed across the excerpt. The sub is the common arrangement anchor.
        sub_before, sub_after = (audio.bandpass(take.mean(axis=1), 32, 62) for take in (before, after))
        sub_match = float(np.corrcoef(sub_before, sub_after)[0, 1])
        if sub_match < .995:
            raise ValueError(f"The sub groove drifted against the approved pause mix ({sub_match:.5f})")
        findings.update(sub_waveform_correlation=round(sub_match, 6), voice_effects=engine["voiceEffects"])
    else:
        start, end = (8.5, 11.4) if name == "break-pause" else (8.85, 10.3)
        outside = np.r_[0:round(start * audio.RATE), round(end * audio.RATE):len(after)]
        residual = float(audio.db_power(np.mean((before[outside] - after[outside]) ** 2) / np.mean(before[outside] ** 2)))
        if residual > -60:
            raise ValueError(f"The new automation leaked outside the break ({residual:.1f} dB relative)")
        findings["outside_break_delta_relative_db"] = round(residual, 2)
    levels = {side: playback_level(path) for side, path in sources.items()}
    target = min(-20, *(levels[side] - audio.master(path)["true_peak_dbtp"] - 1.5 for side, path in sources.items()))
    for side, source in sources.items():
        output = outputs[side]
        gain = target - levels[side]
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(source),
                        "-af", f"volume={gain:.4f}dB", "-c:a", "pcm_s24le", str(output)], check=True)
        lufs = playback_level(output)
        whole = audio.master(output)
        if abs(lufs - target) > .05 or whole["true_peak_dbtp"] > -1:
            raise ValueError(f"Loudness or peak check failed for {side}")
        findings[side] = dict(focus_lufs=lufs, full_lufs=whole["lufs"], true_peak_dbtp=whole["true_peak_dbtp"],
                              gain_db=round(gain, 2), bands_dbfs=break_bands(output))
    findings["previous_mix_bands_dbfs"] = break_bands(old, target - playback_level(old))
    findings["playback_window_seconds"] = PLAYBACK_WINDOW
    findings["measured_break_seconds"] = BREAK_WINDOW
    findings["break_drive_bypass_delta_dbfs"] = round(float(audio.db_power(audio.power_in(after - bypass, *BREAK_WINDOW))), 2)
    report = {"break-focus": "telemetry-break-metrics.json", "break-pause": "telemetry-pause-metrics.json",
              "room-voices": "telemetry-room-voices-metrics.json"}[name]
    audio.save_json(HERE / report, findings)
    print(json.dumps(findings, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    actions = {"prepare": prepare, "finish": finish, "prepare-break": prepare_break, "finish-break": finish_break,
               "prepare-pause": lambda: prepare_break("break-pause"), "finish-pause": lambda: finish_break("break-pause"),
               "prepare-voices": lambda: prepare_break("room-voices"), "finish-voices": lambda: finish_break("room-voices")}
    parser.add_argument("action", choices=actions)
    args = parser.parse_args()
    actions[args.action]()
