use std::f32::consts::TAU;

use crate::controls::{self, Controls};
#[cfg(target_arch = "wasm32")]
use crate::open303::Open303;
use crate::rack::{limiter, Reverb};
#[cfg(target_arch = "wasm32")]
use crate::relay_fx::AcidEcho;
use crate::relay_fx::{GritBus, KickAttack};
use crate::relay_low_mid::LowMidLayer;
use crate::score::{Event, Mood, Role};

const SOURCE_RATE: u64 = 32_000;
const TABLE_LENGTH: usize = 1_024;
const KICK_LEVEL: f32 = 0.35;
const HAT_LEVEL: f32 = 0.81;
#[cfg(target_arch = "wasm32")]
const ECHO_LEVEL: f32 = 0.64;
const KICK: &[u8] = include_bytes!("../assets/relay/kick.pcm");
const LONG_DROP_KICK: &[u8] = include_bytes!("../assets/relay/long-drop-kick.pcm");
const CLAP: &[u8] = include_bytes!("../assets/relay/clap.pcm");
const CLOSED_HAT: &[u8] = include_bytes!("../assets/relay/closed-hat.pcm");
const OPEN_HAT: &[u8] = include_bytes!("../assets/relay/open-hat.pcm");

#[cfg(target_arch = "wasm32")]
struct LiveAcid {
    voice: Open303,
    echo: AcidEcho,
    throw_gain: f32,
}

struct Drum {
    pcm: &'static [u8],
    age: u32,
    gain: f32,
}

#[derive(Clone, Copy)]
enum KickVariant {
    Original,
    LongDrop,
    Tight,
}

impl Drum {
    fn new(pcm: &'static [u8]) -> Self {
        Self { pcm, age: u32::MAX, gain: 0.0 }
    }

    fn start(&mut self, gain: f32) {
        self.age = 0;
        self.gain = gain;
    }

    fn sample(&mut self, rate: u32) -> f32 {
        let position = u64::from(self.age) * SOURCE_RATE;
        let index = position / u64::from(rate) * 2;
        if index + 3 >= self.pcm.len() as u64 {
            return 0.0;
        }
        let index = index as usize;
        let before = i16::from_le_bytes([self.pcm[index], self.pcm[index + 1]]) as f32;
        let after = i16::from_le_bytes([self.pcm[index + 2], self.pcm[index + 3]]) as f32;
        let fraction = (position % u64::from(rate)) as f32 / rate as f32;
        self.age += 1;
        (before + (after - before) * fraction) * (self.gain / 32_768.0)
    }
}

struct Waves {
    saw: Box<[f32]>,
    pulse: Box<[f32]>,
}

impl Waves {
    fn new(rate: u32) -> Self {
        let mut saw = vec![0.0; TABLE_LENGTH].into_boxed_slice();
        let mut pulse = saw.clone();
        let harmonics = (rate / 1_250).clamp(6, 28);
        for index in 0..TABLE_LENGTH {
            let phase = index as f32 / TABLE_LENGTH as f32 * TAU;
            for harmonic in 1..=harmonics {
                let n = harmonic as f32;
                let window = (1.0 - n / (1.0 + harmonics as f32)).sqrt();
                saw[index] += (phase * n).sin() * (0.65 * window / n);
                pulse[index] += (phase * n + n * 1.24).cos()
                    * (n * 1.24).sin() * (1.15 * window / n);
            }
        }
        Self { saw, pulse }
    }

    fn sample(&self, phase: f32, blend: f32) -> f32 {
        let point = phase * TABLE_LENGTH as f32;
        let index = point as usize & (TABLE_LENGTH - 1);
        let next = (index + 1) & (TABLE_LENGTH - 1);
        let lerp = |table: &[f32]| table[index] + (table[next] - table[index]) * point.fract();
        let saw = lerp(&self.saw);
        saw + (lerp(&self.pulse) - saw) * blend
    }
}

