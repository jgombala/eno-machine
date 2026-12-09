"""Compare local audio exports. Use FFmpeg, NumPy and SciPy, with optional cached MusicCoCa."""
import argparse
from pathlib import Path
import json
import subprocess
import tempfile

import numpy as np
from scipy import signal


RATE = 48_000
BANDS = [(30, 90), (90, 180), (180, 500), (500, 2000), (2000, 8000)]
PHRASES = (
    "A fast acid techno groove, a squelchy sliding resonant bassline, and a steady four on the floor kick",
    "A wide layered electronic arrangement with a spacious stereo echo and reverb",
    "An exposed monophonic electronic bass line with sharp rhythmic accents",
    "A distant ambient pad with no beat and a long soft tail",
)


def ffmpeg(*args, **kwargs):
    return subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", *args], check=True,
                          capture_output=True, **kwargs)


def decode(path):
    result = ffmpeg("-loglevel", "error", "-i", str(path), "-map", "0:a:0",
                    "-ac", "2", "-ar", str(RATE), "-f", "f32le", "pipe:1")
    audio = np.frombuffer(result.stdout, dtype="<f4").reshape(-1, 2)
    if not len(audio) or not np.isfinite(audio).all():
        raise ValueError(f"Missing or non-finite audio in {path}")
    return audio


def master(path):
    result = ffmpeg("-i", str(path), "-map", "0:a:0",
                    "-af", "loudnorm=print_format=json", "-f", "null", "-")
    reading = json.JSONDecoder().raw_decode("{" + result.stderr.decode().rsplit("{", 1)[1])[0]
    return {name: float(reading[key]) for name, key in
            (("lufs", "input_i"), ("true_peak_dbtp", "input_tp"), ("loudness_range_lu", "input_lra"))}


def bandpass(audio, low, high):
    return signal.sosfilt(signal.butter(3, (low, high), btype="bandpass", fs=RATE, output="sos"), audio)


def db_power(power):
    return 10 * np.log10(np.maximum(1e-16, power))


