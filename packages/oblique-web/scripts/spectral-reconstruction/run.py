"""Run a local WAV reconstruction, then score the actual openDAW bounce."""
import argparse
from dataclasses import asdict
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess

import numpy as np
import soundfile

from reconstruct import RATE, Window, fit_mel, seed_texture, split_tracks, synthesize_oscillators

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
DEFAULT_SDK = ROOT / ".cache/relay-cubed/node_modules"
FILES = ("low.wav", "mid.wav", "texture.wav")
MAX_SECONDS = 30
LEVEL_TOLERANCE = .08
MIN_MATCH = 99.0


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def pcm(path, start, length):
    result = run("ffmpeg", "-nostdin", "-v", "error", "-ss", str(start), "-i", str(path),
                 "-map", "0:a:0", "-t", str(length), "-ac", "2", "-ar", str(RATE), "-f", "f32le", "pipe:1",
                 capture_output=True)
    samples = np.frombuffer(result.stdout, dtype="<f4").reshape(-1, 2)
    # At the nominal 100 BPM project setting, one openDAW tick is 30 PCM frames.
    frames = len(samples) // 30 * 30
    if frames < RATE//2 or not np.isfinite(samples[:frames]).all():
        raise ValueError("The excerpt must contain at least half a second of valid audio")
    return samples[:frames]


def loudness(path):
    result = run("ffmpeg", "-nostdin", "-v", "error", "-i", str(path), "-af",
                 "ebur128=metadata=1,ametadata=print:key=lavfi.r128.I:file=-", "-f", "null", "-",
                 capture_output=True, text=True)
    return float(result.stdout.rsplit("lavfi.r128.I=", 1)[1].splitlines()[0])


def sha(path):
    with path.open("rb") as payload:
        return hashlib.file_digest(payload, "sha256").hexdigest()


def write_pcm(path, samples):
    if not np.isfinite(samples).all() or float(np.max(np.abs(samples))) >= 1:
        raise ValueError(f"Cannot safely export {path.name}: invalid samples or clipped peaks")
    soundfile.write(path, samples, RATE, subtype="PCM_24")


def match_level(probe, samples, target, allow_close=True):
    soundfile.write(probe, samples, RATE, subtype="FLOAT")
    current = loudness(probe)
    if current <= -69.9:
        raise ValueError("The excerpt is too quiet for a loudness match")
    if allow_close and abs(target - current) <= LEVEL_TOLERANCE:
        return samples, 0
    gain_db = target - current
    return samples * 10**(gain_db/20), gain_db


def make_scope(length, focus):
    windows = {"full": {**asdict(Window(0, length)), "mode": "mel"}}
    fitted = [Window(0, length)]
    if focus:
        window = Window(*focus)
        if not (window.start >= 0 and window.length > 0 and window.start + window.length <= length + .5/RATE):
            raise ValueError("Focus window must lie inside the normalized excerpt")
        fitted.append(window)
        windows["focus"] = {**asdict(window), "mode": "mel"}
    windows["shifted"] = {**asdict(Window(.119*length, .342*length)), "mode": "mel"}
    windows["log_fft"] = {**asdict(Window(0, length)), "mode": "full"}
    return windows, fitted


def browser_scores(scope, reference, candidate):
    result = run("node", str(HERE / "score.mjs"), str(scope), str(reference), str(candidate),
                 capture_output=True, text=True)
    data = json.loads(result.stdout)
    del data["file"]
    return data


def minimum_match(scores, fitted_names):
    return min(scores[window][field] for window in fitted_names for field in ("exact", "exactAboveFloor"))