#[derive(Default)]
struct Note {
    phase: f32,
    detune: f32,
    frequency: f32,
    target: f32,
    envelope: f32,
    filter_env: f32,
    accent: f32,
    gate: u32,
}

impl Note {
    fn trigger(&mut self, event: Event) {
        self.target = 440.0 * 2.0_f32.powf((f32::from(event.note) - 69.0) / 12.0);
        if !event.slide || self.frequency == 0.0 {
            self.frequency = self.target;
            self.filter_env = 1.0;
        } else {
            self.filter_env = self.filter_env.max(0.47);
        }
        self.accent = f32::from(event.velocity) / 127.0;
        self.gate = event.gate_frames;
    }

    fn advance(&mut self, rate: f32, glide: f32, smoothing: f32, decay: f32) {
        self.frequency += (self.target - self.frequency) * glide;
        self.phase = (self.phase + self.frequency / rate).fract();
        self.detune = (self.detune + self.frequency * 1.006 / rate).fract();
        let target = if self.gate > 0 { self.accent } else { 0.0 };
        self.envelope += (target - self.envelope) * smoothing;
        self.gate = self.gate.saturating_sub(1);
        self.filter_env *= decay;
    }
}

// Topology-preserving resonant low-pass. A second pole pair softens its top end.
#[derive(Default)]
struct AcidFilter {
    band_state: f32,
    low_state: f32,
    output_state: f32,
    coefficient: f32,
}

impl AcidFilter {
    fn tune(&mut self, hz: f32, rate: f32) {
        self.coefficient = (std::f32::consts::PI * (hz / rate).min(0.14)).tan();
    }

    fn sample(&mut self, input: f32, resonance: f32) -> f32 {
        let g = self.coefficient;
        let damping = 1.54 - 1.29 * resonance;
        let band = (self.band_state + g * (input - self.low_state)) / (1.0 + g * (g + damping));
        let low = self.low_state + g * band;
        self.band_state = 2.0 * band - self.band_state;
        self.low_state = 2.0 * low - self.low_state;
        self.output_state += (2.0 * g).min(0.8) * (low - self.output_state);
        self.output_state
    }
}

pub(crate) struct RelayRack {
    rate: u32,
    position: u64,
    smoothing: f32,
    note_smoothing: f32,
    glide: f32,
    decay: f32,
    feedback: [f32; 4],
    controls: Controls,
    kick_variant: KickVariant,
    motion: f32,
    drive: f32,
    resonance: f32,
    scan: f32,
    space: f32,
    chop: f32,
    envelope: f32,
    warmth: f32,
    fog: f32,
    phase: f32,
    lfo: f32,
    mood: Mood,
    waves: Waves,
    kick: Drum,
    kick_attack: KickAttack,
    clap: Drum,
    closed_hat: Drum,
    open_hat: Drum,
    acid: Note,
    #[cfg(target_arch = "wasm32")]
    live_acid: Option<LiveAcid>,
    lead: Note,
    low_mid: LowMidLayer,
    grit: GritBus,
    filter: AcidFilter,
    reverb: Reverb,
}

impl RelayRack {
    pub fn new(seed: u32, rate: u32) -> Self {
        let response = |seconds: f32| 1.0 - (-1.0_f32 / (rate as f32 * seconds)).exp();
        Self {
            rate, position: 0, smoothing: response(0.095), note_smoothing: response(0.011),
            glide: response(0.027), decay: (-1.0 / (0.066 * rate as f32)).exp(),
            feedback: [0.5, 0.5, 0.5, 0.0],
            controls: Controls::new(rate, [0.43, 0.65, 0.54, 0.42, 0.66, KICK_LEVEL, 0.60, HAT_LEVEL]),
            kick_variant: KickVariant::Original, motion: 0.0, resonance: 0.55,
            drive: controls::ACID_DRIVE_DEFAULT,
            scan: 0.38, space: 0.28, chop: 1.0, envelope: 0.0, warmth: 0.68,
            fog: 0.38, phase: 0.0, lfo: 0.5, mood: Mood::Mist,
            waves: Waves::new(rate), kick: Drum::new(KICK), clap: Drum::new(CLAP),
            kick_attack: KickAttack::new(seed, rate),
            closed_hat: Drum::new(CLOSED_HAT), open_hat: Drum::new(OPEN_HAT),
            acid: Note::default(), lead: Note::default(), filter: AcidFilter::default(),
            low_mid: LowMidLayer::new(rate),
            grit: GritBus::new(seed, rate),
            #[cfg(target_arch = "wasm32")]
            live_acid: None,
            reverb: Reverb::new(rate),
        }
    }

