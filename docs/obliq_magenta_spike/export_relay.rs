#![allow(dead_code)]

#[path = "../../packages/oblique-engine/src/rack.rs"]
mod rack;
#[path = "../../packages/oblique-engine/src/controls.rs"]
mod controls;
#[path = "../../packages/oblique-engine/src/score.rs"]
mod score;

use std::{fs, io::{self, BufWriter, Write}, path::Path};
use rack::Rack;
use score::{compose_bar, bar_frame, Event, Mood, Role};

const SAMPLE_RATE: u32 = 48_000;
const SOURCE_BPM: u64 = 96;
const TARGET_BPM: u64 = 132;
const TICKS_PER_BEAT: u16 = 2_500;
const BARS: u64 = 8;
const START_BAR: u64 = 8;
const SEED: u32 = 0x5244_5231;
const MOOD: Mood = Mood::Rain;

fn rounded_ratio(value: u64, numerator: u64, denominator: u64) -> u64 {
    (value * numerator + denominator / 2) / denominator
}

fn relay_frame(source_frame: u64) -> u64 {
    rounded_ratio(source_frame, SOURCE_BPM, TARGET_BPM)
}

fn relay_event(mut event: Event, start_frame: u64) -> Event {
    let source_frame = event.frame - start_frame;
    event.frame = relay_frame(source_frame);
    event.gate_frames = (relay_frame(source_frame + u64::from(event.gate_frames)) - event.frame) as u32;
    event
}

fn variable_length(mut value: u32, output: &mut Vec<u8>) {
    let mut bytes = [0; 5];
    let mut index = bytes.len() - 1;
    bytes[index] = (value & 0x7f) as u8;
    while value > 0x7f {
        value >>= 7;
        index -= 1;
        bytes[index] = (value as u8 & 0x7f) | 0x80;
    }
    output.extend_from_slice(&bytes[index..]);
}

fn write_midi(path: &Path, events: &[Event], start_frame: u64) -> io::Result<()> {
    let frames_per_source_beat = u64::from(SAMPLE_RATE) * 60 / SOURCE_BPM;
    let to_tick = |frame| rounded_ratio(frame, u64::from(TICKS_PER_BEAT), frames_per_source_beat) as u32;
    let tempo = (rounded_ratio(1, 60_000_000, TARGET_BPM) as u32).to_be_bytes();
    let mut track = vec![0, 0xff, 0x51, 3, tempo[1], tempo[2], tempo[3], 0, 0xff, 0x58, 4, 4, 2, 24, 8];
    let mut messages = Vec::new();
    for event in events {
        let start = event.frame - start_frame;
        messages.push((to_tick(start), 0x90, event.note, event.velocity));
        messages.push((to_tick(start + u64::from(event.gate_frames)), 0x80, event.note, 0));
    }
    messages.sort_unstable();
    let mut cursor = 0;
    for (tick, status, note, velocity) in messages {
        variable_length(tick - cursor, &mut track);
        track.extend_from_slice(&[status, note, velocity]);
        cursor = tick;
    }
    variable_length(BARS as u32 * 4 * u32::from(TICKS_PER_BEAT) - cursor, &mut track);
    track.extend_from_slice(&[0xff, 0x2f, 0]);
    let mut midi = b"MThd".to_vec();
    midi.extend_from_slice(&[0, 0, 0, 6, 0, 0, 0, 1]);
    midi.extend_from_slice(&TICKS_PER_BEAT.to_be_bytes());
    midi.extend_from_slice(b"MTrk");
    midi.extend_from_slice(&(track.len() as u32).to_be_bytes());
    midi.extend_from_slice(&track);
    fs::write(path, midi)
}

fn write_trace(path: &Path, notes: &[Event], frames: u64) -> io::Result<()> {
    let mut out = BufWriter::new(fs::File::create(path)?);
    writeln!(out, "{{")?;
    writeln!(out, "  \"tempo_bpm\": {TARGET_BPM}, \"sample_rate\": {SAMPLE_RATE}, \"bars\": {BARS}, \"frame_count\": {frames},")?;
    writeln!(out, "  \"seed\": {SEED}, \"source_bar\": {START_BAR}, \"mood\": \"rain\",")?;
    writeln!(out, "  \"events\": [")?;
    for (index, event) in notes.iter().enumerate() {
        let comma = if index + 1 < notes.len() { "," } else { "" };
        writeln!(
            out, "    {{\"frame\": {}, \"gate_frames\": {}, \"note\": {}, \"velocity\": {}, \"role\": \"lead\"}}{comma}",
            event.frame, event.gate_frames, event.note, event.velocity
        )?;
    }
    writeln!(out, "  ]\n}}")
}

fn write_drums(path: &Path, events: &[Event], frames: u64) -> io::Result<()> {
    let mut out = BufWriter::new(fs::File::create(path)?);
    let bytes = frames as u32 * 4;
    out.write_all(b"RIFF")?;
    out.write_all(&(36 + bytes).to_le_bytes())?;
    out.write_all(b"WAVEfmt ")?;
    out.write_all(&16_u32.to_le_bytes())?;
    out.write_all(&[1, 0, 2, 0])?;
    out.write_all(&SAMPLE_RATE.to_le_bytes())?;
    out.write_all(&(SAMPLE_RATE * 4).to_le_bytes())?;
    out.write_all(&[4, 0, 16, 0])?;
    out.write_all(b"data")?;
    out.write_all(&bytes.to_le_bytes())?;
    let mut rack = Rack::new(SEED, SAMPLE_RATE);
    rack.set_mood(MOOD);
    let mut events = events.iter().peekable();
    for frame in 0..frames {
        while events.peek().is_some_and(|event| event.frame == frame) {
            rack.start(*events.next().unwrap());
        }
        for channel in rack.sample() {
            assert!(channel.is_finite());
            let sample = (channel.clamp(-1.0, 1.0) * f32::from(i16::MAX)).round() as i16;
            out.write_all(&sample.to_le_bytes())?;
        }
    }
    out.flush()
}

fn main() -> io::Result<()> {
    let output = std::env::args_os().nth(1).expect("provide the output directory");
    let output = Path::new(&output);
    fs::create_dir_all(output)?;
    let start = bar_frame(START_BAR, SAMPLE_RATE);
    let mut notes = Vec::new();
    let mut drums = Vec::new();
    for bar in START_BAR..START_BAR + BARS {
        for event in compose_bar(SEED, bar, MOOD, 0, SAMPLE_RATE).events() {
            match event.role {
                Role::Lead => notes.push(*event),
                Role::Kick | Role::Hat => drums.push(relay_event(*event, start)),
                Role::Pad | Role::Bass | Role::Clap | Role::OpenHat => {}
            }
        }
    }
    let frames = relay_frame(bar_frame(START_BAR + BARS, SAMPLE_RATE) - start);
    let translated_notes: Vec<_> = notes.iter().map(|event| relay_event(*event, start)).collect();
    write_midi(&output.join("relay_motif.mid"), &notes, start)?;
    write_trace(&output.join("relay_notes.json"), &translated_notes, frames)?;
    write_drums(&output.join("relay_drums.wav"), &drums, frames)?;
    println!("{BARS} bars, {frames} frames, {} lead notes and {} drums", notes.len(), drums.len());
    Ok(())
}
