"""Match the dry and driven Cubed renders with gain alone."""

import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "audio-ears"))
from compare import RATE, bandpass, db_power, decode, ffmpeg, master


def match(stage):
    captures = stage / "captures"
    inputs = {
        "dry": captures / "acid-drive-bypass.wav",
        "driven": captures / "acid-drive.wav",
    }
    raw_levels = {take: master(path) for take, path in inputs.items()}
    target = min(-23, *(level["lufs"] - level["true_peak_dbtp"] - 1.5 for level in raw_levels.values()))
    result = {}
    for take, path in inputs.items():
        output = stage / f"cubed-{take}-level-matched.wav"
        gain = target - raw_levels[take]["lufs"]
        ffmpeg("-y", "-v", "error", "-i", str(path), "-af", f"volume={gain:.4f}dB",
               "-c:a", "pcm_s24le", str(output))
        samples = decode(output)
        level = master(output)
        if samples.shape != (round(14.4 * RATE), 2) or abs(level["lufs"] - target) > .1 or level["true_peak_dbtp"] > -1:
            raise ValueError(f"Invalid matched take {take}: {level}")
        mono = samples.mean(axis=1)
        result[take] = {
            **level,
            "crest_db": round(level["true_peak_dbtp"] - float(db_power(np.mean(mono**2))), 2),
            "3500_to_7000_hz_dbfs": round(float(db_power(np.mean(bandpass(mono, 3500, 7000)**2))), 2),
        }
    if result["dry"]["crest_db"] - result["driven"]["crest_db"] < 6:
        raise ValueError("The drive did not change the crest factor enough for this bench")
    return result


if __name__ == "__main__":
    print(json.dumps(match(Path(sys.argv[1])), indent=2))
