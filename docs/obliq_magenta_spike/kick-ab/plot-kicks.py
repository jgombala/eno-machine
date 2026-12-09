"""Draw aligned spectrograms from the two original Relay kick assets."""

from importlib import import_module
import os
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from scipy import signal
from scipy.interpolate import RegularGridInterpolator

build = import_module("build-long-drop")
ASSETS, HERE, SOURCE_RATE = build.ASSETS, build.HERE, build.SOURCE_RATE
COLORS = np.array([[12, 16, 28], [34, 35, 71], [102, 45, 108], [192, 64, 84],
                   [244, 125, 75], [252, 204, 124], [255, 246, 198]])
DB_FLOOR, DB_CEILING = -68, -12
MIN_HZ, MAX_HZ = 30, 500
LENGTH = 0.44
PANEL_W, PANEL_H = 465, 244
PANEL_TOP = 136
BG, GRID = np.array([14, 18, 28]), np.array([164, 177, 191])


def heatmap(db):
    strength = np.clip((db - DB_FLOOR) / (DB_CEILING - DB_FLOOR), 0, 1)
    stops = np.linspace(0, 1, len(COLORS))
    return np.stack([np.interp(strength, stops, band) for band in COLORS.T], axis=-1).astype(np.uint8)


def spectrogram(samples):
    frequencies, times, spectrum = signal.stft(samples, fs=SOURCE_RATE, nperseg=1280,
                                               noverlap=1248, nfft=8192)
    y, x = np.meshgrid(np.geomspace(MAX_HZ, MIN_HZ, PANEL_H),
                       np.linspace(0, LENGTH, PANEL_W), indexing="ij")
    interpolate = RegularGridInterpolator((frequencies, times), np.abs(spectrum),
                                          bounds_error=False, fill_value=0)
    amplitude = interpolate(np.stack((y, x), axis=-1))
    return heatmap(20 * np.log10(np.maximum(amplitude, 1e-8)))


def main():
    output = HERE / "kick-spectrogram.png"
    width, height = 1100, 506
    canvas = np.empty((height, width, 3), dtype=np.uint8)
    canvas[:] = BG
    labels = []

    def label(x, y, size, string, color="e8edf5"):
        labels.append((x, y, size, string, color))

    def plot_x(seconds):
        return round(seconds / LENGTH * (PANEL_W - 1))

    def plot_y(hz):
        return round(np.log(MAX_HZ / hz) / np.log(MAX_HZ / MIN_HZ) * (PANEL_H - 1))

    label(45, 23, 30, "Red Desert Relay   |   Kick A/B")
    label(48, 64, 17, "Isolated kick samples  ·  Shared time, frequency, and level scales", "afbdcf")
    label(25, 109, 13, "Hz", "9dade0")

    for left, path, title in (
        (75, "kick.pcm", "A   Recorded Fischer 808"),
        (595, "long-drop-kick.pcm", "B   Long pitch drop"),
    ):
        label(left, 106, 18, title)
        samples = np.fromfile(ASSETS / path, dtype="<i2").astype(float) / 32_768
        plane = spectrogram(samples)
        for hz in (30, 50, 80, 120, 180, 300, 500):
            row = plot_y(hz)
            plane[row] = (plane[row] * 0.78 + GRID * 0.22).astype(np.uint8)
            label(left - 37, PANEL_TOP + row - 8, 13, str(hz), "afbdcf")
        for ms in (0, 50, 100, 150, 220, 320, 440):
            col = plot_x(ms / 1000)
            plane[:, col] = (plane[:, col] * 0.78 + GRID * 0.22).astype(np.uint8)
            label(left + col - 8, PANEL_TOP + PANEL_H + 8, 13, str(ms), "afbdcf")
        if path == "long-drop-kick.pcm":
            for ms, hz in ((20, 164), (60, 82), (140, 47)):
                col, row = plot_x(ms / 1000), plot_y(hz)
                plane[row - 3:row + 4, col] = [204, 252, 243]
                plane[row, col - 3:col + 4] = [204, 252, 243]
        canvas[PANEL_TOP:PANEL_TOP + PANEL_H, left:left + PANEL_W] = plane

    label(448, 411, 13, "Time after onset (ms)", "afbdcf")
    label(75, 454, 13, "STFT magnitude", "afbdcf")
    bar = heatmap(np.linspace(DB_FLOOR, DB_CEILING, 140))
    canvas[452:466, 193:333] = bar[None, :, :]
    label(339, 454, 13, "−68 to −12 dBFS", "afbdcf")
    label(595, 454, 13, "Pitch targets: 164 Hz at 20 ms, 82 Hz at 60 ms, 47 Hz at 140 ms", "b5dfdf")

    with tempfile.TemporaryDirectory(dir=HERE) as temporary:
        filters = []
        for index, (x, y, size, content, color) in enumerate(labels):
            path = Path(temporary) / f"label_{index}"
            path.write_text(content)
            escaped = str(path).replace("\\", "\\\\").replace("'", "\\'").replace(":", "\\:")
            filters.append(f"drawtext=font=Arial:textfile='{escaped}':expansion=none:fontcolor=0x{color}:fontsize={size}:x={x}:y={y}")
        subprocess.run([
            "ffmpeg", "-nostdin", "-loglevel", "error", "-f", "rawvideo", "-pixel_format", "rgb24",
            "-video_size", f"{width}x{height}", "-i", "pipe:0", "-vf", ",".join(filters),
            "-frames:v", "1", "-y", str(output),
        ], input=canvas.tobytes(), check=True, env={**os.environ, "XDG_CACHE_HOME": temporary})


if __name__ == "__main__":
    main()
