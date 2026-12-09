use std::cell::RefCell;

mod controls;
#[cfg(target_arch = "wasm32")]
mod open303;
mod rack;
mod relay;
mod relay_low_mid;
mod relay_fx;
mod score;

use rack::Rack;
use relay::RelayRack;
use score::{
    bar_frame, compose_bar, compose_relay_bar, frame_at_ms, Bar, Event, Mood, Section,
    BARS_PER_PHRASE, RELAY_BAR_MS,
};

const QUANTUM: usize = 128;
const DEFAULT_SAMPLE_RATE: u32 = 48_000;

#[derive(Clone, Copy)]
struct Morph {
    mood: Mood,
    texture_bar: u64,
    phrase_bar: u64,
}

enum RoomRack {
    Creek(Rack),
    Relay(RelayRack),
}

impl RoomRack {
    fn bar_frame(&self, bar: u64, rate: u32) -> u64 {
        match self {
            Self::Creek(_) => bar_frame(bar, rate),
            Self::Relay(_) => frame_at_ms(bar * RELAY_BAR_MS, rate),
        }
    }

    fn compose(&self, seed: u32, bar: u64, mood: Mood, rate: u32) -> Bar {
        match self {
            Self::Creek(rack) => compose_bar(seed, bar, mood, rack.motion(), rate),
            Self::Relay(_) => compose_relay_bar(seed, bar, mood, rate),
        }
    }

    fn set_mood(&mut self, mood: Mood) {
        match self {
            Self::Creek(rack) => rack.set_mood(mood),
            Self::Relay(rack) => rack.set_mood(mood),
        }
    }

    fn set_feedback(&mut self, levels: [f32; 4]) {
        match self {
            Self::Creek(rack) => rack.set_feedback(levels),
            Self::Relay(rack) => rack.set_feedback(levels),
        }
    }

    fn set_parameter(&mut self, id: usize, value: f32) {
        match self {
            Self::Creek(rack) => rack.set_parameter(id, value),
            Self::Relay(rack) => rack.set_parameter(id, value),
        }
    }

    fn start(&mut self, event: Event) {
        match self {
            Self::Creek(rack) => rack.start(event),
            Self::Relay(rack) => rack.start(event),
        }
    }

    fn sample(&mut self) -> [f32; 2] {
        match self {
            Self::Creek(rack) => rack.sample(),
            Self::Relay(rack) => rack.sample(),
        }
    }

    fn telemetry(&self, mood: Mood, section: u32) -> [f32; 10] {
        match self {
            Self::Creek(rack) => rack.telemetry(mood, section),
            Self::Relay(rack) => rack.telemetry(mood, section),
        }
    }
}

struct Performance {
    seed: u32,
    sample_rate: u32,
    frame: u64,
    bar: u64,
    next_bar: u64,
    mood: Mood,
    morph: Option<Morph>,
    queued_kit: Option<f32>,
    score: Bar,
    cursor: usize,
    rack: RoomRack,
    output: [f32; QUANTUM * 2],
    telemetry: [f32; 10],
}

impl Performance {
    fn new(seed: u32, sample_rate: u32) -> Self {
        Self::new_with_rack(seed, sample_rate, false)
    }

    fn new_with_rack(seed: u32, sample_rate: u32, relay: bool) -> Self {
        let sample_rate = sample_rate.clamp(8_000, 192_000);
        let mood = Mood::Mist;
        let rack = if relay {
            RoomRack::Relay(RelayRack::new(seed, sample_rate))
        } else {
            RoomRack::Creek(Rack::new(seed, sample_rate))
        };
        let telemetry = rack.telemetry(mood, Section::Opening as u32);
        let score = rack.compose(seed, 0, mood, sample_rate);
        Self {
            seed,
            sample_rate,
            frame: 0,
            bar: 0,
            next_bar: rack.bar_frame(1, sample_rate),
            mood,
            morph: None,
            queued_kit: None,
            score,
            cursor: 0,
            rack,
            output: [0.0; QUANTUM * 2],
            telemetry,
        }
    }

    fn set_mood(&mut self, mood: Mood) -> u32 {
        let texture_bar = self.bar + if self.frame == self.next_bar { 2 } else { 1 };
        let phrase_bar = texture_bar.div_ceil(BARS_PER_PHRASE) * BARS_PER_PHRASE;
        self.morph = Some(Morph {
            mood,
            texture_bar,
            phrase_bar,
        });
        self.rack.bar_frame(phrase_bar, self.sample_rate) as u32
    }

    fn begin_bar(&mut self) {
        self.bar += 1;
        self.next_bar = self.rack.bar_frame(self.bar + 1, self.sample_rate);
        if let Some(kit) = self.queued_kit.take() {
            self.rack.set_parameter(controls::KIT, kit);
        }
        if let Some(morph) = self.morph {
            if self.bar == morph.texture_bar {
                self.rack.set_mood(morph.mood);
            }
            if self.bar == morph.phrase_bar {
                self.mood = morph.mood;
                self.morph = None;
            }
        }
        self.score = self.rack.compose(self.seed, self.bar, self.mood, self.sample_rate);
        self.cursor = 0;
    }