def build_project(work, mix, node_modules):
    stage = work / "openDAW"
    stage.mkdir()
    (stage / "node_modules").symlink_to(node_modules)
    for name in ("render.ts", "verify.html", "vite.config.mjs"):
        shutil.copyfile(HERE / name, stage / name)
    with (stage / "build.log").open("w") as log:
        run(str(node_modules / ".bin/vite"), "build", cwd=stage, stdout=log, stderr=subprocess.STDOUT)
    dist = stage / "dist"
    for name, samples in zip(FILES, split_tracks(mix)):
        soundfile.write(dist / name, samples, RATE, subtype="FLOAT")
    (dist / "project.json").write_text(json.dumps({"frames": len(mix)}))
    run("node", str(HERE / "run-headless.mjs"), str(stage))
    captures = stage / "captures"
    shutil.copyfile(captures / "reconstruction.odb", work.parent / "reconstruction.odb")
    return captures / "openDAW-float.wav"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Local WAV or an FFmpeg-readable recording")
    parser.add_argument("--output", type=Path, required=True, help="New output directory")
    parser.add_argument("--start", type=float, default=0, help="Excerpt start in the input")
    parser.add_argument("--seconds", type=float, default=14.4, help="Excerpt length, up to 30 seconds")
    parser.add_argument("--focus", nargs=2, type=float, metavar=("START", "LENGTH"), help="Optional second window, relative to the excerpt")
    parser.add_argument("--phase-iterations", type=int, default=160)
    parser.add_argument("--fit-iterations", type=int, default=240)
    parser.add_argument("--seed", type=int, default=6704)
    parser.add_argument("--texture-seed", type=Path, help="Optional 48 kHz stereo resynthesized seed with the exact excerpt length")
    parser.add_argument("--node-modules", type=Path, default=Path(os.environ.get("OBLIQ_OPENDAW_NODE_MODULES", DEFAULT_SDK)))
    parser.add_argument("--require-match", action="store_true", help="Exit 2 if the post-openDAW fitted views miss 99%%")
    args = parser.parse_args()
    if not 0 <= args.start < math.inf or not .5 <= args.seconds <= MAX_SECONDS:
        parser.error("Enter a nonnegative start and an excerpt between .5 and 30 seconds")
    if min(args.phase_iterations, args.fit_iterations) < 1:
        parser.error("Both iteration counts must be positive")
    sdk = args.node_modules.resolve()
    if not (sdk / ".bin/vite").is_file():
        parser.error("Set --node-modules to the installed openDAW 0.0.192 and Vite directory")

    out = args.output.resolve()
    out.mkdir(parents=True)
    work = out / "work"
    work.mkdir()
    probe, reference_path = work / "probe.wav", out / "reference.wav"
    reference = pcm(args.input, args.start, args.seconds)
    length = len(reference) / RATE
    windows, fitted_windows = make_scope(length, args.focus)
    fitted_names = ["full", "focus"] if args.focus else ["full"]
    scope = out / "scope.json"
    scope.write_text(json.dumps({"windows": windows}, indent=2) + "\n")
    soundfile.write(probe, reference, RATE, subtype="FLOAT")
    peak_db = 20 * np.log10(max(1e-10, float(np.max(np.abs(reference)))))
    target = min(-19., loudness(probe) - peak_db - 3.)
    reference, _ = match_level(probe, reference, target, allow_close=True)
    write_pcm(reference_path, reference)
    reference, _ = soundfile.read(reference_path, dtype="float32")
    target = loudness(reference_path)

    if args.texture_seed:
        texture, rate = soundfile.read(args.texture_seed, dtype="float32")
        if rate != RATE or texture.shape != reference.shape or not np.isfinite(texture).all():
            raise ValueError("Texture seed must be finite 48 kHz stereo with the normalized excerpt length")
    else:
        print(f"Reconstructing mid/side texture from magnitudes, seed {args.seed}", flush=True)
        texture = seed_texture(reference, args.phase_iterations, args.seed)
    print("Reconstructing low and mid frequencies from measured oscillator controls", flush=True)
    initial = synthesize_oscillators(reference, texture)
    best = None

    def checkpoint(iteration, samples, internal_match):
        nonlocal best
        if not np.isfinite(samples).all():
            raise ValueError("The spectral fit produced invalid samples")
        candidate, gain_db = match_level(probe, samples, target)
        if float(np.max(np.abs(candidate))) >= 1:
            print(f"Fit {iteration}: skipping a checkpoint that would clip at matched loudness", flush=True)
            return
        candidate_path = work / f"checkpoint-{iteration}.wav"
        write_pcm(candidate_path, candidate)
        scores = browser_scores(scope, reference_path, candidate_path)
        score = minimum_match(scores, fitted_names)
        print(f"Fit {iteration}: {100*internal_match:.3f}% fitting grid, {score:.3f}% weakest Lab score", flush=True)
        if best is None or score > best[0]:
            best = (score, candidate_path, iteration, gain_db)

    fit_mel(reference, initial, fitted_windows, args.fit_iterations, checkpoint)
    if best is None:
        raise ValueError("All fit checkpoints would clip at the matched loudness")
    _, checkpoint_path, winning_iteration, gain_db = best
    checkpoint_pcm, _ = soundfile.read(checkpoint_path, dtype="float32")
    float_render = build_project(work, checkpoint_pcm, sdk)
    rendered, rate = soundfile.read(float_render, dtype="float32")
    if rate != RATE or rendered.shape != reference.shape:
        raise ValueError("openDAW returned an unexpected sample rate or clip length")
    bounce = out / "reconstruction.wav"
    write_pcm(bounce, rendered)
    scores = browser_scores(scope, reference_path, bounce)
    reconstructed_lufs = loudness(bounce)
    minimum = minimum_match(scores, fitted_names)
    passed = minimum >= MIN_MATCH and abs(reconstructed_lufs - target) <= LEVEL_TOLERANCE
    report = {
        "passed": passed, "minimum_fitted_pixel_match": minimum, "threshold_percent": MIN_MATCH,
        "scope": windows, "fitted_views": fitted_names, "scores": scores,
        "lufs": {"reference": target, "render": reconstructed_lufs}, "seconds": length,
        "input_sha256": sha(args.input), "reference_sha256": sha(reference_path), "render_sha256": sha(bounce),
        "round": winning_iteration, "seed": args.seed, "texture_seed_sha256": sha(args.texture_seed) if args.texture_seed else None,
        "checkpoint_gain_db": gain_db, "source_pcm_identical_fraction": float(np.mean(reference == rendered)),
        "openDAW": json.loads((float_render.parent / "browser-metrics.json").read_text()),
    }
    (out / "measurements.json").write_text(json.dumps(report, indent=2) + "\n")
    print(f"Actual openDAW bounce: weakest fitted view {minimum:.3f}% exact. Gate {'passed' if passed else 'missed'}.", flush=True)
    if args.require_match and not passed:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
