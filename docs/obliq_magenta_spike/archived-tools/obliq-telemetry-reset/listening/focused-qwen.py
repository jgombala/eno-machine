import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from mlx_audio.stt.utils import load_model

work = Path(__file__).parent
checkpoint = Path(sys.argv[1])
assert checkpoint.is_dir()
model = load_model(str(checkpoint))
print(json.dumps({"event":"model_ready","revision":checkpoint.name}), flush=True)
source_dir = Path("_docs/obliq_magenta_spike/telemetry-reset")
sources = {name: source_dir / f"reset-{name}.wav" for name in ("reference", "industrial")}
def read_pcm(source):
    pcm = subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-i", str(source),
                          "-af", "pan=mono|c0=0.5*c0+0.5*c1", "-ar", "16000",
                          "-c:a", "pcm_f32le", "-f", "f32le", "pipe:1"],
                         capture_output=True, check=True).stdout
    audio = np.frombuffer(pcm, dtype="<f4")
    assert len(audio) == 230_400 and np.std(audio) > 0.005
    return audio
decoded = {name:read_pcm(path) for name,path in sources.items()}
prompt = (
    "Compare these two instrumental audio clips using only what you hear. "
    "Describe 2 or 3 differences in texture or arrangement, referring to Audio 1 and Audio 2. "
    "Compare the sound between the percussion hits and around 9 seconds in each clip. "
    "Use timestamps only when clear. Do not guess the recording equipment, instruments, or effects. "
    "If you cannot distinguish a feature, say so. Answer in under 90 words."
)
decoded = {name:wave[128000:169600] for name,wave in decoded.items()}
prompt = "Listen to these two short excerpts. Which excerpt has a more pitched, note-like sound when the low beat backs off, Audio 1 or Audio 2? Which has more continuous bright grit in the gaps between hits? Answer separately for each question in one sentence each. If unclear, say unclear."
for order in (("industrial", "reference"), ("reference", "industrial")):
    print(json.dumps({"event":"start","audio_order":order}), flush=True)
    answer = model.generate([decoded[name] for name in order], max_tokens=70, temperature=0, prompt=prompt)
    print(json.dumps({"event":"result","audio_order":order,"prompt":prompt,"answer":answer.text}, ensure_ascii=False), flush=True)
