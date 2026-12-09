"""Offline 120 BPM acid production audition using the MIT Open303 DSP core."""

from pathlib import Path
import json
import subprocess
import tempfile

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache/relay-production"
OPEN303 = CACHE / "Open303/Source/DSPCode"
KIT = ROOT / "packages/oblique-engine/assets/relay"
IR = ROOT / ".cache/relay-ab/emt_140_medium_2.wav"
OUTPUT = Path(__file__).resolve().parent / "relay_open303_audition.wav"
RATE = 48_000
BEAT = RATE // 2
STEP = BEAT // 4
BAR = BEAT * 4
BARS = 16
LENGTH = BAR * BARS
TAU = 2 * np.pi

DRIVER = r"""
#include <array>
#include <cstdio>
#include <vector>
#include "rosic_Open303.h"

int main() {
    constexpr int rate = 48000;
    constexpr int length = 32 * rate;
    std::vector<std::array<int, 3>> events;
    std::array<int, 3> event{};
    while (std::scanf("%d %d %d", &event[0], &event[1], &event[2]) == 3) {
        events.push_back(event);
    }
    rosic::Open303 acid;
    acid.setSampleRate(rate);
    acid.setWaveform(0.12);
    acid.setSlideTime(82.0);
    acid.setVolume(-9.0);
    acid.setAccent(68.0);
    acid.setAccentDecay(190.0);
    acid.setAmpDecay(1250.0);
    acid.setAmpRelease(12.0);
    const std::array<double, 9> cutoff { 245, 290, 390, 630, 340, 290, 640, 450, 260 };
    const std::array<double, 9> resonance { 55, 62, 68, 83, 71, 68, 86, 74, 61 };
    const std::array<double, 9> shape { .17, .14, .10, .08, .24, .58, .24, .10, .26 };
    std::vector<float> audio(length);
    size_t cursor = 0;
    for (int i = 0; i < length; ++i) {
        if (i % 96 == 0) {
            const double seconds = double(i) / rate;
            const double phase = seconds / 4.0;
            const int slot = int(phase);
            const double linear = phase - slot;
            const double blend = linear * linear * (3.0 - 2.0 * linear);
            const double scan = seconds < 8.0 ? 0.0 : .175 + .1 * std::sin(6.283185307179586 * (seconds - 8.0) / 1.6);
            const auto between = [&](auto curve) { return curve[slot] + blend * (curve[slot + 1] - curve[slot]); };
            acid.setCutoff(between(cutoff) + 330.0 * scan);
            acid.setResonance(between(resonance) + 9.0 * scan);
            acid.setWaveform(between(shape));
            acid.setEnvMod(38.0 + 13.0 * blend + 8.0 * scan);
            acid.setDecay(365.0);
        }
        while (cursor < events.size() && events[cursor][0] == i) {
            acid.noteOn(events[cursor][1], events[cursor][2], 0.0);
            ++cursor;
        }
        audio[i] = static_cast<float>(acid.getSample());
    }
    return std::fwrite(audio.data(), sizeof(float), audio.size(), stdout) != audio.size();
}
"""

# Step, MIDI note, velocity, gate as a fraction of a sixteenth, slide to next step.
# The same low riff returns across sections, with rests and tied pickups.
MOTIF = (
    (1, 41, 83, .76, False),
    (3, 41, 114, .84, True),
    (4, 48, 83, .82, False),
    (6, 41, 79, .76, False),
    (8, 41, 111, 1.50, False),
    (11, 39, 84, .84, True),
    (12, 41, 113, 1.42, False),
    (15, 41, 79, .65, False),
)
TURN = (
    (1, 41, 80, .72, False),
    (3, 41, 111, .74, False),
    (5, 44, 107, .82, True),
    (6, 41, 83, .94, False),
    (8, 41, 115, 1.27, False),
    (10, 48, 91, .85, True),
    (11, 39, 82, .84, False),
    (14, 41, 112, 1.49, False),
)


