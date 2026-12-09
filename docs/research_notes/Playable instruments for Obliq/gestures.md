# Gestural sound and effects

## How do instruments make effects playable and reversible?

### Takeaway

Momentary performance and sustained editing need different state. A player can press, drag, release and hear the untreated groove return, then choose to keep the position or turn the gesture into a repeating part.

### Cited Findings

- The Korg KAOSS PAD KPV combines continuous touch with separate release, hold and recording contracts. Normal mode responds to touch and release. Gate mode converts a held touch into repeated on/off gates with separately adjustable rate and duty cycle. HOLD preserves the last position. FX RELEASE can begin a tempo-synchronized decaying delay on release with adjustable settings. Pad Motion records touches including taps and then loops the gesture with LED trajectory feedback. It supports two-point touch on compatible programs. Its mute behavior cuts input, allowing existing wet tails to keep sounding. [Korg KPV manual](https://www.korg.com/download/global/html_manual/kpv/us/index.html)
- Akai MPC Standalone OS 3.9 explicitly shows the current XY point, the parameter assigned to each axis, and a highlighted whole column when a repeat effect uses discrete beat divisions. XYFX can target a track or stereo output. Latch persists after release, with the final position visible. Setup exposes attack, release, wet/dry, and axis assignment. Write records moves as automation and Read plays them. The Q-Link Momentary mode is a separate documented behavior that returns a parameter to the value it had when Momentary was enabled. [Akai MPC 3.9 XYFX manual, PDF pages 151–153](https://cdn.inmusicbrands.com/Software/15JM26PSBC/MPC%20Standalone%20OS%20-%20User%20Guide%20-%20v3.9.pdf#page=151), [Akai MPC 3.9 Q-Link, same manual](https://cdn.inmusicbrands.com/Software/15JM26PSBC/MPC%20Standalone%20OS%20-%20User%20Guide%20-%20v3.9.pdf)
- OP–XY’s punch-in effects can be played, recorded and sequenced. It splits percussion from melodic targets and provides a per-track workflow. Its guide describes some effects taking additional gyroscope and pitch-bend input, plus playing multiple effects together. [Teenage Engineering OP–XY auxiliary guide](https://teenage.engineering/guides/op-xy/auxiliary), [OP–XY first-project performance tutorial](https://teenage.engineering/guides/op-xy/get-started)
- Ableton Live’s Capture MIDI recovers recent input from armed or monitored tracks. Ableton Note detects tempo and length and loops the captured idea. Those are note event workflows. Live also distinguishes clip modulation relative to a control’s current setting from automation of the absolute value, and allows an override to remain temporary until automation is restored. [Live Capture MIDI support](https://help.ableton.com/hc/en-us/articles/360000776450-Capture-MIDI), [Ableton Note](https://www.ableton.com/en/note/), [Live clip envelopes](https://www.ableton.com/en/live-manual/12/clip-envelopes/), [Live automation](https://www.ableton.com/en/live-manual/12/automation-and-editing-envelopes/)

### Inferences

- Build a world-sized surface with one readable pairing such as Glass Chamber’s Near ↔ Distant and Smooth ↔ Fractured. On horizontal movement, change the selected bowed or drone layer’s send and reflections. On vertical movement, bring up texture/drive or select rhythmic fracture intensity. Draw the position and value preview beside the pointer. Release fades the gesture contribution to zero while scheduled delay and plate tails continue. Explicit Hold keeps the active position. A visible release state and reset shortcut make the boundary intelligible. The scene is the surface, with a restrained touch trail while pressed or while its recording is replaying. No decorative sweep.
- Treat a discretely switched rhythm as different from a smoothly swept knob. Snap repeat subdivisions at the stated beat boundary and paint bands for their values. Pressing `Throw` injects a selected voice into a tail. `Cut` gates its dry path while the return continues. `Repeat` favors a clocked gate or a short capture of that one voice. These are performance commands in a separate event lane. Record one layer or a selected group. Start with dry sub and transport outside the FX scope. Consider Capture last 2 bars for control trajectories as an original adaptation of Capture MIDI, with replay and delete before saving. Record beat positions, target bindings, release behavior and original event offsets, rather than an audio bounce, so the next pitch and timbral variation still comes from the rack.
- Preserve a host’s current performance when a guest auditions an action. An audition previews locally in its own overlay. Publishing a gesture or changing its target schedules an event on the shared transport. Track hit and release use the shared effect clock with a low-latency path for the authorized performer. A guest’s navigation and pointer motion should remain personal until deliberately published.

### Gaps

- The referenced manuals describe their specific hardware or host behaviors. They do not verify that arbitrary openDAW SDK effects can be moved, released, bypassed or added without an audible click while the project is running. Source-capture, rhythmic buffer repeat, publishing between clients and retrospective control capture require separate implementation checks.

## When should a gesture blend presets, and when should it override them?

### Takeaway

A scene is a named bundle of targets. A touch is a temporary contribution. Keep an explicit action to commit a new stored state, and give the player a path back to the running composition.

### Cited Findings

- Elektron’s Octatrack interpolates locked parameters between the scenes assigned to A and B as the crossfader moves. It provides XFader-specific level parameters whose equal-energy behavior serves track mixing and helps avoid a middle dip. The manufacturer’s example also morphs slice choice using the crossfader. [Octatrack manual, scenes chapter](https://www.elektron.se/wp-content/uploads/2024/09/Octatrack-User-Manual_ENG-OS1.40A_220204.pdf#page=54), [Elektron crossfader slice demonstration](https://www.youtube.com/watch?v=3ZV-wS9zhUE)
- Live Rack Macro Variations store/relaunch snapshots and can exclude an individual macro. Chain Select is a different mechanism. Overlapping zones and fade ranges can blend audio chains. Leaving a chain without a fade range permits its effect tails to continue. A transition can therefore mean knob interpolation, input switching with a continuing return, or output crossfade. [Ableton Live Racks manual](https://www.ableton.com/en/live-manual/12/instrument-drum-and-effect-racks/)
- Bitwig’s Vector-4 or Vector-8 derives independent modulation sources from one continuous XY gesture. This is a useful precedent for four authored anchors that can control several targets each. [Bitwig modulator reference](https://www.bitwig.com/userguide/latest/modulator/)

### Inferences

- An original two-scene direction could pair `Near` and `Pressure` with live parameter deltas. Press either side to audition it while the composer keeps generating notes. Drag between snapshots and see the active blend as a percentage alongside the three biggest audible changes, such as bow gain, plate send and drive. `Keep` is distinct from `Return to rack`. Keep two or three meaningful macros visible and expose exact settings in the established editor.
- Interpolate continuous controls according to their units, such as perceived cutoff spacing and dezippered gain. For normalized amplitude layer crossfades, begin with equal-power curves for decorrelated material, then meter real mixes and trim coherent overlaps. Schedule kit, route, waveform type, and repeat-division changes as deliberate discrete operations with an indicated effective beat. Preload assets for scene changes. Keep persistent wet returns alive and remove their input send when a scene ends.
- Assign performance targets against the running baseline with explicit ownership. A possible order is room/apply-prompt baseline → committed scene → recorded gesture contribution → live override on those same targets → bounded range. Across clients, commits need revision/transport context. If a prompt changes the baseline while a momentary gesture plays, release returns to the newly current base. A saved scene overrides a specified set of musical controls only. The same gestures can be stored with a rack-defined mapping so Red Desert Relay can lock kick/bass while another room locks a pad or clock.

### Gaps

- Existing Glass Chamber reuses an openDAW graph. A/B audition, differentiated release behaviors and preloaded graph swaps are product designs here. No evidence in the cited sources confirms the current app can audition two graphs concurrently or save the proposed states today.

## How can the world become a modulation source people understand?

### Takeaway

Show a local cause and audible consequence rather than a full patch bay on first contact. People should be able to try changing a sound, see its permitted range, and remove the mapping while the music continues.

### Cited Findings

- In Bitwig, the user activates a source’s routing mode, sees available and existing targets differentiated, then drags a target to set the modulation depth. Relative modulation keeps the base knob usable, and a marker shows the effective current value. Audio Rate is instantaneous and Audio Sidechain provides averaging, filters and attack/release. [Bitwig’s Unified Modulation System](https://www.bitwig.com/userguide/latest/the_unified_modulation_system/), [Bitwig modulators](https://www.bitwig.com/userguide/latest/modulator/)
- In Pigments 7, Play shows circular macros and a reactive sound visualization, while Quick Edit exposes the range reached on the destination. Vital’s first-party description documents drag-and-drop modulation and a preview before committing. [Arturia Pigments 7 FAQ](https://support.arturia.com/hc/en-us/articles/23729034214940-Pigments-New-in-Pigments-7), [Vital](https://vital.audio/)
- Reactable’s creators document a tangible tabletop instrument controlled with movable objects and fingers. Golan Levin’s Audiovisual Environment Suite treats motion, animation and synthetic sound as parts of one performed material in free-form space. These are interaction precedents independent of a desktop mixer. [Music Technology Group at UPF](https://www.upf.edu/web/mtg/reactable), [Golan Levin AVES archive](https://www.flong.com/archive/projects/aves/index.html)
- In the current live Glass Chamber source, the `red` reading influences oscillator cutoff, and the `motion` reading influences the bowed instrument’s intensity. Input readings are quantized before the audio graph receives edits, and the room configuration initializes visual feedback off. The recipe already has six instrument voices, app-wide Drone, Reverb and Overdrive macro definitions, a dark plate, and a processed stereo reflections bus suitable as design targets. [Glass Chamber runtime](packages/oblique-web/opendaw/glass-chamber.ts:270), [Rack configuration](packages/oblique-web/opendaw/glass-chamber.yaml:20), [Room renderer configuration](packages/oblique-web/src/room/room-config.js:57)

### Inferences

- In the visually bold direction, let the player select an object/region in the scene and drag its source chip onto one or two musically useful targets such as `Bow intensity` and `Reflections send`. In the panel edge, show motion input, the actual result meter and an exact range. Default mapping quantity should be low and deliberately audible. Preview with sound before saving. Provide a reversible action and a tap/keyboard workflow that mirrors drag.
- A drawing can be the source. Sketching a line across a world object makes a time-normalized modulation curve for the next two bars. Quantized FX commands can sit as discrete marks on that curve. Pressing a visible region can produce a one-time accent. This gives a single mental model for playing, automation, and visual response without requiring users to draw a complete modular graph.
- Determine a shared scene authority for image-derived control in multiplayer. A protected sub stays on the intended groove while a bounded target responds to image motion. Pixel sampling should exclude pointer feedback, transport indicators and decorative UI to avoid visual-feedback loops. Control smoothing plus range caps would prevent unexpected jumps. Honor reduced-motion preferences while retaining the same sound and explicit value readout.
- Quick design test: Give a new player Glass Chamber already playing and ask them to make the bow scruffier for one bar, return to its original blend, and retain the gesture on the next loop. Measure whether they know what changed, can revert without stopping the room, and can recapture it without a menu hunt. Listen to reverb tails and low-end continuity across all transitions. Then repeat with two room clients and a prompt morph while the gesture is held.

### Gaps

- Pressure-sensitive expression has precedents on hardware such as Push 3 with MPE. The prototype should have a plain one-pointer and keyboard path before exploring touch/pen pressure. Hardware pressure is per note on Push; a web pointer-gesture design should independently specify whether its control is per voice, per lane or per group. [Ableton Push 3 manual](https://www.ableton.com/en/push/manual/), [Ableton Live MPE manual](https://www.ableton.com/en/live-manual/12/editing-mpe/)
- No confirmed shared authority for calibrated image feedback or cross-client gesture timing was tested. All numerical effect depths, interpolation curves and timed gesture lengths in these concepts are design choices for audition.
