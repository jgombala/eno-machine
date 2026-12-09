# Sampling, spatial production, and shared play

## How do modern instruments turn audio into something playable?

### Takeaway

The most immediate workflow is retrospective capture followed by playing and slicing directly on the waveform. Keep rehearsal, sound creation, and publication separate so a performer can explore in time to the room and keep only the good part.

### Cited findings

- Granulator III can continuously buffer a selected source, including its own output. Capture substitutes a snapshot of the recent audio while retaining the instrument settings. Cancel restores the prior sample even after repeated captures. Save retains the captured material. The device offers distinct Loop and Cloud modes for rhythmic and atmospheric work and supports per-note MPE changes to pitch, grain position and size. [Robert Henke's Granulator III guide](https://roberthenke.com/technology/granulator3.html) · [Ableton Granulator III](https://www.ableton.com/en/packs/granulator-iii/)
- Koala's Lazy chop places markers during playback. A performer can also chop at transients or make equal divisions. The waveform previews chops immediately. Start markers drag for correction and the original can be kept. One-shot and choke-group choices govern what happens when successive pads play the slices. [Koala Sample Manual](https://manual.koalasampler.com/mobile/4-sample/#49-chopping-samples)
- The contemporary browser sampler Chppr uses nondestructive slices, transient detection or click-and-drag markers, and lets someone play the slices with touchscreen, mouse or computer keys before moving to its sequencer. Long press accesses reverse, level, and pitch for a pad. [Chppr workflow](https://chppr.app/tutorial.html)
- In monome's `mlr`, a lit pad is a moving playhead, pressing a pad jumps to its corresponding location at a chosen quantization subdivision, the interface records the order and timing of presses as a reusable performance, and live input can drop straight into a playable row. This is a model for switching the same visual element from a readout to an instrument. [mlr project documentation](https://github.com/monome-community/mlr)
- Circuit Rhythm makes Grid FX momentary on press/release by default with a deliberate Latch toggle. Multiple different effects can combine, while the most recent pressed variant of the same effect takes priority. The sound with Grid FX is printed only if the performer separately enables resampling and records it. The sample view also shows filled-in capture progress and offers fixed recording lengths of 8, 16, 32, or 64 steps. [Grid FX](https://userguides.novationmusic.com/hc/en-gb/articles/26207066285074-Mixing-and-performing-on-your-Circuit-Rhythm) · [Sample capture](https://userguides.novationmusic.com/hc/en-gb/articles/25494368059282-Recording-samples-with-the-Circuit-Rhythm-sample-rec-view)

### Inferences

- Make **Catch** a retrospective action on a selected channel or return. In Glass Chamber, play a held motion on Bow or the stereo reflections and catch the last **2 bars**. A rail opens over the room, with the source name, input waveform, beat ticks, the two trim marks, and the selected slice's start, duration, gain, and filter. Press a slice to hear it immediately against the running arrangement. Release exits the audition and lets an echo decay. Press **Add layer** to publish the result on a scheduled bar. The original rack and primary groove continue playing through all three states.
- A single surface can hold distinct actions **Slice** and **Cloud**. In Slice, tap to jump and hold to loop a short section against the grid, drag a marker for precision, and drag a slice onto a pulse to sequence it. In Cloud, horizontal drag scrubs grain position, vertical drag moves from sparse to dense, and a bounded spread slider adjusts stereo width. A ghost waveform shows the source while a bright short selection shows the region being heard. Cloud and realtime capture are separate engineering increments. Prove playable slices with approved rack-native sources first.
- Keep granular editing gentle for the first experiment. Crossfade or envelope at cuts to avoid clicks, expose short fade for percussive samples, keep source readout constant while the selection changes, and present source level separately from preview gain. A/B sections of the edited texture in the original mix at a matched loudness so a louder layer does not win by default.

### Gaps

- Manufacturer docs show interaction semantics. This review has no usability or latency measurements for adapted Obliq interactions. Device pressure requires hardware and platform support. A keyboard and mouse affordance are needed for equivalent use.

## How can the world take on a musical role in a shared room?

### Takeaway

Let a few objects in the scene become the handles for a source, a signal route, or a time cue. Quantize what others hear, and use the picture to show who changed the sound and when it will arrive.

### Cited findings

- Jordà, Geiger, Alonso and Kaltenbrunner's reacTable offered several concurrent performers a common instrument. Placing and moving objects created patch relationships based on proximity and affinity. Rotating an object changed its parameter. Projection visualized the links and signal activity as people played. [TEI 2007 paper](https://www.mtg.upf.edu/files/publications/reactable_tei2007.pdf) · [Reactable design account](https://mtg.upf.edu/files/publications/reactable_music_performance.pdf)
- Sound Particles' Space Controller shows the input sources, an observable listener reference, and motion on a shared spatial display. Mouse dragging places a source, with explicit coordinate readouts in its cube and sphere modes. The phone controller has an explicit pan enable state. [Space Controller manual, pages 4 and 9](https://www.soundparticles.com/assets/files/support/spacecontroller_manual.pdf)
- Endlesss Studio's retrospective looper commits the previous 1, 2, 4, or 8 played bars to a layer whenever the player chooses. A Riff records layer contents and levels plus musical settings and has revision history. Touching its XY pad enables effects until release by default, and the altered result is only committed when the looper is used. Its current official site reports that the core app is back online under HabLab London. [Endlesss guide, pages 6–8](https://static.endlesss.fm/assets/docs/Endlesss%20Studio%20User%20Guide%201.3.0.pdf) · [Endlesss official site](https://endlesss.fm/)
- Live 12 Follow Actions model evolving phrases with two alternatives, explicit probabilities, and a trigger after an elapsed time or completed loops. Legato Mode keeps the new variant at the old clip's beat position, enabling timbral and phrase changes without restarting the pulse. [Live 12 manual](https://www.ableton.com/en/manual/launching-clips/#follow-actions)

### Inferences

- A Red Desert Relay interaction can place Bow at the stone arc, a drone at the dish and the plate return beyond the wall. Drag the bowed sound toward the return and show a thin static connection plus its send in dB. Along the arc changes stereo pan. Crossing the line engages a delay send. Hold momentarily auditions with a partial wet signal. **Keep for next bar** schedules the route as a reversible revision. The protected center sub remains centered and dry. Test the same role labels against Moss Creek landmarks so the app's audio graph stays universal.
- The follow-on demo is a two-person invitation. The operator gives a guest the Bow handle for one phrase. The guest paints its echo gesture while listening to an immediate local preview. The graphic shows a queued ghost path and the next-bar launch cue. The room hears the same time-aligned take with credit on the layer. The operator can undo the new revision without rewinding the whole room. One person owns a source at once while a different source can be played in parallel. Expire temporary claims after disconnect. One successful shared gesture is stronger evidence than a six-user simulation.
- Publish the world-driven signal from room-owned state or a canonical sampler. Camera pan, viewport, monitor pixels and local frame drops may guide affordances or local preview, while only the scheduled shared cue affects the room's composition. Take time references from musical beats and use a stable asset ID, revision, and seed for pattern changes. Independently running impulse responses and untrusted network arrival time are not clocks.
- If and when the rack uses generative phrase rules, store the sampled parameter-gesture path alongside the chosen phrase ID, remembered seed, and quantized launch. Offer one mutation with **Keep groove** or a per-lane lock to protect the kick and sub. Use 2–3 recognizable states for the first test, such as dry bow, rim repeats, dark plate, with repeat points or occasional transitions at phrase boundaries. A room authored with a prompt can choose the same recipes under bounded control ranges.

### Gaps

- The cited products provide evidence for shared play, spatial state, or retrospective recall individually. Verify Obliq preview isolation, interaction accessibility, and synchronized audible onset over an actual two-client network run. No shared full-pose spatial rendering was tested on the present rack.

## What can the current rack support and what needs engineering?

### Takeaway

Existing openDAW devices and the Glass Chamber arrangement are enough for a first anchored performance gesture. Source capture and sample publication are substantial separate steps.

### Cited findings

- Glass Chamber constructs real openDAW tracks. Its returns have Eq, optional Delay, Dattorro Reverb, optional Waveshaper, and output filtering. Per-track post-fader sends are already graph nodes and panning is an AudioUnit property. Current live entry points expose three macros, output telemetry, bar-scheduled moods, two editable rhythm lanes, and mapped feedback. The existing `AnalyserNode` observes final mix output, with a 256-sample FFT, instead of recording a time-stamped audio buffer. The sample and soundfont managers currently reject requests and no dynamic sample loader is wired into this room. [Glass Chamber engine](packages/oblique-web/opendaw/glass-chamber.ts:131) · [Output and loaders](packages/oblique-web/opendaw/glass-chamber.ts:228) · [Room entry points](packages/oblique-web/opendaw/glass-chamber.ts:325)
- Color contributes to the drone cutoff while motion contributes to Bow intensity. This is evidence for two world-to-audio parameters the new surface can expose before adding new DSP. The room disables visual feedback by default. [Current mapping](packages/oblique-web/opendaw/glass-chamber.ts:268) · [Room config](packages/oblique-web/src/room/room-config.js:56)
- Current openDAW documentation describes Playfield pads that can play samples or whole instruments. Its published catalog includes Tidal, Waveshaper, Fold, Delay, Crusher, Convolver, and programmable instruments or FX. That is evidence for candidates in the upstream project. The installed Obliq version and its compatibility with a proposed live graph mutation must be verified independently. [openDAW devices](https://opendaw.org/) · [openDAW upstream](https://github.com/andremichelle/openDAW)
- AudioWorklet offers custom audio processing on the audio rendering thread. It is a practical browser primitive for bounded PCM capture where the graph exposes a suitable output. [MDN AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)

### Inferences

- First implementation candidate is a reversible local overlay on the existing engine. Start with one selected source, expose a per-track send, cutoff, live trim or pan through a narrow shared capability descriptor, and use a smoothed gesture envelope. The simpler proof could drive the existing Drone/Reverb/Overdrive macros without changing device architecture. Show explicit controls only when the active rack declares routes to expose.
- For Catch, first prove an approved rack-generated source rendered ahead, shipped as a short bank of named samples, and played through a compatible openDAW device. That validates the UX without committing to a capture architecture. Realtime selected-return capture needs a proven openDAW signal tap or a deliberately routed equivalent. Put bounded capture on the audio thread and onset detection/slice metadata outside the realtime loop. For perspective, 2 bars of 4/4 at 95 BPM is about 5.05 seconds or 1.85 MiB of stereo Float32 at 48 kHz, excluding copies. Keep one source and one window in the prototype.
- Ensure everyone uses the same published content. Capture from one authoritative performer or host and upload an immutable hashed asset, store trim and FX metadata, prefetch, then queue activation on an agreed bar. Do not assume independently captured PCM agrees even when the synth notes and patch match. A narrower prototype can share recorded gestures and bar cues first while relying on the existing deterministic note recipe and known asset IDs.
- Design acceptance for one expressive move: a new participant can make Bow audibly bloom on first try, see only the active map, compare with the running arrangement, and leave without a persistent update. In a second exercise the host can commit and undo one layer. On two clients, check the same source hash, bar, exact cue event, and measured sample-onset skew. Check lower voices stay centered and unaffected. For mobile, preserve keyboard/touch equivalence for Preview, Add, and Cancel.

### Gaps

- This is source inspection, with no runtime probe of separate audio buses or operation latency. The installed WASM build and Playfield API need a test before claiming source taps or live sample registration. Audition using a private mix or hardware monitor is also an interaction and audio-routing choice to validate before a multiplayer release.
