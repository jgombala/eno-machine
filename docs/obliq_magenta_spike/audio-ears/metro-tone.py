"""Compare upper-band activity in two cached stereo masters between beat attacks."""

import json
from pathlib import Path

import numpy as np
from scipy import signal

from compare import RATE, bandpass, decode


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
WINDOWS_MS = [(100, 150), (150, 215), (340, 390), (390, 455)]


def excerpt(path, start_seconds):
    start = round(start_seconds * RATE)
    return decode(path)[start:start + 8 * RATE].mean(axis=1)


def spectrum(audio, window_ms, hop_ms, fft_size=8_192):
    window = RATE * window_ms // 1000
    hop = RATE * hop_ms // 1000
    hz, seconds, coefficients = signal.stft(
        audio, fs=RATE, nperseg=window, noverlap=window - hop, nfft=fft_size
    )
    return hz, seconds, np.abs(coefficients) ** 2


def db(numerator, denominator):
    return round(float(10 * np.log10(numerator / denominator)), 2)


def off_transient_tone(audio):
    hz, seconds, power = spectrum(audio, window_ms=40, hop_ms=5)
    phase_ms = np.round((seconds % .5) * 1_000).astype(int)
    mid = power[(hz >= 300) & (hz < 2_500)].sum(axis=0)
    upper = power[(hz >= 2_500) & (hz < 8_000)].sum(axis=0)
    result = {}
    for start, end in WINDOWS_MS:
        window = (phase_ms >= start) & (phase_ms < end) & (seconds < 7.9)
        result[f"{start}–{end} ms"] = db(upper[window].sum(), mid[window].sum())
    return result


def pitched_example(audio):
    hz, seconds, power = spectrum(audio, window_ms=50, hop_ms=10, fft_size=16_384)
    # Around 1.1 s from the anchored beat, the peaks form a roughly 164 Hz comb.
    fundamental = 164
    upper_band = (hz >= 2_500) & (hz <= 4_200)
    distance = np.abs(hz - np.rint(hz / fundamental) * fundamental)
    inside_comb = (distance <= 14) & upper_band
    note_spectra = {}
    for at in [1.10, 1.11, 1.13, 1.16, 1.18]:
        frame = power[:, np.argmin(np.abs(seconds - at))]
        partials = [
            np.max(frame[np.abs(hz - fundamental * harmonic) < 19])
            for harmonic in range(1, 25)
        ]
        note_spectra[round(at + .02, 2)] = {
            "band_energy_near_multiples_percent": round(
                float(100 * frame[inside_comb].sum() / frame[upper_band].sum()), 1
            ),
            "partials_15_to_24_vs_4_to_14_db": db(sum(partials[14:]), sum(partials[3:14])),
        }
    return {
        "approx_fundamental_hz": fundamental,
        "percent_of_band_in_comb_mask": round(
            100 * np.count_nonzero(inside_comb) / np.count_nonzero(upper_band), 1
        ),
        "source_seconds": note_spectra,
    }


def offbeat_breakpoint(audio):
    # Eight beats before the phrase change and eight after it, at 120 BPM.
    step_ms = 5
    hop = RATE * step_ms // 1_000
    beat = 500 // step_ms
    audio = np.pad(audio, (0, 16 * beat * hop - len(audio)))
    result = {}
    for low, high in [(3_000, 6_000), (6_000, 10_000), (8_000, 14_000)]:
        power = (bandpass(audio, low, high).reshape(16, beat, hop) ** 2).mean(axis=2)
        region = slice(255 // step_ms, 305 // step_ms)
        early, late = power[:8, region].mean(), power[8:, region].mean()
        peaks = np.argmax(power[:, 45:66], axis=1) + 45
        result[f"{low}–{high} Hz"] = {
            "opening_offbeat_mean_dbfs": db(early, 1),
            "second_phrase_offbeat_mean_dbfs": db(late, 1),
            "change_db": db(late, early),
            "peak_offset_per_beat_ms": (peaks * step_ms).tolist(),
        }
    return result


if __name__ == "__main__":
    metro = excerpt(ROOT / ".cache/relay-references/DdMYmpMOP0U.mp4", .02)
    obliq = excerpt(HERE.parent / "arrangement-ab/A_open303_reference.wav", 12)
    measured = {
        "upper_2500_to_8000_hz_relative_to_300_to_2500_hz": {
            "Metro Acid": off_transient_tone(metro),
            "Open303 reference": off_transient_tone(obliq),
        },
        "Metro Acid example": pitched_example(metro),
        "Metro Acid offbeat breakpoint": offbeat_breakpoint(metro),
    }
    (HERE / "metro-tone.json").write_text(json.dumps(measured, indent=2) + "\n")
