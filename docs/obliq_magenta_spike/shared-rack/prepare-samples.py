"""Generate the openDAW drum pad assets from the already licensed Fischer recordings."""
import array
import hashlib
import json
from pathlib import Path
import sys
import wave

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "packages/oblique-engine/assets/relay"
PAD_SPEC = (
    ("kick", "Kick", 36, 5, -3),
    ("clap", "Clap", 39, 6, -8),
    ("closed-hat", "Closed hat", 42, 7, -13),
    ("open-hat", "Open hat", 46, 7, -12),
    ("tight-kick", "Tight kick", 35, 5, -3),
)
RATE = 32_000

destination = Path(sys.argv[1])
destination.mkdir(parents=True, exist_ok=True)
samples = []
for index, (slug, name, midi, control, gain) in enumerate(PAD_SPEC, 1):
    origin = "kick" if slug == "tight-kick" else slug
    pcm = (SOURCE / f"{origin}.pcm").read_bytes()
    original_digest = hashlib.sha256(pcm).hexdigest()
    if slug == "tight-kick":
        frames = array.array("h", pcm)
        if sys.byteorder == "big":
            frames.byteswap()
        length = int(.22 * RATE)
        frames = array.array("h", (round(sample * (1 - frame / length))
                                  for frame, sample in enumerate(frames[:length])))
        if sys.byteorder == "big":
            frames.byteswap()
        pcm = frames.tobytes()
    target = destination / f"{slug}.wav"
    with wave.open(str(target), "wb") as stream:
        stream.setparams((1, 2, RATE, len(pcm) // 2, "NONE", "not compressed"))
        stream.writeframes(pcm)
    samples.append({
        "id": slug, "name": name, "note": midi, "control": control, "gainDb": gain,
        "uuid": f"1e5633bf-b21d-4e5c-abc1-8d273ce0290{index}", "file": target.name,
        "duration": (len(pcm) // 2) / RATE, "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        "recordingSha256": original_digest,
    })
manifest = {
    "id": "obliq.cubed-fischer-808", "version": 1, "openDawSdk": "0.0.192",
    "bpm": 120, "instrument": "Cubed", "drumRack": "Playfield",
    "license": "CC0-1.0", "credits": "Michael Fischer, 1994 Roland TR-808 sample set",
    "sampleSource": "https://github.com/tidalcycles/sounds-tr808-fischer/tree/85fbecf1bec32553395625ea659e2a56dfd7c0e1",
    "kits": [["kick", "clap", "closed-hat", "open-hat"], ["tight-kick", "clap", "closed-hat", "open-hat"]],
    "samples": samples,
}
destination.joinpath("manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
