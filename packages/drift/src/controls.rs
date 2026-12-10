pub const CUTOFF: usize = 0;
pub const RESONANCE: usize = 1;
pub const COLOR: usize = 2;
pub const DECAY: usize = 3;
pub const ACCENT: usize = 4;
pub const KICK: usize = 5;
pub const CLAP: usize = 6;
pub const HATS: usize = 7;
pub const KIT: usize = 8;
pub const ACID_CHOP: usize = 9;
pub const ACID_ECHO: usize = 10;
pub const LOW_MIDS: usize = 11;
pub const ACID_DRIVE: usize = 12;
pub const GRIT: usize = 13;
pub const LOW_MIDS_DEFAULT: f32 = 0.90;
pub const ACID_DRIVE_DEFAULT: f32 = 0.63;
pub const GRIT_DEFAULT: f32 = 0.83;

#[derive(Clone, Copy)]
struct Control {
    current: f32,
    target: f32,
    active: bool,
}

pub(crate) struct Controls {
    values: [Control; GRIT + 1],
    smoothing: f32,
}

impl Controls {
    pub fn new(rate: u32, defaults: [f32; KIT]) -> Self {
        Self {
            values: std::array::from_fn(|id| {
                let value = match id {
                    ACID_CHOP => 0.75,
                    ACID_ECHO => 0.70,
                    LOW_MIDS => LOW_MIDS_DEFAULT,
                    ACID_DRIVE => ACID_DRIVE_DEFAULT,
                    GRIT => GRIT_DEFAULT,
                    _ => defaults.get(id).copied().unwrap_or(0.0),
                };
                Control { current: value, target: value, active: false }
            }),
            smoothing: 1.0 - (-1.0 / (0.026 * rate as f32)).exp(),
        }
    }

    pub fn set(&mut self, id: usize, value: f32) {
        if let Some(control) = self.values.get_mut(id) {
            control.target = value;
            control.active = true;
        }
    }

    pub fn advance(&mut self) {
        for control in &mut self.values {
            control.current += (control.target - control.current) * self.smoothing;
        }
    }

    pub fn get(&self, id: usize, default: f32) -> f32 {
        let control = &self.values[id];
        if control.active { control.current } else { default }
    }
}
