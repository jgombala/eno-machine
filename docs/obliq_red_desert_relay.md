# Red Desert Relay

## Playable room

Red Desert Relay is a local playable room at `/#/rooms/red-desert-relay`. Build its shared WASM engine and Open303 with `npm run build:room --workspace @eno-machine/oblique-web`. Select **Enter room**, then move **Scan speed** from zero to maximum while the rack is playing.

Relay uses a 120 BPM four-on-the-floor score. The recorded Fischer TR-808 kick lands on every quarter note. Hats and clap also use recorded one-shots. The shared composer supplies the notes, accents and legato slides to the Open303 WASM voice. Cutoff, resonance, and oscillator shape follow the audition’s two-bar breakpoints over 16 bars. Filtered stereo taps follow the original 187.5, 312.5, 375, and 625 ms echo times. Morph presets update texture at a bar and pitch choices at a four-bar phrase boundary.

The scan light moves over an original generated station plate. The room measures its fixed 16×16 image at up to 30 Hz. The smoothed luminance delta nudges the acid filter and chops the acid, upper voice, and metallic layer on the audio clock. The gates affect fresh send input while existing echoes decay. The measurement excludes mouse parallax and the audio-reactive beacon. The drum score and sample playback receive no motion input.

The scan slider and visual pixel measurements are local in this prototype. For a shared performance, schedule one agreed motion/control trace against room frame numbers so different browser paint timing or reduced-motion settings produce the same audio. Use the fixed camera on that same timeline for a future spectator render.

**Kick A/B** changes the kick sample on a bar boundary while Open303 and the
same 120 BPM score continue. A is the Fischer 808 sample. B is an original
synthesized kick with a longer downward pitch sweep. Repeated kick-only hits
measure −20.25 and −20.27 LUFS. The full-room bounces measure −18.60 and
−18.46 LUFS with the same score, seed, and synth settings. The local Listening
Lab presents those bounces alongside the reference and audition clips.
[Kick design and spectrogram](obliq_magenta_spike/kick-ab/README.md)

[Room view and controls](../packages/oblique-web/src/room/room-view.js) · [Scene](../packages/oblique-web/src/room/relay-scene.js) · [Rack](../packages/oblique-engine/src/relay.rs) · [Sample credits](../packages/oblique-engine/assets/relay/NOTICE)

## Performance references

