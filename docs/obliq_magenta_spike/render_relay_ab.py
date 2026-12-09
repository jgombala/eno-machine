"""Render isolated oscillator and reverb comparisons from the real Relay rack.

Requires NumPy, SciPy, ffmpeg and rustc. Run at the repository root. Supply
the two licensed single-cycle WAVs, the stereo IR, and an output directory.
The instrument taps are compiled in a temporary copy of the Rust source.
"""

import argparse
import json
import os
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from scipy.signal import oaconvolve, resample


ROOT = Path(__file__).resolve().parents[2]
ENGINE = ROOT / "packages/oblique-engine/src"
RATE = 48_000
LENGTH = RATE * 16
TABLE_LENGTH = 1_024
HARMONICS = 28

RUST_DRIVER = r"""
use std::{cell::Cell, io::{self, Write}, sync::atomic::{AtomicBool, Ordering}};

thread_local! {
    static AB_STEMS: Cell<[f32; 7]> = const { Cell::new([0.0; 7]) };
}

static AB_WAVE: AtomicBool = AtomicBool::new(false);
const TABLES: &[u8; 8192] = include_bytes!("oscillators.f32");

fn ab_oscillator(phase: f32, blend: f32) -> f32 {
    let point = phase * 1024.0;
    let index = point as usize & 1023;
    let next = (index + 1) & 1023;
    let table_value = |index: usize| {
        let start = index * 4;
        f32::from_le_bytes(TABLES[start..start+4].try_into().unwrap())
    };
    let crossfade = |offset| {
        let a = table_value(index + offset);
        a + (table_value(next + offset) - a) * point.fract()
    };
    let saw = crossfade(0);
    saw + (crossfade(1024) - saw) * blend
}

fn main() -> io::Result<()> {
    AB_WAVE.store(std::env::args().nth(1).as_deref() == Some("wave"), Ordering::Relaxed);
    const RATE: u32 = 48_000;
    room_reset_relay(0x52445231, RATE);
    let mut output = io::BufWriter::new(io::stdout().lock());
    for frame in 0..16*RATE {
        if frame % (RATE / 30) == 0 {
            let elapsed = (frame as f32 - (8 * RATE) as f32) / RATE as f32;
            let motion = if elapsed < 0.0 { 0.0 } else {
                0.175 + 0.1 * (std::f32::consts::TAU * elapsed / 1.6).sin()
            };
            room_feedback(0.5, 0.5, 0.5, motion);
        }
        let stereo = unsafe { std::slice::from_raw_parts(room_render(1), 2) };
        for value in stereo.iter().copied().chain(AB_STEMS.with(|stems| stems.get())) {
            output.write_all(&value.to_le_bytes())?;
        }
    }
    output.flush()
}
"""


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Relay engine layout changed near {old!r}. Update the comparison taps.")
    return source.replace(old, new, 1)


def build_renderer(stage):
    library = (ENGINE / "lib.rs").read_text()
    for module in ("controls", "rack", "score"):
        path = json.dumps(str(ENGINE / f"{module}.rs"))
        library = replace_once(library, f"mod {module};", f"#[path = {path}] mod {module};")
    relay = (ENGINE / "relay.rs").read_text()
    relay = relay.replace('include_bytes!("../assets/', f'include_bytes!("{ENGINE.parent}/assets/')
    relay = replace_once(
        relay,
        "let oscillator = self.waves.sample(self.acid.phase, self.scan);",
        """let oscillator = if crate::AB_WAVE.load(std::sync::atomic::Ordering::Relaxed) {
            crate::ab_oscillator(self.acid.phase, self.scan)
        } else {
            self.waves.sample(self.acid.phase, self.scan)
        };""",
    )
    relay = replace_once(
        relay,
        "let center = kick + clap + acid;",
        """let center = kick + clap + acid;
        crate::AB_STEMS.with(|stems| stems.set([
            center + lead_l + 0.85 * closed + 0.55 * open,
            center + lead_r + 0.50 * closed + 0.92 * open,
            lead_l + acid * 0.33, lead_r + acid * 0.33,
            wet_l, wet_r, self.space,
        ]));""",
    )
    (stage / "relay.rs").write_text(relay)
    (stage / "driver.rs").write_text(library + RUST_DRIVER)
    output = stage / "render"
    command = ["rustc"]
    env = os.environ.copy()
    bundled = ROOT / ".cache/obliq-toolchain"
    if (bundled / "cargo/bin/rustc").is_file():
        command = [str(bundled / "cargo/bin/rustc")]
        env.update(CARGO_HOME=str(bundled / "cargo"), RUSTUP_HOME=str(bundled / "rustup"))
    subprocess.run(
        command + ["--edition", "2021", "-O", str(stage / "driver.rs"), "-o", str(output)],
        check=True, env=env,
    )
    return output


def decode(path, rate=None, mono=False):
    command = ["ffmpeg", "-v", "error", "-i", str(path)]
    if rate is not None:
        command.extend(["-ar", str(rate)])
    if mono:
        command.extend(["-ac", "1"])
    data = subprocess.check_output(command + ["-f", "f32le", "-"])
    return np.frombuffer(data, dtype="<f4")


