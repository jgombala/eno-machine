use std::f32::consts::{SQRT_2, TAU};

struct Filter {
    b: [f32; 3],
    a: [f32; 2],
    state: [f32; 2],
}

impl Filter {
    fn new(rate: u32, hz: f32, high_pass: bool) -> Self {
        let (sin, cos) = (TAU * hz.min(rate as f32 * 0.45) / rate as f32).sin_cos();
        let alpha = sin / SQRT_2;
        let scale = 1.0 / (1.0 + alpha);
        let (outer, middle) = if high_pass {
            ((1.0 + cos) * 0.5, -(1.0 + cos))
        } else {
            ((1.0 - cos) * 0.5, 1.0 - cos)
        };
        Self {
            b: [outer * scale, middle * scale, outer * scale],
            a: [-2.0 * cos * scale, (1.0 - alpha) * scale],
            state: [0.0; 2],
        }
    }

    fn sample(&mut self, input: f32) -> f32 {
        let output = input * self.b[0] + self.state[0];
        self.state[0] = input * self.b[1] - output * self.a[0] + self.state[1];
        self.state[1] = input * self.b[2] - output * self.a[1];
        output
    }
}

struct BandPass {
    high: Filter,
    low: Filter,
}

impl BandPass {
    fn new(rate: u32, low: f32, high: f32) -> Self {
        Self {
            high: Filter::new(rate, low, true),
            low: Filter::new(rate, high, false),
        }
    }

    fn sample(&mut self, input: f32) -> f32 {
        self.low.sample(self.high.sample(input))
    }
}

fn next_noise(seed: &mut u32) -> f32 {
    *seed ^= *seed << 13;
    *seed ^= *seed >> 17;
    *seed ^= *seed << 5;
    (*seed >> 8) as f32 / 8_388_608.0 - 1.0
}

/// Short, band-limited beater noise adds definition to the recorded 808's attack.
pub(crate) struct KickAttack {
    band: BandPass,
    seed: u32,
    envelope: f32,
    decay: f32,
}

impl KickAttack {
    pub(crate) fn new(seed: u32, rate: u32) -> Self {
        Self {
            band: BandPass::new(rate, 2_400.0, 8_400.0),
            seed: (seed ^ 0x15c7_4229).max(1),
            envelope: 0.0,
            decay: (-1.0 / (0.008 * rate as f32)).exp(),
        }
    }

    pub(crate) fn trigger(&mut self, gain: f32) {
        self.envelope = gain;
    }

    pub(crate) fn sample(&mut self) -> f32 {
        if self.envelope < 0.00001 {
            return 0.0;
        }
        let value = self.band.sample(next_noise(&mut self.seed)) * self.envelope;
        self.envelope *= self.decay;
        value
    }
}

/// Parallel texture fed by the active acid voice and metallic percussion.
pub(crate) struct GritBus {
    color: [BandPass; 2],
    return_filter: [BandPass; 2],
    noise: [BandPass; 2],
    envelope: f32,
    attack: f32,
    release: f32,
    seed: u32,
}

impl GritBus {
    pub(crate) fn new(seed: u32, rate: u32) -> Self {
        let response = |time: f32| 1.0 - (-1.0 / (time * rate as f32)).exp();
        Self {
            color: [BandPass::new(rate, 420.0, 4_900.0), BandPass::new(rate, 490.0, 5_300.0)],
            return_filter: [BandPass::new(rate, 520.0, 7_600.0), BandPass::new(rate, 560.0, 8_700.0)],
            noise: [BandPass::new(rate, 1_050.0, 7_900.0), BandPass::new(rate, 1_400.0, 8_900.0)],
            envelope: 0.0, attack: response(0.005), release: response(0.145),
            seed: (seed ^ 0xb2d0_39e1).max(1),
        }
    }

    pub(crate) fn sample(&mut self, acid: [f32; 2], hats: [f32; 2], duck: f32, drive: f32, amount: f32, motion: f32) -> [f32; 2] {
        let source = [acid[0] * 0.82 + hats[0] * 0.50, acid[1] * 0.82 + hats[1] * 0.50];
        let band: [f32; 2] = std::array::from_fn(|side| self.color[side].sample(source[side]));
        let activity = ((band[0].abs() + band[1].abs()) * 3.8).min(1.0);
        let response = if activity > self.envelope { self.attack } else { self.release };
        self.envelope += (activity - self.envelope) * response;
        let gain = 2.3 + drive * 7.8;
        let bias = 0.12 + motion * 0.09;
        let noise_gain = self.envelope * (0.26 + motion * 0.19);
        let grit: [f32; 2] = std::array::from_fn(|side| {
            let grain = next_noise(&mut self.seed);
            let texture = self.noise[side].sample(grain) * noise_gain;
            // The high-passed drive return adds harmonics without saturating the kick or sub.
            let saturated = ((band[side] * gain + bias).tanh() - bias.tanh()) / gain.sqrt();
            self.return_filter[side].sample(saturated * 0.69 + texture) * amount * duck
        });
        let mid = (grit[0] + grit[1]) * 0.5;
        grit.map(|side| mid + (side - mid) * 0.70)
    }
}