- Anton Greedin’s *2 AM metro acid* has a strong, repeating half-second low-end pulse. *12 AM intercom acid* shares the 120 BPM pulse and brings in more low end around four seconds. Both captions tag TB-303. These recordings are the reference for the centered groove and acid articulation. [Metro](https://www.instagram.com/reel/DdMYmpMOP0U/) · [Intercom](https://www.instagram.com/reel/DdrDo4_ulkx/)
- Dusso Labs’ *Telemetry* has a roughly 100 BPM pulse with much of its energy in the low end. *Wobbles* has less regular low-end bursts and a wider stereo image. These recordings are references for rhythmic visual modulation and the movement of the texture around the groove. [LAB/017](https://www.instagram.com/reel/DeTB8NtTvOj/) · [LAB/018](https://www.instagram.com/reel/Deo3kxCzNfi/)

The reference measurements use beat-aligned frequency bands and mid/side statistics. Reference files live under the ignored `.cache/relay-references/`. The loop and sound events used by Relay are original. [Beat and instrument evidence](obliq_magenta_spike/audio-ears/beat-detail.md)

## Sound palette

Keep the recorded Fischer kit as the baseline and audition one sound at a time against the same fixed seed, clock, and motion trace. Level-match eight-bar bounces. Start with the kick tail, then audition the acid voice and an impulse response for the synth send. The asset manifest should pin source, license, content hash, tuning or sample rate, and output gain. This lets a curated pack share one renderer and score across many presets.

- **Drums.** Use individual recorded hits from the Fischer library. It includes alternate hardware tone and decay settings. Compare alternate kicks against the same one-bar groove and preserve enough headroom for the acid accents. [Fischer TR-808 recordings](https://github.com/tidalcycles/sounds-tr808-fischer)
- **Waveforms.** Compare the current band-limited saw and pulse with a few aligned single-cycle assets from the Adventure Kid catalog. Audition identical accented and sliding notes through the same resonant filter so the comparison isolates the source waveform. [Adventure Kid Waveforms](https://www.adventurekid.se/akrt/waveforms/adventure-kid-waveforms/) · [Roland’s TB-303 sequencer and effects examples](https://articles.roland.com/mastering-the-tb-303-sequencer-in-roland-cloud/)
- **Space.** Compare the rack’s current stereo reverb with a short excerpt from a captured plate IR. High-pass the return and send synth selectively so the groove stays defined. Verify the IR and credit before including it in a room pack. [Hopkins EMT 140 impulse responses](https://hopkinsmedia.services/ir)

## World assets

The first visual is an original generated plate, with concrete at an imposing scale, a small human reference, a hazy horizon, and light emerging from a narrow relay slot. The browser animates dust, parallax, and scanning light at playback time. Image generation can produce variations of the same fixed-camera composition. A depth pass or separated foreground and background assets would let the camera move farther.

For walk-around or alternate spectator angles, use the selected plate and additional views as inputs to a World Labs Marble test and bring its generated splat into the browser using Spark and Three.js. Make the scanning light and feedback capture explicit scene layers so they stay addressable even when the static world asset changes. Midjourney is another option for generating plates. Unity and Unreal are candidates for rendering a later version that needs their authoring or runtime capabilities. [World Labs World API](https://worldlabs.ai/blog/announcing-the-world-api) · [Marble exports and Spark](https://worldlabs.ai/blog/marble-world-model) · [Midjourney image controls](https://docs.midjourney.com/hc/en-us/articles/32859204029709-Parameter-List)

[World engine blueprint](obliq_world_engine_blueprint.md) · [Earlier Magenta layer study](obliq_magenta_spike_plan.md)

## Rack controls and prompts

**Scan speed** adjusts the rendered scan light. **Motion → Synth gates** sets
the scene response of the acid and upper voice. The metallic layer has its own
**Motion → Gate** control. **Stereo echo** adjusts the acid taps. Use **Visual
feedback** to audition the same composition with scene input disabled.

The Ableton-inspired interface should expose chains for drums, acid, and the
upper texture, with a shared reverb return. Give each supported device a stable
identity, typed parameters, units, safe ranges, and automation behavior.
Start with an oscillator selector, cutoff, resonance, envelope and accent,
LFO rate and depth, and plate send. Macros can map to more than one device
parameter. Knobs, saved presets, and interpreted prompts should submit the
same parameter changes to the same room timeline. Smooth live changes and
schedule any swap that changes the graph at a phrase boundary.

Magenta RealTime 2 is an optional instrument source that can generate a
MIDI-conditioned audio layer. The earlier spike used it offline. A room
integration can generate a phrase ahead of playback, cache the audio, and
schedule it onto a track with its own effects and sends. The initial
clocked acid and drum devices continue to generate the groove. A hosted
plugin runner or a browser-compatible device can use the same track
boundary as long as its controls and scheduling are explicit.

[Live Rack Macro Controls](https://www.ableton.com/en/live-manual/12/instrument-drum-and-effect-racks/#macro-controls) · [Magenta RealTime 2 model card](https://huggingface.co/google/magenta-realtime-2) · [Relay sound comparison](obliq_magenta_spike/sound_ab/README.md)

## Open303 production audition

The 32-second audition keeps the 120 BPM kick and changes the musical arrangement. It uses a restrained monophonic riff, a filter sweep across sections, and occasional stereo delay throws over the Fischer TR-808 hits. Robin Schmidt’s MIT-licensed Open303 DSP at commit `313bf0d9ade7c1dcb6b3a74f5ea1780a29d70074` renders the acid line, and the Greg Hopkins EMT 140 response supplies the offline plate. The print is −15.99 LUFS. The live room uses that same Open303 core and adapted automation and delay taps with its generative score. It uses the existing room reverb.

Audition ([private artifact](obliq_backup_and_cache.md#media-backup), `relay_open303_audition.wav`) · [Render harness](obliq_magenta_spike/render_relay_production.py) · [Open303](https://github.com/RobinSchmidt/Open303) · [Greg Hopkins impulse responses](https://hopkinsmedia.services/ir)

The separate [Cubed headless spike](obliq_magenta_spike/cubed/README.md) used the same Open303 note events and recorded 808 kit. It verified cutoff automation during playback, accent velocity, and pitch slides from overlapping notes. The level-matched comparison and MIDI fixture are available in the spike notes.