def oscillator(path, reference):
    source = decode(path, mono=True)
    if not 100 <= len(source) <= 4_096:
        raise ValueError(f"{path} does not look like a single cycle: {len(source)} samples")
    cycle = resample(source.astype(np.float64), TABLE_LENGTH)
    spectrum = np.fft.rfft(cycle)
    spectrum[0] = 0
    spectrum[HARMONICS + 1:] = 0
    spectrum[1:HARMONICS + 1] *= np.sqrt(1 - np.arange(1, HARMONICS + 1) / (HARMONICS + 1))
    cycle = np.fft.irfft(spectrum)
    correlation = np.fft.irfft(np.conj(np.fft.rfft(cycle)) * np.fft.rfft(reference))
    cycle = np.roll(cycle, int(np.argmax(correlation)))
    cycle *= np.linalg.norm(reference) / np.linalg.norm(cycle)
    return cycle.astype("<f4")


def print_rack(renderer, mode):
    data = subprocess.check_output([str(renderer), mode])
    tapped = np.frombuffer(data, dtype="<f4").reshape(-1, 9)
    assert tapped.shape == (LENGTH, 9) and np.isfinite(tapped).all()
    return tapped


def rms(audio):
    return float(np.sqrt(np.mean(np.square(audio, dtype=np.float64))))


def plate_mix(tapped, path):
    impulse = decode(path, rate=RATE).reshape(-1, 2).astype(np.float64)
    # Remove the small leading silent section, without shortening the decay.
    first_arrival = int(np.flatnonzero(np.max(np.abs(impulse), axis=1) > 0.001 * np.max(np.abs(impulse)))[0])
    impulse = impulse[max(0, first_arrival - 20):]
    send, stock_wet, amount = tapped[:, 4:6], tapped[:, 6:8], tapped[:, 8:9]
    plate_wet = np.column_stack([
        oaconvolve(send[:, channel].astype(np.float64), impulse[:, channel])[:LENGTH]
        for channel in range(2)
    ]) * amount
    gain = rms(stock_wet) / rms(plate_wet)
    dry_plus_wet = (tapped[:, 2:4] + gain * plate_wet).astype(np.float32)
    return dry_plus_wet / (1 + np.abs(dry_plus_wet)), {
        "wet_gain_db": float(20 * np.log10(gain)),
        "wet_rms": rms(stock_wet),
        "ir_frames": len(impulse),
    }


def pcm_command():
    return ["ffmpeg", "-hide_banner", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0"]


def measure(samples):
    process = subprocess.run(
        pcm_command() + ["-af", "loudnorm=print_format=json", "-f", "null", "-"],
        input=samples.astype("<f4").tobytes(), capture_output=True, check=True,
    )
    reported = process.stderr.decode().rsplit("{", 1)[1]
    reading, _ = json.JSONDecoder().raw_decode("{" + reported)
    return reading


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("saw", type=Path)
    parser.add_argument("pulse", type=Path)
    parser.add_argument("plate", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)

    phase = np.arange(TABLE_LENGTH) * (2 * np.pi / TABLE_LENGTH)
    saw_reference = np.zeros(TABLE_LENGTH)
    pulse_reference = np.zeros(TABLE_LENGTH)
    for harmonic in range(1, HARMONICS + 1):
        window = np.sqrt(1 - harmonic / (HARMONICS + 1))
        saw_reference += np.sin(phase * harmonic) * (.65 * window / harmonic)
        pulse_reference += np.cos(phase * harmonic + harmonic * 1.24) * np.sin(harmonic * 1.24) * (1.15 * window / harmonic)

    workdir = ROOT / ".cache/relay-ab"
    workdir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=workdir) as temporary:
        stage = Path(temporary)
        wave_saw = oscillator(args.saw, saw_reference)
        wave_pulse = oscillator(args.pulse, pulse_reference)
        (stage / "oscillators.f32").write_bytes(wave_saw.tobytes() + wave_pulse.tobytes())
        renderer = build_renderer(stage)
        base = print_rack(renderer, "base")
        wave = print_rack(renderer, "wave")
    assert np.array_equal(base[:, 8], wave[:, 8]), "Reverb macro drifted between passes"
    rebuilt = base[:, 2:4] + base[:, 6:8]
    assert np.array_equal(rebuilt / (1 + np.abs(rebuilt)), base[:, :2]), "Dry/wet tap does not sum to the original"
    plate, metadata = plate_mix(base, args.plate)

    candidates = {
        "01_baseline": base[:, :2].copy(),
        "02_waveform": wave[:, :2].copy(),
        "03_emt140": plate,
    }
    for samples in candidates.values():
        samples[-720:] *= np.linspace(1, 0, 720, dtype=np.float32)[:, None]
    results = {name: measure(samples) for name, samples in candidates.items()}
    target = min(-16.0, min(-1.2 + float(m["input_i"]) - float(m["input_tp"]) for m in results.values()))
    for name, samples in candidates.items():
        gain_db = target - float(results[name]["input_i"])
        matched = samples * np.float32(10 ** (gain_db / 20))
        path = args.output / f"relay_{name}.wav"
        subprocess.run(
            pcm_command() + ["-loglevel", "error", "-c:a", "pcm_s24le", "-y", str(path)],
            input=matched.astype("<f4").tobytes(), check=True,
        )
        results[name] = {"gain_db": gain_db, **measure(matched)}
    print(json.dumps({"target_lufs": target, "plate": metadata, "renders": results}, indent=2))


if __name__ == "__main__":
    main()