    #[cfg(target_arch = "wasm32")]
    pub fn enable_open303(&mut self) {
        self.live_acid = Some(LiveAcid {
            voice: Open303::new(self.rate), echo: AcidEcho::new(self.rate), throw_gain: 0.3,
        });
    }

    pub fn set_feedback(&mut self, levels: [f32; 4]) {
        for (previous, input) in self.feedback.iter_mut().zip(levels) {
            if input.is_finite() {
                *previous = input.clamp(0.0, 1.0);
            }
        }
    }

    pub fn set_parameter(&mut self, id: usize, value: f32) {
        if id == controls::KIT {
            self.kick_variant = if value >= 0.75 {
                KickVariant::Tight
            } else if value >= 0.25 {
                KickVariant::LongDrop
            } else {
                KickVariant::Original
            };
        } else {
            self.controls.set(id, value);
        }
    }

    pub fn set_mood(&mut self, mood: Mood) {
        self.mood = mood;
    }

    pub fn start(&mut self, event: Event) {
        let velocity = f32::from(event.velocity) / 127.0;
        match event.role {
            Role::Kick => {
                self.kick.pcm = match self.kick_variant {
                    KickVariant::LongDrop => LONG_DROP_KICK,
                    KickVariant::Original | KickVariant::Tight => KICK,
                };
                self.kick.start(velocity * 0.69);
                self.kick_attack.trigger(velocity * 0.14);
                self.low_mid.kick();
            }
            Role::Clap => self.clap.start(velocity * 0.34),
            Role::Hat => self.closed_hat.start(velocity * 0.16),
            Role::OpenHat => self.open_hat.start(velocity * 0.19),
            Role::Bass => {
                #[cfg(target_arch = "wasm32")]
                if let Some(live) = &mut self.live_acid {
                    live.voice.start(event);
                    return;
                }
                self.acid.trigger(event);
            }
            Role::Lead => {
                self.lead.trigger(event);
                let pitch = if event.note > 63 { event.note - 12 } else { event.note };
                self.low_mid.note(pitch);
            }
            Role::Pad => {}
        }
    }

