# Oblique Web

## Play Moss Creek

Install Rust 1.93.0 with the `wasm32-unknown-unknown` target and WASI SDK 29.0. Set
`WASI_SDK_PATH` to the SDK directory if it lives outside the local build cache.
From the repository root, run

```sh
npm run dev:room -w @eno-machine/oblique-web
```

Open [Moss Creek](http://localhost:4173/#/rooms/moss-creek) and select **Enter room**. Try **Cold rain** or **Canopy light** and apply the preview. The room runs from static files and its generated WASM asset. The gallery and older demo routes still use the separate Express API.

Run `npm test -w @eno-machine/oblique-web` for browser-adapter unit tests and `cargo test --manifest-path packages/oblique-engine/Cargo.toml` for the original composer and rack tests.

With Node 22+ and Chrome available, run `npm run test:room:browser -w @eno-machine/oblique-web` to check audible audio buffers, a phrase-aligned morph, pause/resume, and cleanup in WebGL2 and reduced-motion Canvas 2D. Set `OBLIQ_CHROME_BINARY` if Chrome is outside its usual location.

## Room prototype

This package will host the creator-facing web experience:
- login
- room dashboard
- room view
- collaboration surfaces
- prompt-evolution controls

It should depend on `@eno-machine/oblique-contracts` and communicate with `@eno-machine/oblique-api`.

## Play Red Desert Relay

Open [Red Desert Relay](http://localhost:4173/#/rooms/red-desert-relay) on the same
server and select **Enter room**. **Glass Chamber** plays a 24-bar, 95 BPM
arrangement with native openDAW instruments and effects. The room dev server
sets the cross-origin isolation headers openDAW needs.

Use **Drone**, **Reverb**, and **Overdrive** to change the running rack. The
preloaded step editor toggles sub impacts and electrical strikes in the selected
bar. Edits affect the next occurrence of the step and last for the room session.
The transport loops through the same effects graph, so the reverb and delay
tails carry across the bar-24 boundary.

The [Glass Chamber YAML](opendaw/glass-chamber.yaml) records the production
workflow, instruments, effects, live knob ranges, and arrangement. The live
rack reads this file at build time. Run
`npm run build:glass-chamber -w @eno-machine/oblique-web` after editing it.
Run `node packages/oblique-web/scripts/smoke-room.mjs --glass` to exercise the
live controls, pattern editor, and audio through a complete loop in Chrome.

### Intercom rack

Open the [Intercom rack](http://localhost:4173/#/rooms/red-desert-relay/intercom)
from Relay to play the 120 BPM acid arrangement. It generates each
phrase with Open303 and the existing Fischer 808 one-shots. Its original score
uses a repeated root, seeded pitch choices, accents, and slides. Filter and
waveform changes develop over 16 bars. Cutoff, resonance, envelope, decay,
accent, Drive, Grit, and stereo echo all affect the live signal.
The 808 plays at 120 BPM. Use **Kick A/B** to switch from the original Fischer
recording to the matched long-drop kick at the next bar. Groove, Open303 and room
controls continue through the switch.

**Motion → Synth gates** lets measured scene motion chop the acid and upper voice, while **Motion → Gate** in
the texture group sets the metallic layer's response. **Stereo echo** sets the
acid's filtered throws. **Drive** adjusts the acid's saturation. **Grit** blends
in a band-limited return fed by the acid and hats, with a short noise envelope
that carries between hits. Scene motion shapes the drive and the return, while
the dry kick and clap stay on their existing timing. Try **more grit and less
acid echo** in the morph prompt. The Intercom reference WAV and reconstructed
tracks are Listening Lab material. The room itself loads the instrument DSP and
plays its own score. Existing delay tails ring out through the gates.

When the private stock-rack spike is present in `_docs/obliq_magenta_spike/shared-rack`,
its `README.md` has the optional Cubed and recorded Fischer 808 build steps.
`dev:room` serves those experimental assets from the local build cache for the
optional Cubed smoke test. The Intercom player normally displays **Open303**. It
displays **Native** if the Open303 asset is unavailable.

After building, run `node packages/oblique-web/scripts/verify-open303.mjs` to
check changes to the actual WASM signal from motion, cutoff, echo, Drive, and
Grit against the same 120 BPM score. The Open303 license and notices travel
with the compiled asset.

The [Listening Lab](http://localhost:4173/listening-lab/) compares the two kick
variants against the same eight seconds of playback and puts existing local reference
clips beside Obliq auditions. `dev:room` renders the A/B and serves only the named
media items over loopback. Put original references in
`_docs/obliq_magenta_spike/references/` and restore the private bounces as
described in the [Obliq backup and cache notes](../../docs/obliq_backup_and_cache.md).

The [live Intercom A/B](http://127.0.0.1:4175/listening-lab/?compare=intercom-live&view=mel)
pairs the original Intercom excerpt with eight seconds captured from Relay's
browser output at its default settings. Run `node packages/oblique-web/scripts/smoke-room.mjs --capture-relay`
after `build:room` to capture the 48 kHz stereo PCM in `.cache/obliq-smoke/`.
The Listening Lab file applies a single loudness-matching gain to those samples.

**Acid drive** compares the Open303 baseline with saturation on the synth.
**Filter envelope** compares that driven tone with a version whose accents open
the filter farther and decay faster. **Hat build** compares the existing hats
with a sparse opening and brighter offbeats from the third bar. The auditions
use the same 120 BPM kick and loudness-matched excerpts. They play the local bounces from
`_docs/obliq_magenta_spike/metro-tone`.
