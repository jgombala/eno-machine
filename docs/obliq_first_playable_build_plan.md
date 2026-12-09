# Obliq first playable room

Build plan · December 4, 2026

**First milestone.** Open Moss Creek, press **Enter room**, and hear a piece already composing itself. Stay for ten minutes and hear a motif develop, recede, and return. Ask for a colder or brighter room and hear the next musical phrase take that direction as the scene changes. This milestone ships one scene, one rack, and an original seeded composer.

[World engine blueprint](obliq_world_engine_blueprint.md) · [Pre-build code walkthrough](obliq_codebase_walkthrough.md)

## What we’ll build

| Surface | First room |
| --- | --- |
| **Scene** | Moss Creek, a forest chamber with a fixed initial composition, layered depth, mist, and a panel of reeded glass. The same room has a layered 2D view for devices that miss the 3D performance target. |
| **Score** | A seeded 96 BPM composer develops four-bar phrases through opening, development, break, and return. It writes bass, pad voicings, a motif, and sparse percussion from a curated musical grammar. Phrase memory carries harmony, recent variations, and motif identity forward. A long-running room keeps playing while nobody is typing. |
| **Instrument** | One rack with wavetable pad and lead, bass, percussion, resonant low-pass filter, dotted-quarter LFO, and a bounded stereo reverb. Expose a small set of controls with musical ranges for brightness, space, motion, and groove looseness. |
| **Morph** | Three authored directions for soft mist, warmer canopy light, and cold rain. The text form resolves supported phrases to a direction and previews it. Apply texture changes at a bar boundary and structural musical changes at a phrase boundary. The current motif gives listeners something to recognize through the change. |
| **Audiovisual feedback** | The rack’s phase and envelope signals animate the glass, layered depth, and fog. A fixed 16 × 16 measurement view samples color and motion at 30 Hz, then feeds bounded controls back into the rack. Show the room number, rack, seed, and a small live trace. Reveal applied prompt text in the scene. |

The interactive multiplayer MVP builds on this room. Reuse Jackson’s invite, guest suggestion, and creator approval flows when the second participant joins the same timeline. The fixed spectator camera and external broadcasts are the companion release once shared playback works. Legacy Drift stays as the separate GPL service and SuperDirt path. The proposed new Drift engine is original code in the Obliq product.

## Work order and acceptance

| Step | Work | Acceptance |
| --- | --- | --- |
| **1. Compose a piece** | Set up the original engine package and a headless renderer. Write the score-event tests first. Implement the phrase grammar, deterministic draws keyed by seed and musical position, and sample-frame event positions. Start from a single motif with rules for variation, rest, and return. | A ten-minute seed fixture produces exact note counts, events, and onset frames on repeat. A different seed changes the performance. The form progresses with no prompt. A cold or warm cue changes the next eligible phrase while preserving the current downbeat. |
| **2. Make one rack playable** | Implement the original DSP core, bounded voice pool, wavetable oscillator, low-pass filter, LFO and stereo reverb. Connect it to an AudioWorklet. Keep composition ahead of playback and run the same pinned core in headless tests. | The room starts from a user gesture, produces a clean stereo signal, and can pause and resume. Canonical offline output and control fixtures repeat from the same inputs. A 15-minute reference-browser run records underruns and timing failures. Set a release gate of zero measured underruns on the agreed reference devices. |
| **3. Mount the room** | Put a persistent player in the existing Obliq stage. Reuse Moss Creek’s slug, curated starter concept, and the room-door navigation from the existing prototypes. Add the 3D scene, parallax view, room HUD, and prompt form. | Enter through the normal room UI. Changing view, applying a prompt, or refreshing a status panel leaves playback running. Leaving the room releases audio and GPU resources. The scene stays readable in the lower-cost view and with reduced motion. |
| **4. Close the loop** | Publish the audio modulation bus and sample the fixed room camera. Map red to resonance, blue to reverb mix, luminance to wavetable scan, and motion to the next bar’s seeded microtiming. Smooth and cap each route. Render accepted prompt text at its scheduled cue. | A repeatable color step moves the right control within its bounds. A motion step changes timing offsets while preserving the downbeat and event order. Replaying recorded feedback produces identical event and quantized-control fixtures. Test GPU loss, stale measurements, and feedback on/off during playback. |
| **5. Qualify the playable room** | Run browser smoke coverage, reference-device audio and frame timing, and an audition of representative seeds. Record capture, scheduling, and display timings separately. | A listener can hear the piece develop without typing, can recognize what a prompt changed, and can remain in the room for a full session. Aim for 60 FPS on the desktop reference tier and retain stable audio on mobile. |

