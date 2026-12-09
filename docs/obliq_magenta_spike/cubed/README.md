# Red Desert Relay · Cubed headless spike

The isolated headless project uses openDAW SDK 0.0.192 and its WASM engine
with the built-in Cubed instrument. The Open303 track is the original
production audition. Both A/B clips use the same 32-second, 120 BPM score,
recorded Fischer TR-808 arrangement, and downstream processing. The Cubed mix
uses its own oscillator, envelope, filter mapping, and corresponding cutoff
automation. Both clips measure −16.00 LUFS. The Open303 clip peaks at
−2.42 dBTP and the Cubed clip at −2.11 dBTP.

- A · Open303 ([private artifact](../../obliq_backup_and_cache.md#media-backup), `A_open303.wav`) · B · Cubed ([private artifact](../../obliq_backup_and_cache.md#media-backup), `B_cubed.wav`)
- Original performance MIDI ([private artifact](../../obliq_backup_and_cache.md#media-backup), `open303_performance.mid`) · Measured results ([private artifact](../../obliq_backup_and_cache.md#media-backup), `metrics.json`)
- [Cubed manual](https://opendaw.studio/manuals/devices/instruments/cubed)

## What was verified

- 118 note-ons, 48 accent velocities, and 29 overlaps reached the headless graph.
  The MIDI export retains the original frame positions. The openDAW project maps
  them to its 960 PPQ grid with at most 12 frames of rounding at 48 kHz. All 29
  overlaps survive.
- In an isolated diagnostic, the accent lifted the note attack by 1.11 dB.
  The overlap glided through about 136, 156, and 171 Hz at successive windows
  after the transition, while a fresh attack was already around 175 Hz.
- A 256-point cutoff lane changed the offline output. Holding cutoff fixed
  provides the comparison. The 850–2,600 Hz energy relative to 70–350 Hz
  increased by 2.41 dB over the tested 12–15 second window.
- During real-time headless Chromium playback, setting cutoff from 0.19 to
  0.82 through the project parameter changed the measured high-to-low energy
  ratio by 4.83 dB while the transport continued. A scheduled ramp between those
  values changed the same ratio by 6.97 dB in a separate playback test.
- The recorded 808 bus played as a Tape track in headless openDAW. Subtracting
  the isolated Cubed print from the combined print recovered that bus with
  correlation above 0.999. The A/B uses the same external mixer and 808 bus
  to hold gain staging, plate and delay processing constant between players.

This is a Red Desert Relay laboratory test. The live room uses its existing
rack. The Moss Creek openDAW spike and release decision are separate.

## Reproduce

Use the [official headless template](https://github.com/andremichelle/opendaw-headless)
in `.cache/relay-cubed`, commit `d5bce5e0865c8afe49d5f55b45df960bd47caf53`.
Pin `@opendaw/studio-sdk@0.0.192`. Use the template's WASM asset middleware
and build step. In the test copy, omit the TLS certificate block from its
Vite config and point the HTML module at `/src/spike.ts`. The runner serves
the build on loopback with the required cross-origin isolation headers.
The production audition's TR-808 assets and cached EMT 140 response are
used by the comparison mixer.

```sh
python docs/obliq_magenta_spike/cubed/compare.py fixture .cache/relay-cubed/public
cp docs/obliq_magenta_spike/cubed/spike.ts .cache/relay-cubed/src/spike.ts
npm --prefix .cache/relay-cubed run build
node docs/obliq_magenta_spike/cubed/run-headless.mjs
python docs/obliq_magenta_spike/cubed/verify.py .cache/relay-cubed
python docs/obliq_magenta_spike/cubed/compare.py mixdown .cache/relay-cubed/captures/cubed-automated.f32
```
