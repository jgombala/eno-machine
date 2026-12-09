# Red Desert Relay input fixture

The fixture uses source bars 8–15 from Obliq’s existing composer, starting with the Development section. The selected seed is `0x52445231`, with Rain mood and zero scene motion. The export retains the composer’s 17 lead events, pitches, velocities and gate lengths. It maps their positions from the stock 96 BPM beat grid to 132 BPM in 4/4. The existing kick and hat voices render all 41 percussion events from the same source bars. [Composer](../../packages/oblique-engine/src/score.rs#L121) · [Rack](../../packages/oblique-engine/src/rack.rs#L268)

| File | Content |
| --- | --- |
| `relay_motif.mid` | Format 0 MIDI, 2,500 ticks per quarter note, 132 BPM, 17 lead notes. |
| `relay_notes.json` | The same motif as canonical 48 kHz frame events, including gate durations, velocity and pitch. |
| `relay_drums.wav` | Stereo signed 16-bit PCM, 48 kHz, exactly 698,182 frames. Unprocessed rack output peaked at −22.3 dBFS and measured −41.6 dBFS RMS over the whole eight bars. |

Rebuild the fixture from the repository root using the existing workspace toolchain:

```sh
fixture_dir=_docs/obliq_magenta_spike
CARGO_HOME="$PWD/.cache/obliq-toolchain/cargo" \
RUSTUP_HOME="$PWD/.cache/obliq-toolchain/rustup" \
  .cache/obliq-toolchain/cargo/bin/rustc \
  --edition 2021 -O "$fixture_dir/export_relay.rs" -o "$fixture_dir/.export-relay"
"$fixture_dir/.export-relay" "$fixture_dir"
```

The fixture parser verified all MIDI note onsets and offsets against the JSON trace within one canonical sample. FFprobe confirmed the percussion file’s channel count, sample rate and duration.