### Ownership and reuse

- **New engine.** The provisional `packages/oblique-engine` owns the composer, rack DSP, performance fixtures, and eventually checkpoints. The blueprint calls for Rust/WASM and Web Audio. Rust is absent from this checkout’s toolchain, so provision and pin it at the start of implementation. Run the smallest headless score fixture and browser AudioWorklet smoke before expanding the rack.
- **Existing web app.** Reuse the gallery and room stage and keep the stage mounted across UI updates. A browser module owns the canvas, audio lifecycle, and view updates. Recover reusable fixture patterns and slug behavior from Jackson. Leave its historical worktree intact.
- **Shared contracts.** Define score events, rack manifests, prompt cues, and telemetry in versioned contracts. Store a seed plus scheduled cues in the first local fixture so the same performance can be compared in tests. Add durable timelines, user identity and invites when moving to shared rooms.

### Implementation boundaries

| Owner | Writes | Interface |
| --- | --- | --- |
| Engine | `packages/oblique-engine/` | One original Rust crate exposing a seeded score and rack through a small WASM interface. Headless tests exercise the same performance logic used in the browser. |
| Room view | The existing web entry point and stylesheet, plus a room view module | Keep the gallery and demo routes. Mount Moss Creek as a playable room in the same app. Own controls, accessible status, lifecycle, and the cue preview. |
| Scene | The scene module under `oblique-web/src/room/` | Mount on a supplied canvas, accept timed audio telemetry, and emit six normalized measurements from a fixed view. Own graphics resources, 2D fallback, and cleanup. |
| Integration | Worklet, browser audio adapter, and build/test entry points | Compile the one engine to WASM, pass it to the audio worklet, integrate the scene and UI, and run release checks. Preserve the existing workspace commands and demo behavior. |

- The same score drives the audible rack, animation, and cue status. Keep the playhead inside the audio engine. The UI consumes telemetry and sends user actions. A route change tears down a single mounted player.
- Keep deterministic score generation and allocation of voices and buffers out of the per-sample path. Keep GPU readback, UI updates, and user prompts outside the audio callback. Feedback changes a bounded set of controls and can be disabled in the room.
- Changes to the demo app are a small route and view integration. Keep the Express API, Jackson worktree, and legacy GPL Drift out of this build’s dependency path. Defer shared accounts, durable room state, generated assets, live publishing, and catalog infrastructure to their milestones.
- Verify in order. Run the headless score and DSP tests, compile and validate the WASM interface, exercise audible audio buffers in a browser, then check view lifecycle, morph timing, feedback, and fallback. Record hardware-duration or listening checks separately from automated test results.

### First playable result

- Moss Creek runs in the existing web app at `#/rooms/moss-creek`. The isolated Rust crate compiles to WASM and uses a small AudioWorklet interface. The room works with the static web server. The demo API, historical Jackson worktree, and legacy Drift package retain their original behavior.
- The first scene uses procedural WebGL2 and a Canvas 2D fallback. The prompt caption is timed to the audio playhead and rendered as a stage overlay. This keeps the first scene within the existing dependency-free web shell. A world-space text layer and the complete shared transport remain implementation work for the broader blueprint.
- All eight Rust tests and the browser-adapter test passed. The ten-minute score fixture fixes 2,703 events. A full 15 minutes of stereo output rendered offline with finite samples and headroom. Automated Chrome tests verified nonzero output, a Cold rain morph at frame 480,000, pause/resume, and cleanup in WebGL2 and reduced-motion Canvas 2D.
- Reference-device listening and a 15-minute real-time browser underrun measurement remain open. Multiplayer, a fixed-camera stream, and the preset qualification pipeline follow their planned milestones.

