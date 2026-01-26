# Drift Role & Output Sinks

## Formal Definition (Drift)
Drift is the **headless performance core** that converts generative pattern notation into **time‑accurate musical events**. It parses patterns, resolves transformations, maintains the global clock, and emits scheduled event streams (pitch, velocity, duration, control params) to **explicit output sinks** (OSC today; MIDI or other DSP backends later). Drift is the **conductor + dispatcher**, not the synth.

## Pipeline Context
**Oblique → Drift → Synth/Engine → Audio → Stream**

- **Oblique**: generates notation / Drift JSON.
- **Drift**: parses + schedules events.
- **Synth/Engine**: renders audio (SuperDirt today; potential MIDI/FluidSynth later).

## Output Sinks (OSC vs MIDI)
### Current state
- Drift only has an **OSC sink** (SuperDirt).
- All events are routed to SuperDirt.

### Future (multi‑sink)
- Drift should **not broadcast** to all sinks by default.
- Routing should be **explicit** per layer or per config, e.g.:
  - `meta.outputs.default = "osc"`
  - `layer.params.sink = "midi"`

This avoids ambiguity and preserves tight timing.

## GM Packs + gmMap
- `gmPack` is loaded **before** compilation during `/morph`.
- `gmMap` is **explicit**: only mapped instrument names are rewritten.
- No silent fallbacks.