#[cfg(any(target_arch = "wasm32", test))]
pub(crate) struct AcidEcho {
    cut_sub: Filter,
    round_top: Filter,
    body: BandPass,
    edge: BandPass,
    send: BandPass,
    taps: [(usize, [f32; 2]); 4],
    delay: Box<[f32]>,
    write: usize,
}

#[cfg(any(target_arch = "wasm32", test))]
impl AcidEcho {
    pub(crate) fn new(rate: u32) -> Self {
        // Match the audition's tap times in seconds at 120 BPM.
        let tap = |seconds: f32, left, right| ((seconds * rate as f32).round() as usize, [left, right]);
        let taps = [
            tap(0.1875, 0.80, 0.19),
            tap(0.3125, 0.14, 0.65),
            tap(0.375, 0.25, 0.09),
            tap(0.625, 0.04, 0.23),
        ];
        Self {
            cut_sub: Filter::new(rate, 55.0, true),
            round_top: Filter::new(rate, 6_600.0, false),
            body: BandPass::new(rate, 170.0, 1_150.0),
            edge: BandPass::new(rate, 620.0, 5_500.0),
            send: BandPass::new(rate, 460.0, 3_800.0),
            taps,
            delay: vec![0.0; taps[3].0 + 1].into_boxed_slice(),
            write: 0,
        }
    }

    pub(crate) fn sample(&mut self, voice: f32, gate: f32, beat: f32, throw_gain: f32, drive: f32) -> [f32; 2] {
        // The audition's 55 Hz high-passed Open303 stem measured 0.528 at p99.5.
        let acid = self.cut_sub.sample(voice) * 1.89;
        let tone = self.round_top.sample((acid * (0.88 + 1.50 * drive)).tanh() * 0.66 + 0.34 * acid);
        let edge = self.edge.sample((acid * (1.4 + 3.25 * drive)).tanh());
        let body = self.body.sample((acid * (1.1 + 1.8 * drive)).tanh());
        // The quarter-note duck and scene gate affect the synth and new sends only.
        let duck = 1.0 - 0.55 * (-beat / 0.13).exp();
        let dry = (tone * 0.37 + edge * 0.40) * duck * gate;
        self.delay[self.write] = self.send.sample(dry) * throw_gain;

        // Keep the acid's center audible between hits. Leave the bright delay send unchanged.
        let mut stereo = [dry + body * 0.25 * (0.72 + 0.28 * duck) * gate; 2];
        for (offset, gains) in self.taps {
            let read = if self.write >= offset {
                self.write - offset
            } else {
                self.delay.len() + self.write - offset
            };
            let delayed = self.delay[read];
            stereo[0] += delayed * gains[0];
            stereo[1] += delayed * gains[1];
        }
        self.write += 1;
        if self.write == self.delay.len() {
            self.write = 0;
        }
        stereo
    }
}

#[cfg(test)]
mod tests {
    use super::AcidEcho;

    #[test]
    fn throws_start_on_the_expected_frames_and_ring_through_a_closed_gate() {
        for rate in [44_100, 48_000] {
            let mut effect = AcidEcho::new(rate);
            let first = (rate as f32 * 0.1875).round() as usize;
            let second = (rate as f32 * 0.3125).round() as usize;
            let [left, right] = effect.sample(0.1, 1.0, 0.5, 1.0, 0.58);
            assert!(left > 0.0);
            assert_eq!(left, right);
            for _ in 1..first {
                assert_eq!(effect.sample(0.0, 0.0, 0.5, 1.0, 0.58), [0.0; 2]);
            }
            let [left, right] = effect.sample(0.0, 0.0, 0.5, 1.0, 0.58);
            assert!(left > right && right > 0.0);
            for _ in first + 1..second {
                effect.sample(0.0, 0.0, 0.5, 1.0, 0.58);
            }
            let [left, right] = effect.sample(0.0, 0.0, 0.5, 1.0, 0.58);
            assert!(right > left && left > 0.0);
        }
    }
}
