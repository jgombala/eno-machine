#!/usr/bin/env python3
"""Render the composer’s lead motif using the official Magenta RT2 MLX engine."""

import argparse
import json
import math
import time
from pathlib import Path


RATE = 48_000
SAMPLES_PER_FRAME = 1920
MODEL = "mrt2_small"
PROMPT = (
    "Solo gated metallic wavetable synthesizer riff with short sharp attacks, "
    "dark industrial techno lead, narrow register, no drums, no bass, "
    "no vocals, no backing instruments"
)


def lead_roll(events, sample_count):
    """Translate composer note onsets and holds to MRT2's 25 Hz piano roll."""
    roll = [[0] * 128 for _ in range(math.ceil(sample_count / SAMPLES_PER_FRAME))]
    for event in events:
        start, gate, pitch = event["frame"], event["gate_frames"], event["note"]
        if event["role"] != "lead" or not 0 <= start < sample_count or gate <= 0 or not 0 <= pitch < 128:
            raise ValueError(f"Invalid lead event {event}")
        onset = min(len(roll) - 1, (start + SAMPLES_PER_FRAME // 2) // SAMPLES_PER_FRAME)
        release = math.ceil((start + gate) / SAMPLES_PER_FRAME)
        roll[onset][pitch] = 2
        for frame in range(onset + 1, min(len(roll), release)):
            roll[frame][pitch] = max(1, roll[frame][pitch])
    if not any(2 in frame for frame in roll):
        raise ValueError("Input trace has no note onsets.")
    return roll


def generate(args):
    import mlx.core as mx
    import numpy as np
    import soundfile as sf
    from magenta_rt import MagentaRT2StdMlxfn, __version__, paths
    from magenta_rt.config import DRUM_PIANOROLL, MUSICCOCA, PIANOROLL_WITH_ONSETS

    trace = json.loads(args.events.read_text())
    if trace["sample_rate"] != RATE or trace["bars"] != 8:
        raise ValueError("Expected an eight-bar 48 kHz Red Desert Relay trace.")
    sample_count = trace["frame_count"]
    roll = lead_roll(trace["events"], sample_count)
    if min(args.latency_frames, args.tail_frames) < 0:
        raise ValueError("Alignment and tail frames must be nonnegative.")

    # Use the documented asset layout with an explicit local resource root.
    paths.set_magenta_home(args.magenta_home.expanduser().resolve())
    model_dir = paths.models_dir() / MODEL
    for suffix in (".mlxfn", "_state.safetensors"):
        if not (model_dir / f"{MODEL}{suffix}").is_file():
            raise FileNotFoundError(model_dir / f"{MODEL}{suffix}")
    for resource_dir in (paths.musiccoca_dir(), paths.spectrostream_dir()):
        if not resource_dir.is_dir():
            raise FileNotFoundError(resource_dir)

    guidance = {"musiccoca": 3.0, "notes": 5.0, "drums": 3.0}
    mx.random.seed(args.seed)
    model = MagentaRT2StdMlxfn(size=MODEL, temperature=1.0, top_k=40, cfg_scales=guidance)
    style = model.embed_style(args.prompt, use_mapper=True, seed=args.seed)
    conditioning = {
        MUSICCOCA.key: model.tokenize_style(style).tolist(),
        DRUM_PIANOROLL.key: [0],
    }

    idle = [0] * 128
    state = None
    chunks = []
    started = time.monotonic()
    for tokens in roll + [idle] * (args.latency_frames + args.tail_frames):
        conditioning[PIANOROLL_WITH_ONSETS.key] = tokens
        waveform, state = model.generate(conditioning=conditioning, frames=1, state=state)
        samples = waveform.samples
        if waveform.sample_rate != RATE or samples.shape != (SAMPLES_PER_FRAME, 2):
            raise RuntimeError(f"Unexpected MRT2 audio shape or sample rate: {samples.shape}")
        chunks.append(samples)

    raw = np.concatenate(chunks)
    offset = args.latency_frames * SAMPLES_PER_FRAME
    print_audio = raw[offset:offset + sample_count]
    if len(print_audio) != sample_count or not np.isfinite(raw).all():
        raise RuntimeError("MRT2 output contains non-finite samples or an incorrect duration.")
    peak = float(np.max(np.abs(print_audio)))
    if peak < 1e-4:
        raise RuntimeError("MRT2 rendered a silent layer.")

    sf.write(args.output, print_audio, RATE, subtype="FLOAT")
    if args.raw_output:
        sf.write(args.raw_output, raw, RATE, subtype="FLOAT")
    manifest = {
        "model": MODEL,
        "magenta_rt_version": __version__,
        "seed": args.seed,
        "prompt": args.prompt,
        "guidance": guidance,
        "temperature": 1.0,
        "top_k": 40,
        "composer_seed": trace["seed"],
        "input_trace": args.events.name,
        "drum_pianoroll_token": 0,
        "note_onsets": sum(frame.count(2) for frame in roll),
        "sample_rate": RATE,
        "sample_count": sample_count,
        "alignment_offset_samples": offset,
        "conditioning_frames_per_second": RATE / SAMPLES_PER_FRAME,
        "peak_linear": peak,
        "render_seconds": round(time.monotonic() - started, 2),
    }
    args.output.with_suffix(".json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(json.dumps(manifest, indent=2), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("events", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--magenta-home", type=Path, required=True,
                        help="Inner asset directory containing models/ and resources/.")
    parser.add_argument("--seed", type=int, default=20261204)
    parser.add_argument("--prompt", default=PROMPT)
    parser.add_argument("--latency-frames", type=int, default=0,
                        help="Measured capture lead-in to trim, in 40 ms frames.")
    parser.add_argument("--tail-frames", type=int, default=8)
    parser.add_argument("--raw-output", type=Path,
                        help="Also retain the full float32 capture including tail.")
    generate(parser.parse_args())


if __name__ == "__main__":
    main()
