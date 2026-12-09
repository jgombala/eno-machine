"""Capture the blind prompts and responses for the Telemetry comparison."""
from pathlib import Path
import json

work = Path(__file__).parent
def read_jsonl(name):
    records = (work / name).read_text(encoding="utf-8").splitlines()
    return [json.loads(line) for line in records if line.startswith("{")]

result = {
    "sources": {
        "reference": "reset-reference.wav",
        "industrial": "reset-industrial.wav",
        "duration_seconds_per_clip": 14.4,
        "wav_format": "48 kHz stereo PCM, level-matched within 0.1 LU",
    },
    "TinyMU": {
        "model": "AndreasXi/TinyMU",
        "model_revision": "0735fc50bc8b881d687dedccdd48b742927611b3",
        "model_inputs": {
            "A": "industrial",
            "B": "reference",
            "format": "32 kHz mono PCM",
            "windows_seconds": {"first": [0, 10], "break": [4.4, 14.4]},
        },
        "transcript": read_jsonl("tinymu-results.jsonl"),
    },
    "Qwen2-Audio": {
        "model": "mlx-community/Qwen2-Audio-7B-Instruct-4bit",
        "model_revision": "c65570002626f41b4dc08b7b54f42f99f3e82e7f",
        "model_input_format": "16 kHz mono PCM",
        "full_excerpt_transcript": read_jsonl("qwen-results.jsonl"),
        "break_excerpt_seconds": [8, 10.6],
        "break_excerpt_transcript": read_jsonl("qwen-focus-results.jsonl"),
    },
}
for key in ("full_excerpt_transcript", "break_excerpt_transcript"):
    assert sum(row.get("event") == "result" for row in result["Qwen2-Audio"][key]) == 2
target = Path("_docs/obliq_magenta_spike/telemetry-reset/telemetry-audio-model-results.json")
target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(target)
