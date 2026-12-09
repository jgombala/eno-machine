use std::f32::consts::TAU;

use crate::controls::{self, Controls};
use crate::score::{Event, Mood, Role};

const TABLE_SIZE: usize = 2_048;
const VOICES: usize = 16;

#[derive(Clone, Copy)]
struct Palette {
    warmth: f32,
    fog: f32,
    cutoff: f32,
    resonance: f32,
    space: f32,
    scan: f32,
}

impl From<Mood> for Palette {
    fn from(mood: Mood) -> Self {
        match mood {
            Mood::Mist => Self {
                warmth: 0.42,
                fog: 0.48,
                cutoff: 0.39,
                resonance: 0.32,
                space: 0.39,
                scan: 0.42,
            },
            Mood::Bloom => Self {
                warmth: 0.87,
                fog: 0.22,
                cutoff: 0.68,
                resonance: 0.44,
                space: 0.34,
                scan: 0.68,
            },
            Mood::Rain => Self {
                warmth: 0.14,
                fog: 0.8,
                cutoff: 0.23,
                resonance: 0.26,
                space: 0.64,
                scan: 0.26,
            },
        }
    }
}

impl Palette {
    fn smooth_toward(&mut self, target: Self, amount: f32) {
        self.warmth += (target.warmth - self.warmth) * amount;
        self.fog += (target.fog - self.fog) * amount;
        self.cutoff += (target.cutoff - self.cutoff) * amount;
        self.resonance += (target.resonance - self.resonance) * amount;
        self.space += (target.space - self.space) * amount;
        self.scan += (target.scan - self.scan) * amount;
    }
}

struct Wavetable {
    sine: Box<[f32]>,
    reed: Box<[f32]>,
}

impl Wavetable {
    fn new() -> Self {
        let mut sine = vec![0.0; TABLE_SIZE].into_boxed_slice();
        let mut reed = vec![0.0; TABLE_SIZE].into_boxed_slice();
        for index in 0..TABLE_SIZE {
            let angle = index as f32 / TABLE_SIZE as f32 * TAU;
            sine[index] = angle.sin();
            reed[index] = 0.65 * sine[index]
                + 0.20 * (angle * 2.0).sin()
                + 0.10 * (angle * 3.0 + 0.4).sin()
                + 0.05 * (angle * 5.0).sin();
        }
        Self { sine, reed }
    }

    fn lookup(&self, phase: f32, scan: f32) -> f32 {
        let point = phase * TABLE_SIZE as f32;
        let index = point as usize & (TABLE_SIZE - 1);
        let next = (index + 1) & (TABLE_SIZE - 1);
        let fraction = point.fract();
        let sine = self.sine[index] + (self.sine[next] - self.sine[index]) * fraction;
        let reed = self.reed[index] + (self.reed[next] - self.reed[index]) * fraction;
        sine + (reed - sine) * scan
    }
}

#[derive(Clone, Copy, Default)]
struct Voice {
    active: bool,
    role: Role,
    phase: f32,
    detuned: f32,
    increment: f32,
    peak: f32,
    pan: f32,
    age: u32,
    gate_frames: u32,
    attack_frames: u32,
    release_frames: u32,
    noise: u32,
    previous_noise: f32,
}

impl Voice {
    fn envelope(&self) -> f32 {
        if self.age < self.attack_frames {
            return self.peak * self.age as f32 / self.attack_frames as f32;
        }
        let sustain = match self.role {
            Role::Pad => 0.88,
            Role::Lead => 0.44,
            Role::Bass => 0.62,
            Role::Kick | Role::Hat | Role::Clap | Role::OpenHat => 0.0,
        };
        if self.age < self.gate_frames {
            let decay = (self.age - self.attack_frames) as f32
                / (self.gate_frames - self.attack_frames) as f32;
            return self.peak * (sustain + (1.0 - sustain) * (1.0 - decay) * (1.0 - decay));
        }
        let release = (self.age - self.gate_frames) as f32 / self.release_frames as f32;
        self.peak * sustain * (1.0 - release).max(0.0)
    }

    fn next_noise(&mut self) -> f32 {
        self.noise ^= self.noise << 13;
        self.noise ^= self.noise >> 17;
        self.noise ^= self.noise << 5;
        self.noise as f32 / 2_147_483_648.0 - 1.0
    }

    fn sample(&mut self, wavetable: &Wavetable, scan: f32) -> f32 {
        let value = match self.role {
            Role::Pad => {
                let tone = 0.64 * wavetable.lookup(self.phase, scan)
                    + 0.36 * wavetable.lookup(self.detuned, scan * 0.82);
                self.detuned = (self.detuned + self.increment * 1.004).fract();
                tone
            }
            Role::Lead => wavetable.lookup(self.phase, scan * 0.58),
            Role::Bass => wavetable.lookup(self.phase, scan * 0.34),
            Role::Kick => wavetable.lookup(self.phase, 0.0),
            Role::Hat | Role::Clap | Role::OpenHat => {
                let noise = self.next_noise();
                let high = (noise - self.previous_noise) * 0.5;
                self.previous_noise = noise;
                high
            }
        };
        let increment = if self.role == Role::Kick {
            let remaining = 1.0 - self.age as f32 / self.gate_frames as f32;
            self.increment * (1.0 + 2.7 * remaining.max(0.0).powi(5))
        } else {
            self.increment
        };
        self.phase = (self.phase + increment).fract();
        let sample = value * self.envelope();
        self.age += 1;
        if self.age >= self.gate_frames + self.release_frames {
            self.active = false;
        }
        sample
    }
}

