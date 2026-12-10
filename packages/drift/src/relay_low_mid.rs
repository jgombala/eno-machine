use std::f32::consts::TAU;

/// A held low-mid voice with a short stereo return. Both paths follow the same kick envelope.
pub(crate) struct LowMidLayer {
    rate: f32,
    frequency: f32,
    target: f32,
    pitch_slew: f32,
    phase: f32,
    lfo: f32,
    duck: f32,
    duck_attack: f32,
    since_kick: u32,
    delay: Box<[f32]>,
    taps: [usize; 2],
    cursor: usize,
}

impl LowMidLayer {
    pub(crate) fn new(rate: u32) -> Self {
        let rate = rate as f32;
        let taps = [(rate * 0.059).round() as usize, (rate * 0.091).round() as usize];
        let frequency = Self::frequency(51);
        Self {
            rate,
            frequency,
            target: frequency,
            pitch_slew: 1.0 - (-1.0 / (rate * 0.14)).exp(),
            phase: 0.0,
            lfo: 0.0,
            duck: 0.06,
            duck_attack: 1.0 - (-1.0 / (rate * 0.0015)).exp(),
            since_kick: 0,
            delay: vec![0.0; 1 + taps[1]].into_boxed_slice(),
            taps,
            cursor: 0,
        }
    }

    fn frequency(midi: u8) -> f32 {
        440.0 * 2.0_f32.powf((f32::from(midi.clamp(45, 63)) - 69.0) / 12.0)
    }

    pub(crate) fn note(&mut self, midi: u8) {
        self.target = Self::frequency(midi);
    }

    pub(crate) fn kick(&mut self) {
        self.since_kick = 0;
    }

    pub(crate) fn sample(&mut self, motion: f32) -> [f32; 2] {
        self.frequency += (self.target - self.frequency) * self.pitch_slew;
        self.phase = (self.phase + self.frequency / self.rate).fract();
        self.lfo = (self.lfo + 0.37 / self.rate).fract();
        let drift = (self.lfo * TAU).sin();
        let motion = motion.clamp(0.0, 1.0);
        let theta = self.phase * TAU;
        // A restrained fundamental leaves room for the bass. The next partials fill the low mids.
        let voice = 0.023 * theta.sin()
            + (0.075 + 0.008 * drift) * (2.0 * theta + 0.08 * drift).sin()
            + (0.036 + 0.016 * motion) * (3.0 * theta - 0.13 * drift).sin();

        let elapsed = self.since_kick as f32 / self.rate;
        let rise = ((elapsed - 0.033) / 0.135).clamp(0.0, 1.0);
        let swell = rise * rise * (3.0 - 2.0 * rise);
        // Close gently before the next 120 BPM kick. Restart from any actual kick event.
        let pre_kick = (1.0 - (elapsed - 0.485) / 0.015).clamp(0.0, 1.0);
        let gain = 0.06 + 0.94 * swell * pre_kick;
        self.duck += (gain - self.duck) * self.duck_attack;
        self.since_kick = self.since_kick.saturating_add(1);

        let delayed = self.taps.map(|offset| {
            self.delay[(self.cursor + self.delay.len() - offset) % self.delay.len()]
        });
        self.delay[self.cursor] = voice;
        self.cursor = (self.cursor + 1) % self.delay.len();
        let wet = 0.14 + 0.06 * motion;
        [
            (voice + delayed[0] * wet) * self.duck,
            (voice + delayed[1] * wet) * self.duck,
        ]
    }
}

#[cfg(test)]
mod tests {
    use super::LowMidLayer;

    fn rms(frames: &[[f32; 2]]) -> f32 {
        (frames.iter().map(|frame| (frame[0].powi(2) + frame[1].powi(2)) * 0.5).sum::<f32>()
            / frames.len() as f32).sqrt()
    }

    #[test]
    fn layer_swells_into_the_gap_and_makes_room_for_the_next_kick() {
        let rate = 48_000;
        let mut voice = LowMidLayer::new(rate);
        let mut repeat = LowMidLayer::new(rate);
        let mut frames = Vec::new();
        for frame in 0..rate {
            if frame % (rate / 2) == 0 {
                voice.kick();
                repeat.kick();
            }
            let output = voice.sample(0.25);
            assert_eq!(output, repeat.sample(0.25));
            assert!(output.iter().all(|&sample| sample.abs() < 0.14));
            frames.push(output);
        }
        assert!(rms(&frames[7_000..20_000]) > rms(&frames[0..1_440]) * 9.0);
        assert!(rms(&frames[23_800..24_800]) < rms(&frames[7_000..20_000]) * 0.4);
        assert!((0.04..0.07).contains(&rms(&frames)));
    }
}
