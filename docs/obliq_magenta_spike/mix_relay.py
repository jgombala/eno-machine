"""Print a level-matched drum reference and the first Red Desert Relay audition."""

import json
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt
import soundfile as sf


ROOT = Path(__file__).resolve().parent
SAMPLE_RATE = 48_000
FRAMES = 698_182
SYNTH_ADVANCE = 3_360  # Median onset-energy lag of 70 ms in this render.


def read_stereo(name, start=0):
    samples, sample_rate = sf.read(
        ROOT / name, start=start, frames=FRAMES, dtype="float64", always_2d=True
    )
    if sample_rate != SAMPLE_RATE or samples.shape != (FRAMES, 2):
        raise ValueError(f"{name} must be 48 kHz stereo and exactly {FRAMES} frames")
    if not np.isfinite(samples).all() or not np.any(samples):
        raise ValueError(f"{name} contains invalid or silent audio")
    return samples


def level_db(level):
    return float(20 * np.log10(level))


def measure(samples):
    return {
        "peak_dbfs": round(level_db(np.max(np.abs(samples))), 2),
        "rms_dbfs": round(level_db(np.sqrt(np.mean(np.square(samples)))), 2),
    }


def set_gain(samples, target_rms, peak_limit):
    levels = measure(samples)
    gain_db = min(target_rms - levels["rms_dbfs"], peak_limit - levels["peak_dbfs"])
    return samples * 10 ** (gain_db / 20), round(gain_db, 2)


def main():
    drums = read_stereo("relay_drums.wav")
    synth = read_stereo("relay_synth_raw.wav", start=SYNTH_ADVANCE)
    filtered = sosfilt(butter(2, 110, btype="highpass", fs=SAMPLE_RATE, output="sos"), synth, axis=0)
    drum_reference, drum_gain = set_gain(drums, target_rms=-27, peak_limit=-7)
    synth_layer, synth_gain = set_gain(filtered, target_rms=-28, peak_limit=-10)
    mix = drum_reference + synth_layer
    if measure(mix)["peak_dbfs"] > -2:
        raise ValueError("Mix lacks headroom. Lower the track gains and print it again.")

    sf.write(ROOT / "relay_drums_reference.wav", drum_reference, SAMPLE_RATE, subtype="PCM_24")
    sf.write(ROOT / "relay_synth_aligned.wav", synth_layer, SAMPLE_RATE, subtype="PCM_24")
    sf.write(ROOT / "relay_mix.wav", mix, SAMPLE_RATE, subtype="PCM_24")
    report = {
        "sample_rate": SAMPLE_RATE,
        "frames": FRAMES,
        "synth_advance_samples": SYNTH_ADVANCE,
        "synth_highpass_hz": 110,
        "drum_gain_db": drum_gain,
        "synth_gain_db": synth_gain,
        "drums_reference": measure(drum_reference),
        "synth_in_mix": measure(synth_layer),
        "mix": measure(mix),
    }
    (ROOT / "relay_mix_metrics.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report))


if __name__ == "__main__":
    main()