#[derive(Default)]
struct LowPass {
    low: f32,
    band: f32,
}

impl LowPass {
    fn sample(&mut self, input: f32, coefficient: f32, resonance: f32) -> f32 {
        // The two-pass state-variable filter stays within a bounded coefficient and damping.
        let damping = 1.34 - 0.8 * resonance;
        for _ in 0..2 {
            self.low += coefficient * self.band;
            let high = input - self.low - damping * self.band;
            self.band += coefficient * high;
        }
        self.low
    }
}

struct Delay {
    buffer: Box<[f32]>,
    index: usize,
}

impl Delay {
    fn new(sample_rate: u32, milliseconds: u32) -> Self {
        let size = (sample_rate * milliseconds / 1_000) as usize;
        Self {
            buffer: vec![0.0; size].into_boxed_slice(),
            index: 0,
        }
    }

    fn read(&self) -> f32 {
        self.buffer[self.index]
    }

    fn write(&mut self, sample: f32) {
        self.buffer[self.index] = sample;
        self.index += 1;
        if self.index == self.buffer.len() {
            self.index = 0;
        }
    }
}

pub(crate) struct Reverb {
    early: [Delay; 2],
    tail: [Delay; 2],
    damped: [f32; 2],
}

impl Reverb {
    pub(crate) fn new(sample_rate: u32) -> Self {
        Self {
            early: [Delay::new(sample_rate, 43), Delay::new(sample_rate, 63)],
            tail: [Delay::new(sample_rate, 149), Delay::new(sample_rate, 193)],
            damped: [0.0; 2],
        }
    }

    pub(crate) fn sample(&mut self, left: f32, right: f32, space: f32) -> [f32; 2] {
        let left_early = self.early[0].read();
        let right_early = self.early[1].read();
        let left_tail = self.tail[0].read();
        let right_tail = self.tail[1].read();
        self.early[0].write(left);
        self.early[1].write(right);
        self.damped[0] += (left_tail - self.damped[0]) * 0.14;
        self.damped[1] += (right_tail - self.damped[1]) * 0.14;
        let feedback = 0.28 + space * 0.27;
        self.tail[0].write(0.72 * left_early + feedback * self.damped[1]);
        self.tail[1].write(0.72 * right_early + feedback * self.damped[0]);
        [
            space * (left_early * 0.28 + left_tail * 0.64),
            space * (right_early * 0.28 + right_tail * 0.64),
        ]
    }
}

pub struct Rack {
    sample_rate: u32,
    seed: u32,
    wavetable: Wavetable,
    voices: [Voice; VOICES],
    increments: [f32; 128],
    filters: [LowPass; 2],
    reverb: Reverb,
    palette: Palette,
    base_palette: Palette,
    smoothing: f32,
    phase_ticks: u32,
    phase_period: u32,
    phase: f32,
    envelope: f32,
    lfo: f32,
    feedback: [f32; 4],
    controls: Controls,
}

impl Rack {
    pub fn new(seed: u32, sample_rate: u32) -> Self {
        let mut increments = [0.0; 128];
        for (note, increment) in increments.iter_mut().enumerate() {
            *increment = 440.0 * 2.0_f32.powf((note as f32 - 69.0) / 12.0) / sample_rate as f32;
        }
        Self {
            sample_rate,
            seed,
            wavetable: Wavetable::new(),
            voices: [Voice::default(); VOICES],
            increments,
            filters: [LowPass::default(), LowPass::default()],
            reverb: Reverb::new(sample_rate),
            palette: Mood::Mist.into(),
            base_palette: Mood::Mist.into(),
            smoothing: 1.0 - (-1.0 / (0.23 * sample_rate as f32)).exp(),
            phase_ticks: 0,
            phase_period: sample_rate * 15,
            phase: 0.0,
            envelope: 0.0,
            lfo: 0.5,
            feedback: [0.5, 0.5, 0.5, 0.0],
            controls: Controls::new(sample_rate, [0.39, 0.32, 0.42, 0.39, 0.50, 0.68, 0.60, 0.68]),
        }
    }

    pub fn set_parameter(&mut self, id: usize, value: f32) {
        self.controls.set(id, value);
    }

    pub fn set_mood(&mut self, mood: Mood) {
        self.base_palette = mood.into();
    }

    pub fn set_feedback(&mut self, levels: [f32; 4]) {
        for (target, level) in self.feedback.iter_mut().zip(levels) {
            if level.is_finite() {
                *target = level.clamp(0.0, 1.0);
            }
        }
    }