def score():
    notes = []
    for bar in range(BARS):
        pattern = TURN if bar % 4 == 3 else MOTIF
        if bar in (0, 8):
            pattern = tuple(note for note in pattern if note[0] >= 5)
        if bar == 9:
            pattern = tuple(note for note in pattern if note[0] < 8)
        for index, (step, pitch, velocity, gate, slide) in enumerate(pattern):
            at = bar * BAR + step * STEP + (336 if step % 2 else 0)
            if slide:
                next_step = pattern[index + 1][0]
                off = bar * BAR + next_step * STEP + (336 if next_step % 2 else 0) + 96
            else:
                off = at + round(gate * STEP)
            notes.extend(((at, pitch, velocity), (off, pitch, 0)))
    return sorted(notes)


def render_acid(notes):
    with tempfile.TemporaryDirectory(dir=CACHE) as folder:
        stage = Path(folder)
        source = stage / "driver.cpp"
        source.write_text(DRIVER)
        out = stage / "acid"
        subprocess.run([
            "clang++", "-std=c++14", "-O2", "-include", "climits", "-w",
            "-I", str(OPEN303), str(source), *(str(p) for p in sorted(OPEN303.glob("*.cpp"))),
            "-o", str(out),
        ], check=True)
        events = "".join(f"{frame} {pitch} {velocity}\n" for frame, pitch, velocity in notes).encode()
        raw = subprocess.check_output([str(out)], input=events)
    rendered = np.frombuffer(raw, dtype="<f4").astype(np.float64)
    assert rendered.size == LENGTH and np.isfinite(rendered).all()
    return rendered


def filter_band(samples, frequencies, kind="bandpass", order=2):
    sections = signal.butter(order, frequencies, btype=kind, fs=RATE, output="sos")
    return signal.sosfilt(sections, samples, axis=0)


def load_hit(name, max_seconds):
    data = np.fromfile(KIT / (name + ".pcm"), dtype="<i2").astype(np.float64)
    data = signal.resample_poly(data / 32768.0, 3, 2)[:round(max_seconds * RATE)]
    data[-480:] *= np.linspace(1, 0, 480)
    return data


def overlay(track, position, sound, gain=1.0):
    available = min(len(track) - position, len(sound))
    if available > 0:
        track[position:position + available] += gain * sound[:available]


def pan(mono, l, r):
    return mono[:, None] * np.array([l, r])