def low_pulse(mono):
    """Estimate the recurring low pulse on a 10 ms envelope grid."""
    samples_per_step = RATE // 100
    low = bandpass(mono, 42, 145)
    power = np.mean(low[:len(low) // samples_per_step * samples_per_step].reshape(-1, samples_per_step) ** 2, axis=1)
    centered = np.sqrt(power) - np.mean(np.sqrt(power))
    if len(power) < 200 or not np.any(centered):
        return None
    correlation = signal.correlate(centered, centered, method="fft")[len(centered) - 1:]
    correlation /= correlation[0]
    minimum, maximum = 35, 76
    lag = minimum + int(np.argmax(correlation[minimum:maximum + 1]))
    if correlation[lag] < .2:
        return None
    # Interpolate the local peak to avoid snapping the estimate to a 10 ms bin.
    before, peak, after = correlation[lag - 1:lag + 2]
    denominator = before - 2 * peak + after
    offset = .5 * (before - after) / denominator if abs(denominator) > 1e-12 else 0
    return {"bpm": round(6000 / (lag + np.clip(offset, -.5, .5)), 1),
            "strength": round(float(peak), 3)}


def cut(audio, start, seconds):
    begin, frames = round(start * RATE), round(seconds * RATE)
    if start < 0 or begin >= len(audio):
        raise ValueError(f"Start {start}s outside {len(audio) / RATE:.2f}s of audio")
    excerpt = audio[begin:begin + frames]
    if len(excerpt) < frames:
        excerpt = np.pad(excerpt, ((0, frames - len(excerpt)), (0, 0)))
    return excerpt


def feature_stats(audio):
    mid = np.mean(audio, axis=1)
    side = (audio[:, 0] - audio[:, 1]) / 2
    block, hop = int(.4 * RATE), int(.1 * RATE)
    room = np.lib.stride_tricks.sliding_window_view(mid, block)[::hop] if len(mid) >= block else mid[None, :]
    levels = db_power(np.mean(room ** 2, axis=-1))
    p10, p90 = np.percentile(levels, [10, 90])
    return {
        "duration_seconds": round(len(audio) / RATE, 3),
        "peak_dbfs": round(float(db_power(np.max(audio ** 2))), 2),
        "rms_dbfs": round(float(db_power(np.mean(audio ** 2))), 2),
        "side_over_mid_db": round(float(db_power(np.mean(side ** 2)) - db_power(np.mean(mid ** 2))), 2),
        "stereo_correlation": round(float(np.corrcoef(audio.T)[0, 1]), 3) if np.all(np.std(audio, axis=0)) else None,
        "400ms_rms_p90_minus_p10_db": round(float(p90 - p10), 2),
        "bands_dbfs_mid": {f"{low}-{high} Hz": round(float(db_power(np.mean(bandpass(mid, low, high) ** 2))), 2)
                           for low, high in BANDS},
        "low_band_pulse": low_pulse(mid),
    }


def embed_comparison(excerpts, names, resources):
    from magenta_rt.audio import Waveform
    from magenta_rt.musiccoca import MusicCoCa

    model = MusicCoCa(resources)
    audio = model.embed_batch_audio([Waveform(excerpt, RATE) for excerpt in excerpts])
    text = model.embed_batch_text(list(PHRASES))
    audio /= np.maximum(np.linalg.norm(audio, axis=1, keepdims=True), 1e-10)
    text /= np.maximum(np.linalg.norm(text, axis=1, keepdims=True), 1e-10)
    cosine, tags = audio @ audio.T, audio @ text.T
    return {
        "model": "MusicCoCa audio/text encoder from the locally cached Magenta RT 2 release",
        "window_seconds": len(excerpts[0]) / RATE,
        "audio_cosine": {name: {other: round(float(value), 4) for other, value in zip(names, row)}
                         for name, row in zip(names, cosine)},
        "text_probes_cosine": {name: {phrase: round(float(value), 4) for phrase, value in zip(PHRASES, row)}
                               for name, row in zip(names, tags)},
    }


def spectrogram(audio, w, h):
    frequencies, times, stft = signal.stft(audio.mean(axis=1), fs=RATE,
                                        nperseg=4096, noverlap=3760, boundary="zeros")
    wanted = np.geomspace(9000, 35, h)
    frequency_index = np.searchsorted(frequencies, wanted).clip(1, len(frequencies) - 1)
    mix = (wanted - frequencies[frequency_index - 1]) / (frequencies[frequency_index] - frequencies[frequency_index - 1])
    time_index = np.searchsorted(times, np.arange(w) / w * (len(audio) / RATE)).clip(0, len(times) - 1)
    power = np.abs(stft[:, time_index]) ** 2
    power = power[frequency_index - 1, :] * (1 - mix[:, None]) + power[frequency_index, :] * mix[:, None]
    strength = np.clip((db_power(power) + 78) / 57, 0, 1)
    colors = np.array([(11, 16, 29), (36, 35, 83), (112, 48, 115), (210, 71, 97),
                       (248, 139, 92), (253, 221, 145), (255, 251, 205)])
    cmap = np.array([np.interp(strength, np.linspace(0, 1, len(colors)), colors[:, k]) for k in range(3)])
    return cmap.transpose(1, 2, 0).astype(np.uint8)


def draw(output, labels, starts, excerpts, excerpt_features, seconds, loudness_target):
    panel_w, panel_h = 1080, 227
    left, top, stride = 104, 133, 326
    width, height = 1232, top + len(labels) * stride + 13
    canvas = np.full((height, width, 3), [12, 16, 26], dtype=np.uint8)
    captions = []

    def label(x, y, size, text, color="dce5f2"):
        captions.append((x, y, size, text, color))

    label(42, 27, 32, "Red Desert Relay   |   audio comparison")
    label(44, 75, 18, f"Fixed color scale   /   35 Hz to 9 kHz   /   display gain matched to {loudness_target:g} LUFS", "a8b9d0")
    for i, (name, start, excerpt, metrics) in enumerate(zip(labels, starts, excerpts, excerpt_features)):
        y = top + i * stride
        label(left, y - 24, 19, name)
        end = start + seconds
        label(623, y - 23, 15, f"{start:.1f}–{end:.1f}s excerpt  |  side/mid {metrics['side_over_mid_db']:.1f} dB",
              "a8b9d0")
        picture = spectrogram(excerpt, panel_w, panel_h)
        for hz in (50, 100, 250, 500, 1000, 2500, 5000):
            row = round(np.log(9000 / hz) / np.log(9000 / 35) * (panel_h - 1))
            picture[row] = np.round(.83 * picture[row] + .17 * np.array([169, 180, 195])).astype(np.uint8)
            label(44, y + row - 7, 13, str(hz), "a8b9d0")
        for tick in range(int(np.ceil(seconds)) + 1):
            if tick > seconds:
                break
            col = min(panel_w - 1, round(tick / seconds * panel_w))
            picture[:, col] = np.round(.73 * picture[:, col] + .27 * np.array([176, 185, 201])).astype(np.uint8)
            label(left + col - 3, y + panel_h + 10, 13, f"{tick}s", "a8b9d0")
        canvas[y:y + panel_h, left:left + panel_w] = picture
        y0 = y + panel_h + 47
        label(left, y0, 15, f"Dynamics (400 ms P90–P10): {metrics['400ms_rms_p90_minus_p10_db']:.1f} dB", "a8b9d0")
        pulse = metrics["low_band_pulse"]
        if pulse:
            label(left + 450, y0, 15, f"Recurring low pulse: {pulse['bpm']:.1f} BPM", "a8b9d0")

    # FFmpeg supplies text rendering while NumPy controls all scales. The temporary inputs are
    # under the requested output directory so the workflow works in workspace-only environments.
    with tempfile.TemporaryDirectory(dir=output.parent) as temporary:
        folder = Path(temporary).resolve()
        draws = []
        for i, (x, y, size, content, color) in enumerate(captions):
            path = folder / f"label_{i}"
            path.write_text(content)
            escaped = str(path).replace("\\", "\\\\").replace("'", "'\\''").replace(":", "\\:")
            draws.append(
                f"drawtext=font=Arial:textfile='{escaped}':expansion=none:fontcolor=0x{color}:fontsize={size}:x={x}:y={y}"
            )
        ffmpeg("-loglevel", "error", "-f", "rawvideo", "-pixel_format", "rgb24",
               "-video_size", f"{width}x{height}", "-i", "pipe:0",
               "-vf", ",".join(draws), "-frames:v", "1", "-y", str(output), input=canvas.tobytes())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--clip", nargs=3, action="append", metavar=("LABEL", "FILE", "START"), required=True,
                        help="Repeat this option for each local file. Start is in seconds.")
    parser.add_argument("--window", type=float, default=8.0)
    parser.add_argument("--output", type=Path, required=True, help="Output basename, without extension.")
    parser.add_argument("--musiccoca", type=Path, help="Optional existing local MusicCoCa resource directory.")
    args = parser.parse_args()
    if not .4 <= args.window <= 50:
        parser.error("--window must be between .4 and 50 seconds")
    names, paths, starts = zip(*[(name, Path(path), float(start)) for name, path, start in args.clip])
    if len(set(names)) != len(names):
        parser.error("Each clip label must be unique")
    loudness_target = -16.0
    excerpts, excerpt_features, reports = [], [], []
    for name, path, start in zip(names, paths, starts):
        audio = decode(path)
        mix = master(path)
        if not np.isfinite(mix["lufs"]):
            raise ValueError(f"No integrated loudness for {path}")
        excerpt = cut(audio, start, args.window)
        gain_db = loudness_target - mix["lufs"]
        normalized = excerpt * 10 ** (gain_db / 20)
        analysis = feature_stats(normalized)
        excerpts.append(normalized)
        excerpt_features.append(analysis)
        reports.append({"label": name, "source": str(path), "source_master": mix,
                        "source_analysis": feature_stats(audio), "excerpt_start_seconds": start,
                        "excerpt_gain_db": round(gain_db, 2), "excerpt_analysis": analysis})

    prefix = args.output
    prefix.parent.mkdir(parents=True, exist_ok=True)
    draw(prefix.with_suffix(".png"), names, starts, excerpts, excerpt_features, args.window, loudness_target)
    result = {"display_target_lufs": loudness_target, "clips": reports}
    if args.musiccoca:
        result["semantic_similarity"] = embed_comparison(excerpts, names, args.musiccoca)
    prefix.with_suffix(".json").write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
