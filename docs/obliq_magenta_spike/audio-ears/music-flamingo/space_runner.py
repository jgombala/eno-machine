"""Run the same listening prompt on the two level-matched eight-second clips."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import wave

import requests


ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
SPACE = "https://nvidia-music-flamingo.hf.space/gradio_api"
MODEL = "nvidia/music-flamingo-2601-hf"
PROMPT = (
    "Analyze the audible production of this eight-second dance-music excerpt. "
    "Focus on the sounds between kicks: pitched body and harmonics, percussion, echoes or "
    "tails, and how dense or sparse those gaps sound. Give specific observations with "
    "approximate timestamps, using the 0–2, 2–4, 4–6 and 6–8 second ranges where useful. "
    "Identify at least two audible moments that stand out, if you can hear them. "
    "Separate audible evidence from guesses about production. Say when a layer or time is unclear. "
    "Keep the answer concise and do not guess equipment brands."
)
CLIPS = {
    "metro": (ROOT / "metro-tone/metro-low-mid.wav", "excerpt-a.wav"),
    "relay": (ROOT / "metro-tone/tone-g.wav", "excerpt-b.wav"),
}
FOCUSED_PROMPT = (
    "Compare the two passages in this audio. A plays from 0.0 to 2.0 seconds. B plays from "
    "2.5 to 4.5 seconds, following half a second of quiet between them. Both have a kick every "
    "half second. Between the kick and the next offbeat, what pitched or bright texture carries "
    "through in each passage? In particular compare 0.60–0.73 in A with 3.10–3.23 in B. "
    "Describe a concrete audible difference, with the time range if you can support it. "
    "Use a short answer and mark any uncertainty about layers or effects."
)


def require_ok(response, action):
    if not response.ok:
        raise RuntimeError(f"{action} returned {response.status_code}: {response.text[:700]}")
    return response


def submit(session, path, alias, prompt=PROMPT):
    with path.open("rb") as audio:
        result = session.post(f"{SPACE}/upload", files={"files": (alias, audio, "audio/wav")},
                              timeout=(15, 55))
    uploaded = require_ok(result, "Audio upload").json()[0]
    sample = {"path": uploaded, "orig_name": alias, "meta": {"_type": "gradio.FileData"}}
    result = session.post(f"{SPACE}/call/infer", json={"data": [sample, "", prompt]}, timeout=(15, 40))
    return require_ok(result, "Inference submission").json()["event_id"]


def wait_for_result(session, event_id):
    with session.get(f"{SPACE}/call/infer/{event_id}", stream=True, timeout=(15, 150)) as result:
        require_ok(result, "Inference result")
        event = None
        for line in result.iter_lines(decode_unicode=True):
            if line.startswith("event:"):
                event = line.partition(":")[2].strip()
            if line.startswith("data:") and event in {"complete", "error"}:
                data = json.loads(line.partition(":")[2])
                if event == "error":
                    raise RuntimeError(f"Music Flamingo inference error: {data}")
                if not data or not isinstance(data[0], str) or not data[0].strip():
                    raise RuntimeError("Music Flamingo returned no answer")
                return data[0]
    raise RuntimeError("Music Flamingo closed the stream before returning an answer")


def focused():
    rate = 48_000
    with tempfile.TemporaryDirectory(dir=HERE) as folder, requests.Session() as session:
        path = Path(folder) / "paired.wav"
        with wave.open(str(path), "wb") as out:
            out.setparams((2, 2, rate, 0, "NONE", "not compressed"))
            for index, (clip, _) in enumerate(CLIPS.values()):
                if index:
                    out.writeframes(bytes(rate * 2))
                frames = subprocess.check_output([
                    "ffmpeg", "-v", "error", "-ss", "4", "-i", str(clip), "-t", "2",
                    "-ar", str(rate), "-ac", "2", "-f", "s16le", "-",
                ])
                if len(frames) != rate * 8:
                    raise ValueError("Expected exactly two seconds of stereo frames")
                out.writeframes(frames)
        print("Submitting paired 4–6 second windows", flush=True)
        answer = wait_for_result(session, submit(session, path, "paired.wav", FOCUSED_PROMPT))
    report = {"model": MODEL, "segments": {"metro": [0, 2], "relay": [2.5, 4.5]},
              "source_excerpt_seconds": [4, 6], "prompt": FOCUSED_PROMPT, "answer": answer}
    (HERE / "focused-result.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Received paired answer", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--focused", action="store_true", help="Compare the two 4–6 second windows in one input")
    if parser.parse_args().focused:
        focused()
        return
    report = {"model": MODEL, "space": "https://huggingface.co/spaces/nvidia/music-flamingo", "prompt": PROMPT, "clips": {}}
    output = HERE / "space-results.json"
    with requests.Session() as session:
        for label, (path, alias) in CLIPS.items():
            print(f"Submitting {label}", flush=True)
            event_id = submit(session, path, alias)
            print(f"Waiting for {label}", flush=True)
            report["clips"][label] = {
                "filename": path.name,
                "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                "answer": wait_for_result(session, event_id),
            }
            output.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            print(f"Received {label}", flush=True)


if __name__ == "__main__":
    main()