    pub fn sample(&mut self) -> [f32; 2] {
        self.controls.advance();
        let rate = self.rate as f32;
        let beat = ((self.position * 2) % u64::from(self.rate)) as f32 / rate;
        let step = (beat * 4.0).fract();
        let (color, haze, room) = match self.mood {
            Mood::Mist => (0.68, 0.38, 0.28),
            Mood::Bloom => (0.92, 0.23, 0.24),
            Mood::Rain => (0.30, 0.78, 0.46),
        };
        let amount = self.smoothing;
        // A scan occupies only part of the measurement image. Expand that delta before smoothing.
        self.motion += ((self.feedback[3] * 9.0).min(1.0) - self.motion) * amount;
        let drive = self.controls.get(controls::ACID_DRIVE, controls::ACID_DRIVE_DEFAULT);
        let scene_drive = (self.feedback[0] - 0.5) * 0.23 + self.motion * 0.11;
        self.drive += ((drive + scene_drive * 4.0 * drive * (1.0 - drive)).clamp(0.0, 1.0) - self.drive) * amount;
        self.warmth += (color - self.warmth) * amount;
        self.fog += (haze - self.fog) * amount;
        self.space += ((room + self.feedback[1] * 0.23) - self.space) * amount;
        self.phase = ((self.position * 4) % (3 * u64::from(self.rate))) as f32 / (3.0 * rate);
        self.lfo = 0.5 + 0.5 * (self.phase * TAU).sin();

        self.lead.advance(rate, self.glide, self.note_smoothing, self.decay);
        let duty = 0.88 - self.motion * 0.52;
        let chop = self.controls.get(controls::ACID_CHOP, 0.75);
        let gate = 1.0 - (self.motion * 1.7).min(1.0) * chop * ((step - duty) * 25.0).clamp(0.0, 1.0);
        self.chop += (gate - self.chop) * self.note_smoothing;
        let duck = (0.26 + beat * 4.7).min(1.0);
        let [acid_l, acid_r, acid_send] = self.acid_sample(beat, rate);
        let lead_main = self.waves.sample(self.lead.phase, 0.79);
        let lead_detune = self.waves.sample(self.lead.detune, self.scan * 0.7);
        let lead_level = self.lead.envelope * self.chop * duck * 0.16;
        let lead_l = (lead_main * 0.43 + lead_detune * 0.57) * lead_level;
        let lead_r = (lead_main * 0.7 + lead_detune * 0.3) * lead_level;
        let [wet_l, wet_r] = self.reverb.sample(
            lead_l + acid_send, lead_r + acid_send, self.space,
        );
        let kick_tail = if matches!(self.kick_variant, KickVariant::Tight) {
            (1.0 - self.kick.age as f32 / (0.22 * rate)).clamp(0.0, 1.0)
        } else { 1.0 };
        let level = self.controls.get(controls::KICK, KICK_LEVEL) / 0.68;
        let kick = (self.kick.sample(self.rate) * kick_tail + self.kick_attack.sample()) * level;
        let clap = self.clap.sample(self.rate) * self.controls.get(controls::CLAP, 0.60) / 0.60;
        let hats = self.controls.get(controls::HATS, HAT_LEVEL) / 0.68;
        let closed = self.closed_hat.sample(self.rate) * hats;
        let open = self.open_hat.sample(self.rate) * hats;
        let hat_stereo = [0.85 * closed + 0.55 * open, 0.50 * closed + 0.92 * open];
        // The return breathes with the scan without modulating the dry drums.
        let grit_level = self.controls.get(controls::GRIT, controls::GRIT_DEFAULT);
        let grit_level = grit_level * (0.87 + 0.13 * self.lfo);
        let [grit_l, grit_r] = self.grit.sample([acid_l, acid_r], hat_stereo, duck, self.drive, grit_level, self.motion);
        let [low_l, low_r] = self.low_mid.sample(self.motion);
        let low_level = self.controls.get(controls::LOW_MIDS, controls::LOW_MIDS_DEFAULT);
        let center = kick + clap;
        let left = limiter(center + acid_l + lead_l + hat_stereo[0] + grit_l + wet_l + low_l * low_level);
        let right = limiter(center + acid_r + lead_r + hat_stereo[1] + grit_r + wet_r + low_r * low_level);
        let level = (left.abs().max(right.abs()) * 2.75).min(1.0);
        let response = if level > self.envelope { 0.014 } else { 0.00055 };
        self.envelope += (level - self.envelope) * response;
        self.position += 1;
        [left, right]
    }