[Run and test Moss Creek](../packages/oblique-web/README.md#play-moss-creek)

## How the rack becomes a 5,000-plus preset catalog

The smallest reusable unit is a **DSP device**. A rack wires devices together and exposes playable controls. A preset supplies a qualified configuration of that rack. For example, the Moss Creek rack can have one detuned pad chain, one bass chain, a percussion chain, and a shared reverb send. A few macros can move the cutoff, wavetable position, and reverb mix together. That is the Ableton-style authoring idea we want to preserve. [Ableton’s guide to racks, chains, and macros](https://www.ableton.com/en/live-manual/12/instrument-drum-and-effect-racks/)

Use the listening loop during qualification. Render the same score through two rack revisions at matched loudness, then compare timing, pitched events, and spectral movement. A music-language model can use those excerpts to describe the differences and propose a bounded change to a specific chain. Keep the audition and its measurements with the preset. [Local MIR pilot](obliq_magenta_spike/audio-ears/mir/README.md)

| Milestone | What we produce | What it proves |
| --- | --- | --- |
| **One rack** | One playable manifest and a reproducible audition phrase. Version the oscillator, envelopes, LFO, filter, reverb, and asset references. Declare device parameter ranges and the permitted macro routes. | The primitives sound good together and can sustain a whole piece. |
| **10–20 curated presets** | Hand-author settings for the first few useful sound palettes. Save a reference render, musical role, register, tempo range, and a short sound-design description for each. | A listener can recognize differences between presets. Smooth transitions and catalog metadata hold up in real use. |
| **100–500 qualified presets** | Add rack families for pads, plucks, bass, percussion, textures, and hybrids. Add devices where the sound design calls for them, such as a state-variable filter, tempo delay, resonator, or convolution reverb. Generate candidates only from authored templates and bounded macro ranges. | A preset pipeline can reliably reject duplicates, bad transitions, and overloaded racks, and recommend compatible matches for the room’s current composition. |
| **5,000+ published presets** | Expand the number of authored starting patches and instrument families. Generate more candidates where the listening and operating data justify it. As a planning scenario, 12 families × 24 authored starting patches × 36 variations yields 10,368 candidates. It would take about half passing qualification to exceed 5,000 published presets. Actual yield determines how much further to expand. | A usable catalog of distinct sounds with predictable cost, enough coverage for search, and consistent transitions. |

### Author → qualify → retrieve

1. **Author the rack.** Define stable device IDs, parameter ranges and units, topology, voice roles, macro mappings, cost tier, compatible composition roles, and hashes for assets. A sound designer can sketch the rack in Ableton, export cleared one-shots, original impulse responses, or MIDI sketches, and author a playable equivalent in Obliq’s devices. The manifest pins the resulting Obliq rack and assets. [Ableton export and file management](https://www.ableton.com/en/live-manual/12/managing-files-and-sets/)
2. **Generate bounded variations.** Use named musical changes such as *hollow reed*, *soft metallic bloom*, or *short dark hall*. Select from compatible wavetable sets, envelopes, modulation rates, filter ranges, and effect profiles. Group compatible patches so existing rooms can move between them. Scale comes from a tested library of devices and deliberate recipes.
3. **Qualify every candidate.** Render a fixed audition corpus spanning notes, chords, transitions, extreme macro settings, and silence. Check determinism, clipping, DC, headroom, voice limits, tail decay, and CPU cost. Run fade and morph tests while two graphs overlap. Reject near duplicates with audio feature checks and listening samples from each batch. Keep asset rights and provenance in each publishable manifest.
4. **Retrieve and audition.** Embed curated descriptions and tags for semantic search, filter by musical and technical compatibility, then rank the eligible presets. Keep the pinned score and rack pairing in the room timeline. Benchmark exact search at 5,000 presets before adding an approximate index. Use the prompt to choose a direction and the composer to create the notes. [pgvector indexing and filtering](https://github.com/pgvector/pgvector)

The first batch worth building after plan review is the **headless Moss Creek score fixture and the one rack it will play**. That establishes the event format, device interfaces, and audition method the catalog will grow from.
