"""Measure a local Telemetry excerpt and guide an independent openDAW rack."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import signal
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
STAGE = ROOT / ".cache/obliq-telemetry"
PUBLIC = STAGE / "public"
CAPTURES = STAGE / "captures"
REFERENCE = ROOT / ".cache/relay-references/DeTB8NtTvOj.mp4"
EMBEDDINGS = ROOT / ".cache/obliq-magenta/home/magenta-rt-v2/resources/musiccoca"
sys.path.insert(0, str(HERE.parent / "audio-ears"))
from compare import RATE, bandpass, cut, db_power, decode, master

SECONDS = 14.4
DRAFT = dict(
    id="draft", pulseDb=3, dropoutDb=5, harmonicsDb=-15, resonanceDb=-26,
    tickDb=-11, widthDb=-33, widthRiseDb=0, tickShelfDb=0, rattleUpperDb=-28,
)
BANDS = ((30, 90), (90, 180), (180, 500), (500, 2000), (2000, 8000), (8000, 14000))


def save_json(path, value):
    path.write_text(json.dumps(value, indent=2) + "\n")


def make_hit(index, length, long):
    rng = np.random.default_rng(index)
    t = np.arange(round(RATE * length)) / RATE
    decay = .044 if long else .027
    partials = [2640, 3493, 4310, 5960, 7290, 9925]
    ringing = sum(
        np.sin(2 * np.pi * hz * t + rng.uniform(0, 2 * np.pi))
        * np.exp(-t / (decay * 3600 / hz)) / (1 + i * .23)
        for i, hz in enumerate(partials)
    )
    noise = bandpass(rng.normal(size=len(t)), 2400, 14300)
    high = bandpass(rng.normal(size=len(t)), 7600, 14600) * np.exp(-t / .015)
    mix = .46 * ringing + .83 * noise * np.exp(-t / decay) + .6 * high
    mix *= np.minimum(1, t / .002) * np.clip((length - t) / .014, 0, 1)
    return np.rint(mix * (.72 * 32767 / np.max(np.abs(mix)))).astype(np.int16)


def prepare(source):
    PUBLIC.mkdir(parents=True, exist_ok=True)
    wavfile.write(PUBLIC / "tick.wav", RATE, make_hit(89761, .13, False))
    wavfile.write(PUBLIC / "strike.wav", RATE, make_hit(87119, .17, True))
    audio = decode(source)
    if len(audio) < round(SECONDS * RATE):
        raise ValueError("Expected the complete Telemetry excerpt")
    wavfile.write(STAGE / "reference.wav", RATE, cut(audio, 0, SECONDS))
    (STAGE / "reference-sha256.txt").write_text(hashlib.sha256(source.read_bytes()).hexdigest() + "\n")
    save_json(PUBLIC / "candidates.json", [DRAFT])


def power_in(samples, start, end):
    return np.mean(samples[round(start * RATE):round(end * RATE)] ** 2)


def features(path):
    audio = cut(decode(path), 0, SECONDS).astype(np.float64)
    mid = audio.mean(axis=1)
    side = (audio[:, 0] - audio[:, 1]) / 2
    filtered = [bandpass(mid, lo, hi) for lo, hi in BANDS]
    bands = [float(db_power(np.mean(samples ** 2))) for samples in filtered]
    relative = [value - bands[0] for value in bands[1:]]
    width = [float(db_power(power_in(side, a, b) / power_in(mid, a, b))) for a, b in [(1.2, 6.9), (7.4, 9.0)]]
    sub = filtered[0]
    dip = float(db_power(power_in(sub, 9.15, 9.5) / power_in(sub, 8.0, 8.85)))
    steps = db_power(np.mean(filtered[-1][:6 * RATE].reshape(5, 8, 7200) ** 2, axis=2))
    shape = np.mean(steps[1:], axis=0)
    shape -= shape.mean()
    audio_slice = sub[round(1.2 * RATE):round(7.2 * RATE)]
    amplitude = np.abs(np.fft.rfft(audio_slice * np.hanning(len(audio_slice)), n=2**19))
    frequencies = np.fft.rfftfreq(2**19, 1 / RATE)
    valid = np.flatnonzero((frequencies > 30) & (frequencies < 90))
    carrier = float(frequencies[valid[np.argmax(amplitude[valid])]])
    sub_power = db_power(np.mean(sub[round(1.2 * RATE):round(7.2 * RATE)].reshape(-1, 960) ** 2, axis=1))
    pulse_range = float(np.percentile(sub_power, 90) - np.percentile(sub_power, 10))
    return {
        "relative_bands_db": relative, "stereo_side_to_mid_early_and_late_db": width,
        "sub_break_db": dip, "carrier_hz": carrier, "sub_pulse_range_db": pulse_range,
        "high_phrase_relative_steps_db": shape.tolist(),
    }


def propose():
    target = features(STAGE / "reference.wav")
    draft = features(CAPTURES / "draft.wav")
    delta = np.array(target["relative_bands_db"]) - draft["relative_bands_db"]
    width = np.array(target["stereo_side_to_mid_early_and_late_db"]) - draft["stereo_side_to_mid_early_and_late_db"]
    measured = {
        **DRAFT, "id": "measured",
        "harmonicsDb": round(float(np.clip(DRAFT["harmonicsDb"] + delta[0], -42, -1)), 2),
        "resonanceDb": round(float(np.clip(DRAFT["resonanceDb"] + delta[1], -45, -3)), 2),
        "tickDb": round(float(np.clip(DRAFT["tickDb"] + delta[3], -37, -2)), 2),
        "tickShelfDb": round(float(np.clip(delta[4] - delta[3], -7, 7)), 2),
        "rattleUpperDb": round(float(np.clip(DRAFT["rattleUpperDb"] + delta[2] - delta[1], -34, -8)), 2),
        "widthDb": round(float(np.clip(DRAFT["widthDb"] + width[0], -55, -14)), 2),
        "widthRiseDb": round(float(np.clip(width[1] - width[0], 0, 24)), 2),
        "dropoutDb": round(float(np.clip(DRAFT["dropoutDb"] + draft["sub_break_db"] - target["sub_break_db"], 0, 40)), 2),
        "pulseDb": round(float(np.clip(DRAFT["pulseDb"] + target["sub_pulse_range_db"] - draft["sub_pulse_range_db"], 1, 12)), 2),
    }
    dark = {**measured, "id": "dark", "tickDb": measured["tickDb"] - 3, "tickShelfDb": measured["tickShelfDb"] - 2,
            "harmonicsDb": measured["harmonicsDb"] - 2}
    motion = {**measured, "id": "motion", "widthRiseDb": measured["widthRiseDb"] + 4,
              "pulseDb": measured["pulseDb"] + 2, "resonanceDb": measured["resonanceDb"] - 3}
    candidates = [measured, dark, motion]
    save_json(STAGE / "first-patches.json", candidates)
    save_json(PUBLIC / "candidates.json", candidates)
    print(json.dumps({"reference": target, "draft": draft, "next": candidates}, indent=2))


def distance(reference, candidate):
    def error(key, units):
        return float(np.mean(np.abs(np.array(reference[key]) - candidate[key])) / units)

    return (
        error("relative_bands_db", 5)
        + error("stereo_side_to_mid_early_and_late_db", 10)
        + error("sub_break_db", 10)
        + error("high_phrase_relative_steps_db", 4)
        + error("sub_pulse_range_db", 5)
        + error("carrier_hz", 5)
    )


def refine():
    reference = features(STAGE / "reference.wav")
    candidates = json.loads((STAGE / "first-patches.json").read_text())
    previous = {candidate["id"]: features(CAPTURES / (candidate["id"] + ".wav")) for candidate in candidates}
    best = min(candidates, key=lambda take: distance(reference, previous[take["id"]]))
    render = previous[best["id"]]
    delta = np.array(reference["relative_bands_db"]) - render["relative_bands_db"]
    width = np.array(reference["stereo_side_to_mid_early_and_late_db"]) - render["stereo_side_to_mid_early_and_late_db"]
    accents = np.array(reference["high_phrase_relative_steps_db"]) - render["high_phrase_relative_steps_db"]
    balanced = {
        **best, "id": "balanced",
        "widthDb": round(float(np.clip(best["widthDb"] + width[0], -55, -9)), 2),
        "widthRiseDb": round(float(np.clip(best["widthRiseDb"] + width[1] - width[0], 0, 24)), 2),
        "dropoutDb": round(float(np.clip(best["dropoutDb"] + .8 * (render["sub_break_db"] - reference["sub_break_db"]), 0, 40)), 2),
        "resonanceDb": round(float(np.clip(best["resonanceDb"] + .8 * delta[1], -45, -3)), 2),
        "rattleUpperDb": round(float(np.clip(best["rattleUpperDb"] + .7 * (delta[2] - delta[1]), -34, -8)), 2),
        "tickAccentDb": np.round(np.clip(.75 * accents, -2.5, 2.5), 2).tolist(),
    }
    rounded = {**balanced, "id": "rounded", "roundPeaks": True}
    save_json(PUBLIC / "candidates.json", [balanced, rounded])
    print(json.dumps({"second_pass_baseline": best["id"], "next": [balanced, rounded]}, indent=2))


def finish():
    first = json.loads((STAGE / "first-patches.json").read_text())
    second = json.loads((PUBLIC / "candidates.json").read_text())
    refinements = {candidate["id"]: candidate for candidate in [*first, *second]}
    names = ["reference", "draft", *refinements]
    sources = {name: CAPTURES / f"{name}.wav" for name in names}
    sources["reference"] = STAGE / "reference.wav"
    measurements = {name: features(path) for name, path in sources.items()}
    reference = measurements["reference"]
    levels = {name: master(path) for name, path in sources.items()}
    reference_peak = levels["reference"]["true_peak_dbtp"] - levels["reference"]["lufs"]
    scores = {
        name: distance(reference, measurement)
        + abs(levels[name]["true_peak_dbtp"] - levels[name]["lufs"] - reference_peak) / 10
        for name, measurement in measurements.items() if name != "reference"
    }
    ranked = sorted(scores, key=scores.get)
    if scores[ranked[0]] >= scores["draft"] or ranked[0] == "draft":
        raise ValueError(f"Candidates did not beat the draft on the selected traits: {scores}")
    anchors = {"reference": "telemetry-reference.wav", "draft": "telemetry-draft.wav", ranked[0]: "telemetry-audition.wav"}
    input_levels = {name: levels[name] for name in anchors}
    target = min(-17.01, *(value["lufs"] - value["true_peak_dbtp"] - 1.25 for value in input_levels.values()))
    outputs = {}
    for name, filename in anchors.items():
        gain = target - input_levels[name]["lufs"]
        output = HERE / filename
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-i", str(sources[name]), "-af", f"volume={gain:.4f}dB",
            "-c:a", "pcm_s24le", str(output),
        ], check=True)
        outputs[name] = master(output)
        if abs(outputs[name]["lufs"] - target) > .1 or outputs[name]["true_peak_dbtp"] > -1:
            raise ValueError(f"Unmatched or clipped output: {outputs}")
    report = {
        "bpm_render": 100, "seconds": SECONDS, "ranked": ranked, "distance_lower_is_closer": scores,
        "features_raw": measurements, "output_loudness": outputs, "draft_patch": DRAFT,
        "reference_sha256": (STAGE / "reference-sha256.txt").read_text().strip(),
        "refinement_patches": list(refinements.values()),
    }
    save_json(HERE / "telemetry-metrics.json", report)
    print(json.dumps({key: report[key] for key in ("ranked", "distance_lower_is_closer", "output_loudness")}, indent=2))


def audit():
    from magenta_rt.audio import Waveform
    from magenta_rt.musiccoca import MusicCoCa

    names = ["reference", "draft", "audition"]
    starts = [0, 6.4]
    clips = {name: decode(HERE / f"telemetry-{name}.wav") for name in names}
    input_audio = [Waveform(cut(clips[name], start, 8), RATE) for start in starts for name in names]
    embeddings = MusicCoCa(str(EMBEDDINGS)).embed_batch_audio(input_audio)
    embeddings /= np.maximum(np.linalg.norm(embeddings, axis=1, keepdims=True), 1e-10)
    cosines = {}
    for index, start in enumerate(starts):
        row = index * len(names)
        cosines[str(start)] = {
            name: round(float(embeddings[row] @ embeddings[row + offset]), 4)
            for offset, name in enumerate(names) if name != "reference"
        }
    path = HERE / "telemetry-metrics.json"
    report = json.loads(path.read_text())
    report["independent_mono_musiccoca"] = {"window_seconds": 8, "cosine_to_reference_by_start": cosines}
    save_json(path, report)
    print(json.dumps(cosines, indent=2))


def prepare_drive(webclap=False):
    original = json.loads((HERE / "telemetry-metrics.json").read_text())
    base = next(take for take in original["refinement_patches"] if take["id"] == original["ranked"][0])
    if webclap:
        candidates = [dict(base, id=device, motorDrive=dict(device=device, returnDb=-18)) for device in ("crunch", "openrb")]
    else:
        candidates = [
            dict(base, id=device, motorDrive=dict(device=device, inputDb=drive, outputDb=-9, returnDb=-17))
            for device, drive in [("asymmetric", 24), ("fold", 21)]
        ]
    save_json(PUBLIC / "candidates.json", candidates)


def finish_drive(webclap=False):
    original = HERE / "telemetry-audition.wav"
    reference = features(HERE / "telemetry-reference.wav")
    baseline = features(original)
    baseline_sub = float(db_power(np.mean(bandpass(decode(original).mean(axis=1), 30, 90) ** 2)))
    target = master(original)["lufs"]
    engine = json.loads((CAPTURES / "browser-metrics.json").read_text()) if webclap else None
    results = {}
    for candidate in json.loads((PUBLIC / "candidates.json").read_text()):
        device = candidate["id"]
        source = CAPTURES / f"{device}.wav"
        gain = target - master(source)["lufs"]
        output = HERE / f"telemetry-{device}.wav"
        subprocess.run([
            "ffmpeg", "-y", "-v", "error", "-i", str(source), "-af", f"volume={gain:.4f}dB",
            "-c:a", "pcm_s24le", str(output),
        ], check=True)
        level = master(output)
        if abs(level["lufs"] - target) > .1 or level["true_peak_dbtp"] > -1:
            raise ValueError(f"Unmatched or clipped distortion render: {level}")
        measured = features(output)
        low_mid_index = 1
        low_mid_gain = measured["relative_bands_db"][low_mid_index] - baseline["relative_bands_db"][low_mid_index]
        if abs(low_mid_gain) < .3:
            raise ValueError(f"Drive made almost no change to the motor band: {device} {low_mid_gain:.2f} dB")
        output_sub = float(db_power(np.mean(bandpass(decode(output).mean(axis=1), 30, 90) ** 2)))
        results[device] = {
            "patch": candidate["motorDrive"], **level, "motor_band_gain_relative_to_sub_db": low_mid_gain,
            "sub_gain_after_level_matching_db": output_sub - baseline_sub,
            "sub_break_db": measured["sub_break_db"],
            "relative_bands_db": measured["relative_bands_db"],
            "distance_to_reference": distance(reference, measured),
        }
        if engine is not None:
            bypass = decode(CAPTURES / f"{device}-bypass.wav")
            wet = decode(source)
            difference = float(db_power(np.mean((wet - bypass) ** 2)))
            if difference < -55 or device not in engine["webclapControls"]:
                raise ValueError(f"No verified DSP change against the plug-in bypass: {device}")
            results[device].update(
                sdk=engine["sdk"], parameters=engine["webclapControls"][device],
                wet_minus_bypass_dbfs=difference,
                bundle_sha256=hashlib.sha256((PUBLIC / "webclap" / f"{device}.wclap.tar.gz").read_bytes()).hexdigest(),
            )
    report = {
        "measured_band_to_sub_hz": "180–500 relative to 30–90",
        "reference_motor_band_db": reference["relative_bands_db"][1],
        "baseline_motor_band_db": baseline["relative_bands_db"][1],
        "baseline_distance_to_reference": distance(reference, baseline),
        "candidates": results,
    }
    prefix = "webclap" if webclap else "distortion"
    save_json(HERE / f"telemetry-{prefix}-metrics.json", report)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["prepare", "propose", "refine", "finish", "audit", "prepare-drive",
                                           "finish-drive", "prepare-webclap", "finish-webclap"])
    parser.add_argument("--source", type=Path, default=REFERENCE)
    args = parser.parse_args()
    if args.action == "prepare":
        prepare(args.source)
    elif args.action == "propose":
        propose()
    elif args.action == "refine":
        refine()
    elif args.action == "finish":
        finish()
    elif args.action == "audit":
        audit()
    elif args.action in ("prepare-drive", "prepare-webclap"):
        prepare_drive(webclap=args.action == "prepare-webclap")
    else:
        finish_drive(webclap=args.action == "finish-webclap")
