"""Render a controlled drive and filter-envelope audition with the existing Relay performance."""

import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import signal

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import render_relay_production as production


RATE = production.RATE
MARKS = slice(12 * RATE, 20 * RATE)
DRIVE_FILTER = (740, 7400)


def envelope_source(source):
    patches = (
        ("#include <cstdio>", "#include <cstdio>\n#include <cmath>"),
        (
            "size_t cursor = 0;",
            "size_t cursor = 0;\n    double amount = 0.0;\n    int started = -rate;",
        ),
        (
            "acid.setCutoff(between(cutoff) + 330.0 * scan);",
            """const double position = double(i - started) / rate;
            // A 3 ms attack and fast, velocity-scaled fall on the same notes.
            const double envelope = amount * (1.0 - exp(-position / .003))
                * exp(-position / .043);
            acid.setCutoff(between(cutoff) + 330.0 * scan + 1500.0 * envelope);""",
        ),
        (
            "acid.setEnvMod(38.0 + 13.0 * blend + 8.0 * scan);",
            "acid.setEnvMod(38.0 + 13.0 * blend + 8.0 * scan + 26.0 * envelope);",
        ),
        (
            "acid.noteOn(events[cursor][1], events[cursor][2], 0.0);",
            """const int velocity = events[cursor][2];
            if (velocity > 0) {
                started = i;
                amount = velocity >= 100 ? 1.0 : .23;
            }
            acid.noteOn(events[cursor][1], velocity, 0.0);""",
        ),
    )
    for old, new in patches:
        if source.count(old) != 1:
            raise ValueError("Open303 renderer changed at " + old)
        source = source.replace(old, new)
    return source


def acid_dry(stem, normalize, drive=False):
    # Reproduce the production dry voice. The room mix's original sends stay fixed.
    acid = production.filter_band(stem, 55, "highpass") / normalize
    filter_band = production.filter_band
    tone = filter_band(np.tanh(acid * 1.75) * .66 + .34 * acid, 6600, "lowpass")
    edge = filter_band(np.tanh(acid * 3.2), (620, 5500))
    dry = tone * .37 + edge * .40
    if drive:
        input_band = filter_band(acid, (190, 5200))
        driven = (np.tanh(input_band * 9 + .26) - np.tanh(.26)) * .46
        dry = dry * .90 + filter_band(driven, DRIVE_FILTER)
    beat_phase = np.arange(len(acid)) / RATE % .5
    return dry * (1 - .55 * np.exp(-beat_phase / .065))


def rms(audio):
    return float(np.sqrt(np.mean(np.square(audio))))


def hard_edge(stem, normalize):
    """Clip an acid-only return at 192 kHz and band-limit it after resampling."""
    fed = production.filter_band(stem / normalize, (290, 6400))
    high_rate = signal.resample_poly(fed, 4, 1)
    clipped = np.clip(high_rate * 16, -.66, .48)
    # resample_poly includes the low-pass that prevents downsample aliasing.
    drive = signal.resample_poly(clipped, 1, 4)
    drive = production.filter_band(drive, (1600, 10800))
    beat_phase = np.arange(len(drive)) / RATE % .5
    return drive * (1 - .55 * np.exp(-beat_phase / .065))


def ducked_space(stem):
    """Send only the acid to a filtered stereo return that ducks on each kick."""
    body = production.filter_band(stem, (195, 585))
    brightness = production.filter_band(stem, (1900, 8000))
    send = body * .90 + brightness * .85
    delay = np.zeros((len(send), 2))
    for seconds, left, right in ((.125, .42, .12), (.1875, .66, .22),
                                  (.3125, .15, .63), (.4375, .28, .20)):
        production.overlay(delay, round(seconds * RATE), production.pan(send, left, right))

    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(production.IR), "-t", "0.90", "-ar", str(RATE),
        "-ac", "2", "-f", "f32le", "-",
    ])
    plate = np.frombuffer(raw, dtype="<f4").reshape(-1, 2).astype(np.float64)
    plate *= np.exp(-np.arange(len(plate))[:, None] / (RATE * .48))
    plate /= np.linalg.norm(plate)
    for channel in range(2):
        predelay = round(.026 * RATE)
        reflections = signal.oaconvolve(send, plate[:, channel])
        delay[predelay:, channel] += .70 * reflections[:len(send) - predelay]

    shaped = production.filter_band(delay, (165, 8200), order=4)
    phase = np.arange(len(send)) / RATE % .5
    release = 1 - np.exp(-phase / .075)
    attack = np.minimum((.5 - phase) / .009, 1)
    envelope = .06 + .94 * release * attack
    return shaped * envelope[:, None], envelope