    fn acid_sample(&mut self, beat: f32, rate: f32) -> [f32; 3] {
        #[cfg(target_arch = "wasm32")]
        if let Some(live) = &mut self.live_acid {
            if self.position % u64::from((self.rate / 500).max(1)) == 0 {
                // Two-bar breakpoints from the audition, with the last point returning to the first.
                let phase = (self.position % (32 * u64::from(self.rate))) as f32 / (4.0 * rate);
                let slot = (phase as usize).min(7);
                let blend = (phase - slot as f32).clamp(0.0, 1.0);
                let blend = blend * blend * (3.0 - 2.0 * blend);
                let along = |values: [f32; 9]| values[slot] + blend * (values[slot + 1] - values[slot]);
                let cutoff = along([245.0, 290.0, 390.0, 630.0, 340.0, 290.0, 640.0, 450.0, 245.0]);
                let resonance = along([55.0, 62.0, 68.0, 83.0, 71.0, 68.0, 86.0, 74.0, 55.0]);
                let shape = along([0.17, 0.14, 0.10, 0.08, 0.24, 0.58, 0.24, 0.10, 0.17]);
                let tone = self.controls.get(controls::CUTOFF, 0.43) - 0.36;
                let peak = self.controls.get(controls::RESONANCE, 0.65) - 0.55;
                let env = self.controls.get(controls::COLOR, 0.54) - 0.54;
                let decay = self.controls.get(controls::DECAY, 0.42) - 0.42;
                let accent = self.controls.get(controls::ACCENT, 0.66) - 0.66;
                let mood_tone = match self.mood { Mood::Mist => 0.0, Mood::Bloom => 125.0, Mood::Rain => -65.0 };
                let cutoff = (cutoff * 2.0_f32.powf(3.0 * tone) + mood_tone + self.motion * 230.0).clamp(65.0, 2600.0);
                let resonance = (resonance + 64.0 * peak + self.motion * 9.0).clamp(8.0, 96.0);
                live.voice.parameters(cutoff, resonance, shape, (38.0 + 13.0 * blend + 74.0 * env).clamp(0.0, 100.0),
                    (365.0 + 650.0 * decay).clamp(75.0, 1050.0), (68.0 + 92.0 * accent).clamp(0.0, 100.0));
                self.resonance = resonance / 100.0;
                self.scan = shape;
                live.throw_gain = along([0.32, 0.27, 0.32, 0.38, 1.02, 0.31, 0.46, 0.59, 0.32]);
            }
            let send = live.throw_gain * self.controls.get(controls::ACID_ECHO, ECHO_LEVEL) / 0.70;
            let voice = live.voice.sample(self.position);
            let [left, right] = live.echo.sample(voice, self.chop, beat, send, self.drive);
            return [left, right, (left + right) * 0.045];
        }
        let tone = match self.mood { Mood::Mist => 0.34, Mood::Bloom => 0.61, Mood::Rain => 0.23 };
        self.scan += ((tone + (self.feedback[2] - 0.35) * 0.40).clamp(0.12, 0.88) - self.scan) * self.smoothing;
        let natural_resonance = 0.48 + self.motion * 0.24 + self.feedback[0] * 0.19;
        let resonance = self.controls.get(controls::RESONANCE, natural_resonance).clamp(0.08, 0.90);
        self.resonance += (resonance - self.resonance) * self.smoothing;
        let decay_control = self.controls.get(controls::DECAY, 0.42);
        let decay = 1.0 - (1.0 - self.decay) * 0.84 / (0.42 + decay_control);
        self.acid.advance(rate, self.glide, self.note_smoothing, decay);
        if self.position % 32 == 0 {
            let accent = ((self.acid.accent - 0.60) * 4.0).clamp(0.0, 1.0);
            let cutoff = 150.0 + 850.0 * self.controls.get(controls::CUTOFF, self.scan)
                + 190.0 * self.lfo + self.motion * 530.0
                + self.acid.filter_env * (520.0 + 960.0 * accent
                    * self.controls.get(controls::ACCENT, 0.66) / 0.66)
                    * self.controls.get(controls::COLOR, 0.54) / 0.54;
            self.filter.tune(cutoff, rate);
        }
        let oscillator = self.waves.sample(self.acid.phase, self.scan);
        let acid = self.filter.sample((oscillator * 1.65).tanh(), self.resonance);
        let dry = (acid * (0.89 + 1.31 * self.drive)).tanh() * self.acid.envelope
            * (0.26 + beat * 4.7).min(1.0) * self.chop * 0.43;
        [dry, dry, dry * 0.33]
    }

    pub fn telemetry(&self, mood: Mood, section: u32) -> [f32; 10] {
        [self.lfo, self.envelope, self.warmth, self.fog, self.phase, mood as u32 as f32,
            section as f32, self.resonance, self.space, self.scan]
    }
}