def mix(notes, *, acid_audio=None, drum_bus_only=False):
    kick_hit = load_hit("kick", .38)
    clap_hit = load_hit("clap", .26)
    closed = filter_band(load_hit("closed-hat", .082), (2400, 9400))
    opened = filter_band(load_hit("open-hat", .20), (2150, 9100))
    kick = np.zeros(LENGTH)
    percussion = np.zeros((LENGTH, 2))
    for bar in range(BARS):
        for beat in range(4):
            frame = bar * BAR + beat * BEAT
            overlay(kick, frame, kick_hit, .68)
            if beat % 2 == 1 and bar not in (0, 8):
                overlay(percussion, frame + 220, pan(clap_hit, .92, 1), .13)
            if bar not in (0, 8, 9) and (bar >= 4 or beat % 2 == 1):
                overlay(percussion, frame + BEAT // 2 + 100, pan(opened, .55, 1), .18)
            if bar >= 2 and bar not in (8, 9):
                overlay(percussion, frame + STEP + 287, pan(closed, 1, .50), .088)
            if bar in (3, 7, 11, 15) or (bar >= 12 and beat % 2):
                overlay(percussion, frame + 3 * STEP + 244, pan(closed, .50, 1), .094)

    impulse_bytes = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(IR), "-ar", str(RATE), "-ac", "2", "-f", "f32le", "-",
    ])
    impulse = np.frombuffer(impulse_bytes, dtype="<f4").reshape(-1, 2).astype(np.float64)
    impulse /= np.sqrt(np.sum(impulse ** 2))
    time = np.arange(LENGTH) / RATE
    beat_phase = time % .5
    # A filtered plate echo from the kick fills the offbeat while the dry kick stays distinct.
    kick_wet = signal.oaconvolve(kick, impulse[:, 0])[:LENGTH]
    rumble = filter_band(kick_wet, (39, 112))
    rumble /= max(1e-9, np.quantile(np.abs(rumble), .995))
    rumble_gain = np.interp(time, [0, 2, 5, 15, 16, 19, 21, 32], [.022, .035, .12, .12, .037, .05, .13, .13])
    rumble *= rumble_gain * (1 - np.exp(-beat_phase / .095))
    if drum_bus_only:
        return (kick + rumble)[:, None] + percussion

    acid = render_acid(notes) if acid_audio is None else acid_audio
    if acid.shape != (LENGTH,) or np.max(np.abs(acid)) < 1e-5 or not np.isfinite(acid).all():
        raise ValueError("Expected a finite, audible, 32-second mono acid stem at 48 kHz")
    acid = filter_band(acid, 55, "highpass")
    acid /= np.quantile(np.abs(acid), .995)
    tone = np.tanh(acid * 1.75) * .66 + .34 * acid
    tone = filter_band(tone, 6600, "lowpass")
    edge = filter_band(np.tanh(acid * 3.2), (620, 5500))
    duck = .45 + .55 * (1 - np.exp(-beat_phase / .065))
    acid_dry = (tone * .37 + edge * .40) * duck

    # Sparse 3/16 and 5/16 throws create width behind the centered acid voice.
    echo_source = filter_band(acid_dry, (460, 3800))
    throws = np.interp(time, [0, 4, 11, 14, 15.75, 17, 19, 21, 31, 32],
                      [.32, .27, .34, .38, 1.05, .73, .31, .42, .53, .64])
    stereo_echo = np.zeros((LENGTH, 2))
    for delay, left, right in ((.1875, .80, .19), (.3125, .14, .65), (.375, .25, .09), (.625, .04, .23)):
        overlay(stereo_echo, round(delay * RATE), pan(echo_source * throws, left, right))
    wet = np.column_stack([signal.oaconvolve(echo_source * throws, channel)[:LENGTH] for channel in impulse.T])
    wet = filter_band(wet, (415, 5100)) * .17
    center = kick + rumble + acid_dry
    master = center[:, None] + percussion + stereo_echo + wet
    # Soft saturation leaves the kick transient measurable and rounds combined peaks.
    master = np.tanh(master * 1.08) / 1.08
    master[-2_400:] *= np.linspace(1, 0, 2_400)[:, None]
    return master


def loudness(audio):
    analysis = subprocess.run([
        "ffmpeg", "-hide_banner", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0",
        "-af", "loudnorm=print_format=json", "-f", "null", "-",
    ], input=audio.astype("<f4").tobytes(), capture_output=True, check=True)
    return json.JSONDecoder().raw_decode("{" + analysis.stderr.decode().rsplit("{", 1)[1])[0]


def main():
    notes = score()
    audio = mix(notes)
    before = loudness(audio)
    gain = min(-16 - float(before["input_i"]), -1.5 - float(before["input_tp"]))
    audio *= 10 ** (gain / 20)
    subprocess.run([
        "ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0",
        "-c:a", "pcm_s24le", "-y", str(OUTPUT),
    ], input=audio.astype("<f4").tobytes(), check=True)
    after = loudness(audio)
    print(json.dumps({
        "clip": str(OUTPUT), "frames": len(audio), "bpm": 120,
        "note_events": len(notes), "lufs": after["input_i"], "true_peak_dbtp": after["input_tp"],
    }, indent=2))


if __name__ == "__main__":
    main()
