"""Inspect beat-folded spectra in the cached Relay comparisons without a model."""

import json
from pathlib import Path

import numpy as np
from scipy import signal

from compare import RATE, bandpass, cut, decode, feature_stats


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
STEP_MS = 5
HOP = RATE * STEP_MS // 1000
BEAT_BINS = 500 // STEP_MS
BEATS = 16
REFERENCE = ROOT / ".cache/relay-references"
ARRANGEMENT = HERE.parent / "arrangement-ab"


def beat_fold(audio, score_kick_phase_ms):
    mid = audio.mean(axis=1)
    high = bandpass(mid, 4_500, 10_000)
    envelope = np.sqrt(np.mean(high.reshape(-1, HOP) ** 2, axis=1))
    rms = envelope.reshape(BEATS, BEAT_BINS)
    attacks = np.diff(envelope, prepend=envelope[0]).reshape(BEATS, BEAT_BINS)
    common_attack = int(np.argmax(np.median(attacks, axis=0)))
    candidates = (common_attack + np.arange(-5, 6)) % BEAT_BINS
    attack_bins = candidates[np.argmax(attacks[:, candidates], axis=1)]
    anchor = common_attack if score_kick_phase_ms is None else score_kick_phase_ms // STEP_MS

    median_rms = np.median(rms, axis=0)
    offsets = np.arange(200 // STEP_MS, 305 // STEP_MS)
    offbeat = int(offsets[np.argmax(median_rms[(anchor + offsets) % BEAT_BINS])])

    frequencies, _, spectrum = signal.stft(
        mid, fs=RATE, nperseg=8 * HOP, noverlap=7 * HOP, nfft=16_384)
    low = (frequencies >= 33) & (frequencies <= 200)
    beat_spectra = np.abs(spectrum[low, :BEATS * BEAT_BINS]).reshape(-1, BEATS, BEAT_BINS)
    median_beat = np.median(beat_spectra, axis=1)
    delays_ms = (20, 60, 100, 140, 180, 200)
    low_ridge = {
        str(delay): round(float(frequencies[low][np.argmax(
            median_beat[:, (anchor + delay // STEP_MS) % BEAT_BINS])]))
        for delay in delays_ms
    }
    return {
        "estimated_low_pulse": feature_stats(audio)["low_band_pulse"],
        "high_attack_phase_ms": common_attack * STEP_MS,
        "beats_in_attack_bin": int(np.count_nonzero(attack_bins == common_attack)),
        "attack_phases_ms": (attack_bins * STEP_MS).tolist(),
        "kick_anchor": "bright attack" if score_kick_phase_ms is None else "known from score",
        "kick_anchor_phase_ms": anchor * STEP_MS,
        "bright_offbeat_candidate_ms_after_anchor": offbeat * STEP_MS,
        "dominant_33_to_200_hz_by_ms_after_anchor": low_ridge,
    }


def section(audio, start, end):
    clip = cut(audio, start, end - start)
    measured = feature_stats(clip)
    frequencies, power = signal.welch(clip.mean(axis=1), RATE, nperseg=4_800, nfft=32_768)
    peaks, _ = signal.find_peaks(power)
    peaks = peaks[(frequencies[peaks] >= 100) & (frequencies[peaks] <= 1_200)]
    strongest = peaks[np.argsort(power[peaks])[-3:][::-1]]
    return {
        "source_range_s": [start, end],
        "low_30_to_90_hz_dbfs": measured["bands_dbfs_mid"]["30-90 Hz"],
        "side_to_mid_db": measured["side_over_mid_db"],
        "strongest_100_to_1200_hz_peaks": frequencies[strongest].round().astype(int).tolist(),
    }


def main():
    comparison = {
        "Greedin - 2 AM metro acid": (REFERENCE / "DdMYmpMOP0U.mp4", 0, None),
        "Greedin - 12 AM intercom acid": (REFERENCE / "DdrDo4_ulkx.mp4", 0, None),
        "A - Open303 baseline": (ARRANGEMENT / "A_open303_reference.wav", 12, 0),
        "B - Phrase and answer": (ARRANGEMENT / "B_phrase_and_answer.wav", 12, 0),
    }
    output = {
        "beat_fold": {
            "resolution_ms": STEP_MS,
            "beat_length_ms": BEAT_BINS * STEP_MS,
            "beat_count": BEATS,
            "sources": {name: {"start_s": start, **beat_fold(cut(decode(path), start, 8), kick)}
                        for name, (path, start, kick) in comparison.items()},
        },
    }
    wobbles = decode(REFERENCE / "Deo3kxCzNfi.mp4")
    output["Dusso - Wobbles"] = [section(wobbles, start, end) for start, end in
                                 [(0, 1.75), (2, 3.25), (3.6, 5), (7, 8)]]
    (HERE / "beat-detail.json").write_text(json.dumps(output, indent=2) + "\n")


if __name__ == "__main__":
    main()
