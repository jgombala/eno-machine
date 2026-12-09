import hashlib
import json
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

work = Path(__file__).resolve().parent
sys.path.insert(0, str(work / "tinymu-src" / "src"))

import torch
import yaml
from transformers import AutoTokenizer
from models.m2t import m2t
from data_handling.dataset_utils import load_audio

source_dir = Path("_docs/obliq_magenta_spike/telemetry-reset")
inputs = {"A": "reset-industrial.wav", "B": "reset-reference.wav"}
groups = [("first", 0.0), ("break", 4.4)]
decoded = {}
for label, filename in inputs.items():
    source = source_dir / filename
    print(json.dumps({"source": label, "sha256": hashlib.sha256(source.read_bytes()).hexdigest()}), flush=True)
    for window, start in groups:
        target = work / f"clip-{label}-{window}.wav"
        subprocess.run(["ffmpeg", "-y", "-nostdin", "-loglevel", "error", "-ss", str(start),
                        "-i", str(source), "-t", "10", "-af", "pan=mono|c0=0.5*c0+0.5*c1",
                        "-ar", "32000", "-c:a", "pcm_s24le", str(target)], check=True)
        audio = load_audio(str(target))
        assert len(audio) >= 319_995 and audio.square().mean().item() > 1e-6
        decoded[label, window] = target

weights = work / "tinymu-weights"
config = yaml.safe_load((weights / "tinymu.yaml").read_text())["model"]
config["encoder"]["matpac_ckpt_path"] = str(weights / "matpac_plus_as_48_1_map_enconly.pt")
torch.set_num_threads(4)
original_load = torch.load

def load_on_cpu(*args, **kwargs):
    kwargs.setdefault("map_location", "cpu")
    return original_load(*args, **kwargs)

with patch.object(torch, "load", load_on_cpu):
    model = m2t(config)
checkpoint = original_load(weights / "tinymu.pt", map_location="cpu", weights_only=False)
model.load_state_dict(checkpoint["model"])
del checkpoint
model.eval()
tokenizer = AutoTokenizer.from_pretrained(config["decoder"]["textdec_name"], local_files_only=True)
tokenizer.add_special_tokens({"pad_token": "!"})
print("MODEL_READY", flush=True)

tasks = [
    ("first", "caption", "Describe the music you hear."),
    ("break", "caption", "Describe the music you hear."),
    ("break", "texture", "Describe the timbre and the textures of the sounds you hear. Which sounds are sustained and which are percussive?"),
    ("break", "arrangement", "Describe any change in the sound around the middle of this audio."),
]
with torch.inference_mode():
    for window, task, prompt in tasks:
        labels = ("A", "B") if task == "caption" else ("B", "A")
        results = model.generate(samples=[(str(decoded[label, window]), prompt) for label in labels],
                                 max_len=108, top_p=.8, temperature=1.0, tokenizer=tokenizer,
                                 device="cpu", strategy="greedy")
        assert len(results) == len(labels)
        for label, answer in zip(labels, results):
            print(json.dumps({"clip": label, "window": window, "task": task, "prompt": prompt, "answer": answer}), flush=True)