    fn render(&mut self, frames: usize) -> &[f32] {
        let frames = frames.min(QUANTUM);
        let end = self.frame + frames as u64;
        let mut offset = 0;
        while self.frame < end {
            if self.frame == self.next_bar {
                self.begin_bar();
            }
            let events = self.score.events();
            while let Some(event) = events.get(self.cursor) {
                if event.frame != self.frame {
                    break;
                }
                self.rack.start(*event);
                self.cursor += 1;
            }
            let stop = events
                .get(self.cursor)
                .map_or(self.next_bar, |event| event.frame)
                .min(end);
            let samples = (stop - self.frame) as usize;
            for stereo in self.output[offset..offset + samples * 2].chunks_exact_mut(2) {
                stereo.copy_from_slice(&self.rack.sample());
            }
            self.frame = stop;
            offset += samples * 2;
        }
        self.telemetry = self
            .rack
            .telemetry(self.mood, Section::for_bar(self.bar) as u32);
        &self.output[..frames * 2]
    }
}

thread_local! {
    static ROOM: RefCell<Option<Box<Performance>>> = const { RefCell::new(None) };
}

fn with_room<T>(operation: impl FnOnce(&mut Performance) -> T) -> T {
    ROOM.with_borrow_mut(|room| {
        operation(room.get_or_insert_with(|| Box::new(Performance::new(0, DEFAULT_SAMPLE_RATE))))
    })
}

/// Replace the room instance. Call ahead of the audio callback.
#[no_mangle]
pub extern "C" fn room_reset(seed: u32, sample_rate: u32) {
    ROOM.with_borrow_mut(|room| *room = Some(Box::new(Performance::new(seed, sample_rate))));
}

#[no_mangle]
pub extern "C" fn room_reset_relay(seed: u32, sample_rate: u32) {
    ROOM.with_borrow_mut(|room| {
        *room = Some(Box::new(Performance::new_with_rack(seed, sample_rate, true)));
    });
}

#[cfg(target_arch = "wasm32")]
#[no_mangle]
pub extern "C" fn room_enable_open303() {
    with_room(|room| {
        if let RoomRack::Relay(rack) = &mut room.rack {
            rack.enable_open303();
        }
    });
}

/// Render up to 128 interleaved stereo frames. The pointer remains valid until reset.
#[no_mangle]
pub extern "C" fn room_render(frames: u32) -> *const f32 {
    with_room(|room| room.render(frames as usize).as_ptr())
}

#[no_mangle]
pub extern "C" fn room_frame() -> u32 {
    with_room(|room| room.frame as u32)
}

/// Queue texture changes for the next bar and a score change for the next phrase.
/// Return the absolute phrase frame, or zero for an unknown mood.
#[no_mangle]
pub extern "C" fn room_set_mood(mood: u32) -> u32 {
    Mood::try_from(mood).map_or(0, |mood| with_room(|room| room.set_mood(mood)))
}

#[no_mangle]
pub extern "C" fn room_feedback(red: f32, blue: f32, luma: f32, motion: f32) {
    with_room(|room| room.rack.set_feedback([red, blue, luma, motion]));
}

/// Take a control at the next render block. Drum kit selection takes effect on the next bar.
#[no_mangle]
pub extern "C" fn room_set_parameter(id: u32, value: f32) -> u32 {
    if !value.is_finite() || !(0.0..=1.0).contains(&value) || id as usize > controls::GRIT {
        return 0;
    }
    with_room(|room| {
        if id as usize == controls::KIT {
            room.queued_kit = Some(value);
            room.next_bar as u32
        } else {
            room.rack.set_parameter(id as usize, value);
            room.frame as u32
        }
    })
}

thread_local! {
    static SCORE: RefCell<[u32; 161]> = const { RefCell::new([0; 161]) };
}

/// Export an immutable bar of score for another instrument renderer. Each note is represented by
/// its frame within the bar, gate, pitch, velocity, and role (bit 8 marks a legato arrival).
#[no_mangle]
pub extern "C" fn room_score(profile: u32, seed: u32, bar: u32, mood: u32) -> *const u32 {
    let mood = Mood::try_from(mood).unwrap_or_default();
    let bar = u64::from(bar);
    let rate = DEFAULT_SAMPLE_RATE;
    let (origin, events) = if profile == 1 {
        (frame_at_ms(bar * RELAY_BAR_MS, rate), compose_relay_bar(seed, bar, mood, rate))
    } else {
        (bar_frame(bar, rate), compose_bar(seed, bar, mood, 0, rate))
    };
    SCORE.with_borrow_mut(|output| {
        output[0] = events.events().len() as u32;
        for (slot, note) in output[1..].chunks_exact_mut(5).zip(events.events()) {
            slot.copy_from_slice(&[
                (note.frame - origin) as u32, note.gate_frames, note.note.into(),
                note.velocity.into(), note.role as u32 | (u32::from(note.slide) << 8),
            ]);
        }
        output.as_ptr()
    })
}

/// Ten floats in order: LFO, envelope, warmth, fog, phase, mood, section,
/// resonance, reverb space, and wavetable scan.
#[no_mangle]
pub extern "C" fn room_telemetry() -> *const f32 {
    with_room(|room| room.telemetry.as_ptr())
}

#[cfg(test)]
mod tests;
