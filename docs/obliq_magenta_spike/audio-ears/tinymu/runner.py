"""Run the official TinyMU audio model on two short, privately supplied clips."""

import base64
from contextlib import redirect_stdout
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import wave
from unittest.mock import patch


CODE_REVISION = "385133d3df4460b749d3d774c93edd4016bd4bac"
MODEL_REVISION = "0735fc50bc8b881d687dedccdd48b742927611b3"
CHECKPOINT = "tinymu.pt"
ENCODER = "matpac_plus_as_48_1_map_enconly.pt"
PROMPTS = (
    ("caption", "Describe the music you hear."),
    ("texture", "Describe the synth tone, rhythmic layers, distortion and space you hear. Which layers fill the space between drum hits?"),
    ("arrangement", "How does the music change from the first half to the second half? Describe what you hear in the drums, bass, synth and effects."),
)


def clip_payload(label):
    prefix = f"OBLIQ_{label.upper()}_"
    names = [
        name
        for name in os.environ
        if name.startswith(prefix) and name[len(prefix):].isdecimal()
    ]
    chunks = {int(name[len(prefix):]): os.environ.pop(name) for name in names}
    if not chunks or sorted(chunks) != list(range(len(chunks))):
        raise ValueError(f"Missing or non-consecutive audio chunks for {label}")
    return base64.b64decode("".join(chunks[i] for i in range(len(chunks))), validate=True)


def decode_clip(payload, destination):
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-map", "0:a:0",
         "-ac", "1", "-ar", "32000", "-t", "8", "-c:a", "pcm_s16le", str(destination)],
        input=payload,
        check=True,
    )
    with wave.open(str(destination), "rb") as track:
        duration = track.getnframes() / track.getframerate()
    if duration < 7.95:
        raise ValueError(f"Expected an eight-second clip, decoded {duration:.3f}s")
    return round(duration, 3)


def load_model(workspace):
    import torch
    import yaml
    from huggingface_hub import snapshot_download
    from transformers import AutoTokenizer

    source = workspace / "source"
    source.mkdir()
    commands = (
        ["git", "init", "--quiet"],
        ["git", "fetch", "--depth", "1", "--quiet", "https://github.com/xiquan-li/TinyMU.git", CODE_REVISION],
        ["git", "checkout", "--quiet", "--detach", "FETCH_HEAD"],
    )
    for command in commands:
        subprocess.run(command, cwd=source, check=True)
    sys.path.insert(0, str(source / "src"))
    from models.m2t import m2t

    weights = Path(snapshot_download(
        repo_id="AndreasXi/TinyMU",
        revision=MODEL_REVISION,
        local_dir=workspace / "weights",
        allow_patterns=["tinymu.yaml", CHECKPOINT, ENCODER],
    ))
    config = yaml.safe_load((weights / "tinymu.yaml").read_text())["model"]
    config["encoder"]["matpac_ckpt_path"] = str(weights / ENCODER)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    torch.set_num_threads(max(1, min(8, int(os.getenv("OBLIQ_TINYMU_THREADS", "2")))))
    load = torch.load

    def load_on_cpu(*args, **kwargs):
        kwargs.setdefault("map_location", "cpu")
        return load(*args, **kwargs)

    # Upstream MATPAC calls torch.load without a device mapping.
    with patch.object(torch, "load", load_on_cpu):
        model = m2t(config)
    checkpoint = load(weights / CHECKPOINT, map_location="cpu", weights_only=False)
    model.load_state_dict(checkpoint["model"])
    del checkpoint
    model.to(device).eval()
    tokenizer = AutoTokenizer.from_pretrained(config["decoder"]["textdec_name"])
    tokenizer.add_special_tokens({"pad_token": "!"})
    return torch, model, tokenizer, device


def emit(record):
    print(json.dumps(record, ensure_ascii=False), flush=True)


def main():
    with tempfile.TemporaryDirectory(prefix="obliq-tinymu-") as workdir:
        workspace = Path(workdir)
        clips = {}
        inputs = {label: clip_payload(label) for label in ("metro", "relay")}
        for label, payload in inputs.items():
            path = workspace / f"{label}.wav"
            seconds = decode_clip(payload, path)
            clips[label] = path
            emit({"event": "audio_decoded", "clip": label, "seconds": seconds,
                  "transport_sha256": hashlib.sha256(payload).hexdigest()})
        with redirect_stdout(sys.stderr):
            torch, model, tokenizer, device = load_model(workspace)
        emit({"event": "model_loaded", "device": device, "model": "AndreasXi/TinyMU",
              "code_revision": CODE_REVISION, "model_revision": MODEL_REVISION,
              "decoder": "upstream_greedy"})
        with torch.inference_mode():
            for key, prompt in PROMPTS:
                with redirect_stdout(sys.stderr):
                    output = model.generate(
                        samples=[(str(path), prompt) for path in clips.values()],
                        max_len=112, top_p=.8, temperature=1.0,
                        tokenizer=tokenizer, device=device, strategy="greedy",
                    )
                if len(output) != len(clips):
                    raise RuntimeError(f"Expected {len(clips)} outputs for {key}, got {len(output)}")
                for label, answer in zip(clips, output):
                    emit({"event": "analysis", "clip": label, "test": key, "prompt": prompt, "answer": answer})


if __name__ == "__main__":
    main()