    pub fn motion(&self) -> u8 {
        (self.feedback[3] * 255.0).round() as u8
    }

    pub fn start(&mut self, event: Event) {
        let index = self
            .voices
            .iter()
            .position(|voice| !voice.active)
            .unwrap_or_else(|| {
                self.voices
                    .iter()
                    .enumerate()
                    .min_by(|(_, left), (_, right)| left.envelope().total_cmp(&right.envelope()))
                    .map_or(0, |(index, _)| index)
            });
        let (gain, attack_ms, release_ms, pan) = match event.role {
            Role::Pad => (0.12, 330, 720, (event.note % 4) as f32 * 0.19 + 0.18),
            Role::Lead => (0.13, 32, 340, 0.68),
            Role::Bass => (0.19, 35, 230, 0.50),
            Role::Kick => (0.21, 4, 20, 0.50),
            Role::Hat | Role::Clap | Role::OpenHat => (0.085, 3, 14, 0.32),
        };
        let noise = (self.seed ^ event.frame as u32 ^ 0x5960_f477).max(1);
        self.voices[index] = Voice {
            active: true,
            role: event.role,
            increment: if event.role == Role::Kick {
                44.0 / self.sample_rate as f32
            } else {
                self.increments[usize::from(event.note)]
            },
            peak: gain * f32::from(event.velocity) / 127.0,
            pan,
            gate_frames: event.gate_frames,
            attack_frames: self.sample_rate * attack_ms / 1_000,
            release_frames: self.sample_rate * release_ms / 1_000,
            noise,
            ..Voice::default()
        };
    }

    pub fn sample(&mut self) -> [f32; 2] {
        self.controls.advance();
        let mut target = self.base_palette;
        target.cutoff = self.controls.get(controls::CUTOFF, target.cutoff);
        target.resonance = self.controls.get(controls::RESONANCE, target.resonance);
        target.scan = self.controls.get(controls::COLOR, target.scan);
        target.space = self.controls.get(controls::DECAY, target.space);
        target.resonance = (target.resonance + (self.feedback[0] - 0.5) * 0.44).clamp(0.08, 0.74);
        target.space = (target.space + (self.feedback[1] - 0.5) * 0.46).clamp(0.08, 0.82);
        target.scan = (target.scan + (self.feedback[2] - 0.5) * 0.56).clamp(0.08, 0.92);
        self.palette.smooth_toward(target, self.smoothing);
        self.phase_ticks += 16;
        if self.phase_ticks >= self.phase_period {
            self.phase_ticks -= self.phase_period;
        }
        self.phase = self.phase_ticks as f32 / self.phase_period as f32;
        self.lfo = 0.5 + 0.5 * self.wavetable.lookup(self.phase, 0.0);

        let mut left = 0.0;
        let mut right = 0.0;
        let mut lows = 0.0;
        let scan = (self.palette.scan + (self.lfo - 0.5) * 0.14).clamp(0.0, 1.0);
        for voice in &mut self.voices {
            if voice.active {
                let gain = match voice.role {
                    Role::Lead => self.controls.get(controls::ACCENT, 0.50) / 0.50,
                    Role::Kick => self.controls.get(controls::KICK, 0.68) / 0.68,
                    Role::Hat => self.controls.get(controls::HATS, 0.68) / 0.68,
                    _ => 1.0,
                };
                let sample = voice.sample(&self.wavetable, scan) * gain;
                if voice.role == Role::Bass || voice.role == Role::Kick {
                    lows += sample;
                } else {
                    left += sample * (1.0 - voice.pan);
                    right += sample * voice.pan;
                }
            }
        }

        let harmonics = (self.palette.cutoff + (self.lfo - 0.5) * 0.11).clamp(0.1, 0.88);
        let coefficient = ((0.032 + harmonics * 0.204) * 48_000.0 / self.sample_rate as f32).min(0.30);
        left = self.filters[0].sample(left, coefficient, self.palette.resonance);
        right = self.filters[1].sample(right, coefficient, self.palette.resonance);
        let [wet_left, wet_right] =
            self.reverb
                .sample(left + lows * 0.12, right + lows * 0.12, self.palette.space);
        left = limiter(left + 0.64 * lows + wet_left);
        right = limiter(right + 0.64 * lows + wet_right);
        let level = (left.abs().max(right.abs()) * 6.0).min(1.0);
        let response = if level > self.envelope { 0.012 } else { 0.0005 };
        self.envelope += (level - self.envelope) * response;
        [left, right]
    }

    pub fn telemetry(&self, mood: Mood, section: u32) -> [f32; 10] {
        [
            self.lfo,
            self.envelope,
            self.palette.warmth,
            self.palette.fog,
            self.phase,
            mood as u32 as f32,
            section as f32,
            self.palette.resonance,
            self.palette.space,
            self.palette.scan,
        ]
    }
}

pub(crate) fn limiter(value: f32) -> f32 {
    value / (1.0 + value.abs())
}