def write_wav(path, audio):
    subprocess.run([
        "ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2",
        "-i", "pipe:0", "-c:a", "pcm_s24le", "-y", str(path),
    ], input=audio.astype("<f4").tobytes(), check=True)


def hat_stems():
    """Replace only the sampled hats in 0:12–0:20."""
    closed = production.filter_band(production.load_hit("closed-hat", .082), (2400, 9400))
    opened = production.filter_band(production.load_hit("open-hat", .20), (2150, 9100))
    base = np.zeros((8 * RATE, 2))
    new = np.zeros_like(base)
    hit = production.overlay
    pan = production.pan
    for bar in range(4):
        for beat in range(4):
            frame = bar * production.BAR + beat * production.BEAT
            if bar < 2:
                hit(base, frame + production.BEAT // 2 + 100, pan(opened, .55, 1), .18)
                hit(base, frame + production.STEP + 287, pan(closed, 1, .50), .088)
            if bar == 1:
                hit(base, frame + 3 * production.STEP + 244, pan(closed, .50, 1), .094)

    # The first phrase uses one closed hit every two beats. The second opens
    # the hats and alternates short accents with two pickups into the next bar.
    steps = (
        ((4, .10), (12, .073)),
        ((4, .10), (12, .078)),
        ((0, .11), (3, .07), (7, .10), (9, .077), (14, .13), (15, .10)),
        ((1, .093), (3, .06), (7, .12), (9, .076), (13, .09), (15, .13)),
    )
    for bar, accents in enumerate(steps):
        for step, volume in accents:
            frame = bar * production.BAR + step * production.STEP
            hit(new, frame + (244 if step % 2 else 0), pan(closed, .83, .69), volume)
        if bar >= 2:
            for step, volume in ((2, .26), (6, .19), (10, .26), (14, .21)):
                frame = bar * production.BAR + step * production.STEP
                hit(new, frame + 100, pan(opened, .62, 1), volume)
    return base, new


def main():
    space_study = "--space-study" in sys.argv[1:]
    hard_study = "--hard-study" in sys.argv[1:] or space_study
    hat_study = "--hat-study" in sys.argv[1:] or hard_study
    notes = production.score()
    plain_stem = production.render_acid(notes)
    initial_driver = production.DRIVER
    production.DRIVER = envelope_source(initial_driver)
    try:
        animated_stem = production.render_acid(notes)
    finally:
        production.DRIVER = initial_driver

    scale = float(np.quantile(np.abs(production.filter_band(plain_stem, 55, "highpass")), .995))
    plain = acid_dry(plain_stem, scale)
    clips = {
        "tone-a": plain,
        "tone-b": acid_dry(plain_stem, scale, drive=True),
        "tone-c": acid_dry(animated_stem, scale, drive=True),
    }

    # Undo the existing master saturator on the excerpt. Substitute just the dry
    # acid voice, then run the exact same master stage on all three versions.
    premaster = np.arctanh(production.mix(notes, acid_audio=plain_stem)[MARKS] * 1.08) / 1.08
    base_rms = rms(plain[MARKS])
    click_fade = np.ones(len(premaster))
    click_fade[:240] = np.linspace(0, 1, 240)
    click_fade[-960:] = np.linspace(1, 0, 960)
    mixes = {}
    dry = {}
    for name, clip in clips.items():
        dry[name] = clip[MARKS] * (base_rms / rms(clip[MARKS]))
        remix = premaster + (dry[name] - plain[MARKS])[:, None]
        mixes[name] = np.tanh(remix * 1.08) / 1.08 * click_fade[:, None]

    if hat_study:
        old_hats, new_hats = hat_stems()
        backing = premaster - plain[MARKS, None] - old_hats + new_hats

        def level_match(synth, wet=0):
            mix = np.tanh((backing + synth[:, None] + wet) * 1.08) / 1.08 * click_fade[:, None]
            gain = -17.0 - float(production.loudness(mix)["input_i"])
            return mix * 10 ** (gain / 20)

        synth = dry["tone-c"]
        mastered = level_match(synth)
        more = {}
        name = "tone-d"
        metrics = "hat-metrics.json"
        if hard_study:
            animated = clips["tone-c"] * (base_rms / rms(clips["tone-c"][MARKS]))
            clipped = animated + .84 * hard_edge(animated_stem, scale)
            clipped *= rms(synth) / rms(clipped[MARKS])
            edge = clipped[MARKS]
            harder = level_match(edge)

            def relative_band(before, after, limits, mask=slice(None)):
                clean = production.filter_band(before, limits)
                changed = production.filter_band(after, limits)
                return 20 * np.log10(rms(changed[mask]) / rms(clean[mask]))

            more = {
                "acid_2500_to_8000_hz_gain_db": relative_band(synth, edge, (2500, 8000)),
                "acid_4000_to_10000_hz_gain_db": relative_band(synth, edge, (4000, 10000)),
                "mix_2500_to_8000_hz_gain_db": relative_band(mastered, harder, (2500, 8000)),
                "mix_4000_to_10000_hz_gain_db": relative_band(mastered, harder, (4000, 10000)),
                "mix_35_to_110_hz_gain_db": relative_band(mastered, harder, (35, 110)),
                "mix_difference_vs_d_relative_rms_db": 20 * np.log10(rms(harder - mastered) / rms(mastered)),
            }
            assert more["acid_4000_to_10000_hz_gain_db"] > 3.0
            name = "tone-e"
            metrics = "hard-metrics.json"
            mastered = harder
            if space_study:
                wet, envelope = ducked_space(clipped)
                wet = wet[MARKS] * .68
                spaced = level_match(edge, wet)
                position = np.arange(len(wet)) / RATE % .5
                gaps = (position >= .11) & (position < .42)
                more = {
                    "gap_window_ms_after_each_kick": [110, 420],
                    "gap_mix_180_to_500_hz_gain_db": relative_band(harder, spaced, (180, 500), gaps),
                    "gap_mix_2500_to_8000_hz_gain_db": relative_band(harder, spaced, (2500, 8000), gaps),
                    "whole_mix_35_to_110_hz_gain_db": relative_band(harder, spaced, (35, 110)),
                    "wet_return_relative_to_acid_rms_db": 20 * np.log10(rms(wet) / rms(edge)),
                    "wet_return_35_to_110_hz_relative_rms_db": 20 * np.log10(
                        rms(production.filter_band(wet, (35, 110))) / rms(wet)
                    ),
                    "wet_control_at_kick": float(envelope[0]),
                    "wet_control_150_ms_after_kick": float(envelope[round(.15 * RATE)]),
                    "mix_difference_vs_e_relative_rms_db": 20 * np.log10(rms(spaced - harder) / rms(harder)),
                }
                assert abs(float(production.loudness(harder)["input_i"]) - float(production.loudness(spaced)["input_i"])) <= .2
                name = "tone-f"
                metrics = "space-metrics.json"
                mastered = spaced

        final = production.loudness(mastered)
        assert abs(float(final["input_i"]) + 17.0) <= .2
        assert float(final["input_tp"]) < -1.0
        results = {
            "tempo_bpm": 120,
            "excerpt_seconds": [12, 20],
            "hat_pattern_change_at_seconds": 4,
            "sample_rate": RATE,
            "integrated_lufs": float(final["input_i"]),
            "true_peak_dbtp": float(final["input_tp"]),
            "hat_second_half_vs_first_rms_db": 20 * np.log10(rms(new_hats[4 * RATE:]) / rms(new_hats[:4 * RATE])),
            "frames": len(mastered),
            **more,
        }
        write_wav(HERE / (name + ".wav"), mastered)
        (HERE / metrics).write_text(json.dumps(results, indent=2) + "\n")
        print(json.dumps(results, indent=2))
        return

    raw_metrics = {name: production.loudness(mix) for name, mix in mixes.items()}
    target = min(-17.0, *(
        float(m["input_i"]) - float(m["input_tp"]) - 1.25 for m in raw_metrics.values()
    ))
    results = {
        "tempo_bpm": 120,
        "match_target_lufs": target,
        "excerpt_seconds": [12, 20],
        "sample_rate": RATE,
        "clips": {},
    }
    for name, mix in mixes.items():
        gain = target - float(raw_metrics[name]["input_i"])
        mastered = mix * 10 ** (gain / 20)
        measured = production.loudness(mastered)
        band = production.filter_band(dry[name], (1800, 6500))
        results["clips"][name] = {
            "integrated_lufs": float(measured["input_i"]),
            "true_peak_dbtp": float(measured["input_tp"]),
            "acid_1800_to_6500_hz_relative_rms_db": 20 * np.log10(rms(band) / base_rms),
            "acid_difference_from_a_rms_db": 20 * np.log10(max(rms(dry[name] - dry["tone-a"]), 1e-12) / base_rms),
            "frames": len(mastered),
        }
        write_wav(HERE / (name + ".wav"), mastered)

    levels = [clip["integrated_lufs"] for clip in results["clips"].values()]
    assert max(levels) - min(levels) <= .2
    assert rms(dry["tone-b"] - dry["tone-a"]) / base_rms > .25
    assert rms(dry["tone-c"] - dry["tone-b"]) / base_rms > .20
    (HERE / "metrics.json").write_text(json.dumps(results, indent=2) + "\n")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
