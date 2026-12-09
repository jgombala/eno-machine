pub const BAR_MS: u64 = 2_500;
pub const BARS_PER_PHRASE: u64 = 4;
const MAX_EVENTS: usize = 32;
pub const RELAY_BAR_MS: u64 = 2_000;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
#[repr(u32)]
pub enum Mood {
    #[default]
    Mist,
    Bloom,
    Rain,
}

impl TryFrom<u32> for Mood {
    type Error = ();

    fn try_from(id: u32) -> Result<Self, Self::Error> {
        match id {
            0 => Ok(Self::Mist),
            1 => Ok(Self::Bloom),
            2 => Ok(Self::Rain),
            _ => Err(()),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum Section {
    Opening,
    Development,
    Break,
    Return,
}

impl Section {
    pub fn for_bar(bar: u64) -> Self {
        match (bar / BARS_PER_PHRASE / 2) % 4 {
            0 => Self::Opening,
            1 => Self::Development,
            2 => Self::Break,
            _ => Self::Return,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
#[repr(u8)]
pub enum Role {
    #[default]
    Pad,
    Lead,
    Bass,
    Kick,
    Hat,
    Clap,
    OpenHat,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Event {
    pub frame: u64,
    pub gate_frames: u32,
    pub note: u8,
    pub velocity: u8,
    pub role: Role,
    pub slide: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Bar {
    events: [Event; MAX_EVENTS],
    count: usize,
}

impl Bar {
    pub fn events(&self) -> &[Event] {
        &self.events[..self.count]
    }

    fn insert(&mut self, event: Event) {
        let mut index = self.count;
        while index > 0 && self.events[index - 1].frame > event.frame {
            self.events[index] = self.events[index - 1];
            index -= 1;
        }
        self.events[index] = event;
        self.count += 1;
    }
}

#[derive(Clone, Copy)]
struct Chord {
    bass: u8,
    tones: [u8; 4],
}

const CHORDS: [Chord; 5] = [
    Chord { bass: 38, tones: [53, 57, 60, 64] }, // Dm9
    Chord { bass: 34, tones: [53, 57, 60, 62] }, // B-flat major ninth
    Chord { bass: 41, tones: [53, 55, 57, 60] }, // F add ninth
    Chord { bass: 36, tones: [52, 55, 57, 62] }, // C sixth / ninth
    Chord { bass: 43, tones: [53, 57, 58, 62] }, // Gm9
];

pub fn frame_at_ms(milliseconds: u64, sample_rate: u32) -> u64 {
    (milliseconds * u64::from(sample_rate) + 500) / 1_000
}

pub fn bar_frame(bar: u64, sample_rate: u32) -> u64 {
    frame_at_ms(bar * BAR_MS, sample_rate)
}

// Each musical decision has its own key, so adding percussion does not change the melody.
pub fn draw(seed: u32, bar: u64, key: u32) -> u32 {
    let mut value = seed
        ^ (bar as u32).wrapping_add(1).wrapping_mul(0x9e37_79b1)
        ^ key.wrapping_add(1).wrapping_mul(0x85eb_ca6b);
    value = (value ^ (value >> 16)).wrapping_mul(0x7feb_352d);
    value = (value ^ (value >> 15)).wrapping_mul(0x846c_a68b);
    value ^ (value >> 16)
}

pub fn compose_bar(seed: u32, bar: u64, mood: Mood, motion: u8, sample_rate: u32) -> Bar {
    let section = Section::for_bar(bar);
    let phrase_bar = (bar % BARS_PER_PHRASE) as usize;
    let phrase = bar / BARS_PER_PHRASE;
    let progression = match (mood, section) {
        (Mood::Rain, Section::Break) => [4, 1, 0, 4],
        (Mood::Rain, _) => [0, 4, 1, 3],
        (Mood::Bloom, Section::Return) => [2, 1, 4, 0],
        (Mood::Bloom, _) => [2, 3, 0, 1],
        (_, Section::Development) => [0, 2, 1, 3],
        (_, Section::Break) => [4, 1, 0, 3],
        (_, Section::Return) => [0, 1, 4, 0],
        _ => [0, 1, 2, 3],
    };
    let chord = CHORDS[progression[phrase_bar]];
    let density = match section {
        Section::Opening => 44,
        Section::Development => 78,
        Section::Break => 15,
        Section::Return => 61,
    };
    let swing = match mood {
        Mood::Mist => 15,
        Mood::Bloom => 9,
        Mood::Rain => 24,
    } + i32::from(motion) * 18 / 255;
    let base_ms = bar * BAR_MS;
    let mut events = Bar::default();
    let mut add = |role, time_ms: u64, note, length_ms, velocity| {
        events.insert(Event {
            role,
            frame: frame_at_ms(base_ms + time_ms, sample_rate),
            gate_frames: frame_at_ms(length_ms, sample_rate) as u32,
            note,
            velocity,
            slide: false,
        });
    };
    let jitter = |time_ms: i32, key| {
        (time_ms + (draw(seed, bar, key) % (2 * swing + 1) as u32) as i32 - swing) as u64
    };

    add(Role::Bass, 0, chord.bass, 670, 84);
    if draw(seed, bar, 10) % 100 < density + 12 {
        let passing = if phrase_bar == 3 && section != Section::Break {
            7
        } else {
            0
        };
        add(Role::Bass, jitter(1_570, 11), chord.bass + passing, 320, 64);
    }

    for (voice, &tone) in chord.tones.iter().enumerate() {
        let velocity = 55 + (draw(seed, bar, voice as u32) % 17) as u8;
        add(Role::Pad, 38 + voice as u64 * 47, tone, 2_070, velocity);
    }

    let last_degree = if draw(seed, 0, 40) % 2 == 0 { 3 } else { 2 };
    let motif = [0, 2, 1, last_degree];
    if phrase_bar % 2 == 0 || section == Section::Return {
        let motif_length = if section == Section::Break { 2 } else { 4 };
        for (position, time) in [465, 940, 1_420, 2_050]
            .into_iter()
            .take(motif_length)
            .enumerate()
        {
            let variation = if phrase % 2 == 1 && phrase_bar > 0 && position > 0 {
                1
            } else {
                0
            };
            let degree = motif[(position + variation) % motif.len()];
            let octave = if mood == Mood::Rain && phrase_bar == 2 { 0 } else { 12 };
            add(
                Role::Lead,
                jitter(time, 21 + position as u32),
                chord.tones[degree] + octave,
                270,
                73 - position as u8 * 7,
            );
        }
    } else if draw(seed, bar, 26) % 100 < density / 2 {
        add(
            Role::Lead,
            jitter(1_250, 27),
            chord.tones[motif[1]] + 12,
            410,
            50,
        );
    }

    if section != Section::Break || phrase_bar == 0 {
        add(Role::Kick, 0, 0, 205, 79);
    }
    if draw(seed, bar, 30) % 100 < density {
        add(Role::Kick, jitter(1_250, 31), 0, 164, 56);
    }
    for step in 0..4 {
        if draw(seed, bar, 50 + step) % 100 < density {
            let time = 312 + step as i32 * 625 + swing;
            add(Role::Hat, jitter(time, 57 + step), 0, 67, 39 + (draw(seed, bar, 62 + step) % 17) as u8);
        }
    }
    events
}

pub fn compose_relay_bar(seed: u32, bar: u64, mood: Mood, sample_rate: u32) -> Bar {
    let base = bar * RELAY_BAR_MS;
    let mut events = Bar::default();
    let mut add = |role, time_ms, note, length_ms, velocity, slide| {
        events.insert(Event {
            role,
            frame: frame_at_ms(base + time_ms, sample_rate),
            gate_frames: frame_at_ms(length_ms, sample_rate) as u32,
            note,
            velocity,
            slide,
        });
    };

    for beat in 0..4 {
        let time = beat * 500;
        add(Role::Kick, time, 0, 440, 112, false);
        add(Role::Hat, time + 125 + beat * 2, 0, 90, 50, false);
        add(Role::OpenHat, time + 250, 0, 120, 62, false);
        if beat % 2 != 0 {
            add(Role::Clap, time + 5, 0, 315, 75, false);
        }
    }

    // Fixed note positions leave holes for the kick. The seed alters pitch and articulation.
    let steps: &[u64] = match Section::for_bar(bar) {
        Section::Opening => &[0, 2, 3, 6, 7, 8, 10, 13, 14, 15],
        Section::Development => &[0, 1, 2, 3, 5, 6, 8, 10, 11, 13, 14, 15],
        Section::Break => &[0, 3, 6, 8, 11, 14],
        Section::Return => &[0, 2, 3, 5, 6, 7, 8, 10, 11, 13, 14, 15],
    };
    let root = 39;
    let degrees = match mood {
        Mood::Mist => [0, 0, 0, 3, 7],
        Mood::Bloom => [0, 0, 0, 5, 7],
        Mood::Rain => [0, 0, 0, 1, 6],
    };
    let phrase = bar / 2;
    let step_time = |step| step * 125 + if step % 2 == 0 { 0 } else { 8 };
    let slides = |from, to| to - from == 1 && draw(seed, phrase, 100 + to as u32) % 4 != 0;
    let mut previous_time = None;
    for (index, &step) in steps.iter().enumerate() {
        let key = step as u32;
        let pick = draw(seed, phrase, 100 + key);
        let note = if step == 0 || step == 8 { root } else { root + degrees[(pick as usize) % degrees.len()] };
        let time = step_time(step);
        let slide = previous_time.is_some_and(|previous| slides(previous, step));
        let articulation = if step % 4 == 2 { 108 } else { 72 + u64::from(pick % 17) };
        let gate = steps.get(index + 1)
            .filter(|&&next| slides(step, next))
            .map_or(articulation, |&next| step_time(next) - time);
        let velocity = if step == 2 || step == 10 || pick % 6 == 0 { 111 } else { 83 };
        add(Role::Bass, time, note, gate, velocity, slide);
        previous_time = Some(step);
    }

    let lead = 51 + degrees[(draw(seed, phrase, 142) as usize) % degrees.len()];
    add(Role::Lead, 389, lead, 219, 84, false);
    if bar % 2 == 1 {
        add(Role::Lead, 1_369, lead + 7, 285, 87, false);
    }
    events
}
