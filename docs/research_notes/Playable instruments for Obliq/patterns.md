# Expressive pads and pattern performance

## What makes a pad or pattern playable?

### Takeaway

The most transferable idea is a temporary layer over a running pattern. Make a phrase feel different by touching, holding, sliding or releasing, then decide which changes should become part of the composition.

### Cited Findings

- **Akai MPC Live III, MPCe and 16 Level.** MPCe lets a kit designer map pad position, movement and pressure to sound or modulation destinations, specify a range, and play alternate articulations within one pad. A separate 16 Level mode temporarily maps one selected sound across the 16 pads at ordered fixed parameter values, including filter, pitch, velocity, sample layer, slice, articulation, decay, probability and ratchet. Fixed positions make a range playable without pressure sensing. [Akai MPC Academy, lessons 15–17](https://support.akaipro.com/en/support/solutions/articles/69000873510-mpc-academy-mpc-live-iii) · [MPC Live III and MPC XL v3.8 manual, p. 79](https://cdn.inmusicbrands.com/Software/AM20P3C8FWUPGZL12/MPC%20Live%20III%2C%20MPC%20XL%20-%20User%20Guide%20-%20v3.8.pdf#page=79)
- **Akai XYFX and Touch FX.** XYFX maps two effect parameters to position, with a documented example combining repeat division and low-pass cutoff. Latch deliberately retains the position after lift. The separate Touch FX strip mode gives the gesture a wet/dry blend, a touch attack and release envelope, and a Track, Return, Submix or Output destination. [MPC v3.8 manual, XYFX p. 154](https://cdn.inmusicbrands.com/Software/AM20P3C8FWUPGZL12/MPC%20Live%20III%2C%20MPC%20XL%20-%20User%20Guide%20-%20v3.8.pdf#page=154) · [Touch FX p. 99](https://cdn.inmusicbrands.com/Software/AM20P3C8FWUPGZL12/MPC%20Live%20III%2C%20MPC%20XL%20-%20User%20Guide%20-%20v3.8.pdf#page=99)
- **Elektron Digitakt II.** A note trig fires sound. A lock trig can change parameters on a step without producing a new note. The musician holds an existing trig while turning the parameter control to write its lock. Hold one or several trigs and nudge with arrows to set an early or late offset. Conditional locks can run on repeating cycles, such as the second pass out of four. A Fill can be held immediately or queued for one pattern cycle. [Digitakt II OS 1.17 manual, sequencer pp. 41–49](https://www.elektron.se/media/2026/10/Digitakt-2-User-Manual_ENG_OS1.17_260930.pdf#page=41)
- **OXI One MKII.** Flow lets steps and other behaviors run only while Flow is held, or suppresses them for that duration. A Roller generates timed repeats using selectable rhythmic intervals. Random Perform varies selected tracks non-destructively with per-track scope and amount. A nested step loop has separate in/out bounds, rate and release synchronization while the underlying pattern remains available. A snapshot stores notes, mutes and modulation that can be recalled after improvisation. [OXI official Performance Tools, §§ 5.2, 5.4–5.6, 5.8](https://docs.oxiinstruments.com/oxi-one-mkii-manual/performance-tools/)
- **Ableton Move.** Capture recalls played notes and parameter gestures even if recording was unarmed, adding them to new or existing clips. Hold a step with a note and move an encoder to apply per-step automation. The following step lights show the affected duration, normally to the next played note. Adjusting a control over an automated lane temporarily overrides it. Move also has a separate resampling workflow that records its overall output onto a pad. [Move manual, §14](https://www.ableton.com/en/move/manual/#recording-and-capturing) · [§15.5 Resampling](https://www.ableton.com/en/move/manual/#resampling)
- **Ableton Push 3 and Simpler.** Slicing maps one source sample to playable pads while preserving the original. Methods include transient, beat, equal region and manual placement. In manual mode, a performer can listen to playback and tap empty pads to place slices as they hear them. Playback can cut between slices, layer them or continue through the source. [Push 3 manual, §11.4](https://www.ableton.com/en/push/manual/#slicing-playback-mode)

### Inferences

- Give every performance gesture a destination, audible result and release behavior. Playing a surface should identify the affected layer on touch. A tap auditions a voice, continuous movement maps one or two variables, and release stops feeding the effect while existing tails decay. Latch is an explicit action. Keep axis labels close to the playable area.
- Keep three musical objects distinct. A **gesture take** stores notes and automation and plays the live rack again. A **variant** is an editable change to a pattern. A **resampled slice** contains new recorded audio routed to a sampler voice.
- Display when a movement affects the next note, as well as the value. An automation event has a time range, destination and curve. Keep a separate event type for sound triggers and effects-only events. Store microtiming as signed tick offsets and display milliseconds at the present tempo.

### Gaps

- These manuals establish how instruments behave. Browser-guest learnability and audible production gains still need tests. Actual pressure support and MPC-mode MIDI message mappings were not measured.

## Which original concepts are worth mocking up?

### Takeaway

Give a performer a place to shape existing sound, a way to put an effect into a rest, and a way to pull new sound out of their own performance.

### Cited Findings

- The current Glass Chamber recipe is a 95 BPM, 24-bar rack. Its voices include centered sub pressure and sub impact, bowed bronze, two drifting oscillators and electrical strike. Returns are a long dark plate and overdriven stereo reflections. Current code exposes room macros Drone, Reverb and Overdrive along with impact and strike lane edits. Visual feedback sends red content to drone cutoff and motion to bow intensity, and is off by default in room config. [Glass Chamber recipe](../../../packages/oblique-web/opendaw/glass-chamber.yaml) · [Glass Chamber adapter](../../../packages/oblique-web/opendaw/glass-chamber.ts) · [Room config](../../../packages/oblique-web/src/room/room-config.js)

### Inferences

1. **Play the room.** Make a few areas of the scene act as instruments, with fixed-accessible pads and keys as backups. Touch bronze to excite the bow. Move horizontally to increase its plate send and vertically to increase drive on that layer. The low end stays anchored. Show a small path around the active object and let the return’s tail ring after lift. **Keep last 2 bars** saves a timestamped take for next-downbeat playback. Glass Chamber can feature bow intensity and reflections. An acid rack can map cutoff and wet beat repeat.
2. **Shape the break.** Put separate note and effect events onto a strip of time. In a rest immediately before a break, drag down the synth bus cutoff while pushing the stereo-reflection send briefly. A band indicates its duration. **Fill next bar** auditions extra strike events while keeping the impact rhythm. The underlying pattern returns at the next bar and the queued fill can be cancelled. Visual motion can later set the amount of a bounded variation. The timeline fixes when it happens.
3. **Make the next sound from this one.** Capture one bar of the live bow or reflection return. Put the source waveform over playable pads. Tap while listening to set slice boundaries or snap to beats. A pad exposes variations of that fragment, such as a tighter chop or a reverse smear. **Add layer** routes the chosen slice to a sampler voice alongside the generating rack. Start from one voice or return to avoid duplicating the room’s existing kick and bass.

### Gaps

- Pad mapping, voice auditions, FX-only locks, capture, resampling and guest control expand beyond the current exposed rack controls. The concepts represent proposals. Listening tests must establish useful range and wet/drive balance with the current rack.

## What state and input rules keep this usable?

### Takeaway

Use one beat position and reversible performance state. Let mouse, keyboard and touch perform the core move. Pressure or physical MIDI can add extra expression.

### Cited Findings

- Pointer Events exposes normalized pressure. Unsupported hardware such as an ordinary mouse reports a constant active value. [MDN PointerEvent pressure](https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/pressure)
- Web MIDI can receive messages from connected MIDI devices. It has limited browser support, requires a secure context and requests user permission. [MDN Web MIDI](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API)

### Inferences

- Map pointer and touch to X/Y, keys to meaningful stepped values, and optional MIDI to the same destinations. Add pressure input only where actual hardware support has been confirmed.
- Momentary gestures have press, hold and release transactions with named scopes and bounded ranges. Lost focus, pointer cancellation and disconnect return to the base behavior. Use a track or return destination by default. Keep sub and impact lanes out of ambient and repeat effects until the operator targets those lanes.
- Keep auditions local and schedule shared Fill, Loop or Take commands on the next visible bar. Committed commands carry target, room revision, event type and start/release tick. Probability calculations can key off the room seed, event ID and absolute loop occurrence so clients derive the same result. Feed shared visual behavior from the same committed performance state.
- Visually distinguish press, latch and commit by showing an active connection, pinned state or a saved time band respectively. Verify that a new user changes the intended layer without destabilizing the beat, and can replay the gesture through the rack again from the next bar.

### Gaps

- A two-client timing test should measure input latency, schedule acceptance, smoothing and gesture recovery. Isolated return resampling without accidental source duplication needs a separate openDAW spike.
