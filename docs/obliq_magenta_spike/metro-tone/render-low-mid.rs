#[path = "../../../packages/oblique-engine/src/relay_low_mid.rs"]
mod relay_low_mid;

use relay_low_mid::LowMidLayer;
use std::io::{self, Write};

const RATE: usize = 48_000;
const PHRASE: [(usize, u8); 5] = [
    (0, 53), (132_000, 60), (192_000, 53), (288_000, 51), (336_000, 53),
];

fn main() -> io::Result<()> {
    let mut layer = LowMidLayer::new(RATE as u32);
    let mut next = 0;
    let mut output = io::BufWriter::new(io::stdout().lock());
    for frame in 0..8 * RATE {
        if frame % (RATE / 2) == 0 {
            layer.kick();
        }
        if let Some(&(at, pitch)) = PHRASE.get(next) {
            if frame == at {
                layer.note(pitch);
                next += 1;
            }
        }
        for value in layer.sample(0.25) {
            output.write_all(&(value * 0.65).to_le_bytes())?;
        }
    }
    output.flush()
}
