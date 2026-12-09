# Shared room rack and controls · next slice

**Build outcome.** Open a room through the shared player, adjust its instruments while the performance runs, and use a prompt or image motion to shape one independent texture. Red Desert Relay auditions the acid rack. Moss Creek uses the same control and modulation code with its own room definition and instrument assignments.

**Sound reference.** Use the preferred Open303 audition as the listening reference. It varies cutoff, resonance, oscillator blend, and envelope modulation across phrases. The Cubed spike proved cutoff, accent, and slide behavior, with the other device settings held steady. Reuse the same score and 808 kit for the first pass. Give Cubed a longer phrase arc with its own cutoff, resonance, and envelope curves, then compare it at matched loudness. Cubed has a two-position oscillator selector. Compose a useful saw or square preset and compare those positions on a safe musical boundary as needed.

[Open303 render](obliq_magenta_spike/render_relay_production.py) · [Cubed spike](obliq_magenta_spike/cubed/README.md) · [Cubed device](https://opendaw.studio/manuals/devices/instruments/cubed)

## Shared code and room data

| Shared implementation | Room definition |
| --- | --- |
| Player, scene loading, rack panel, transport, composer entry point, device adapters, prompt validation, and scheduled parameter changes | Scene and assets, musical profile, initial rack revision, parameters to display, and permitted image-to-sound routes |
| Parameter contract with device role, stable parameter ID, units, range, smoothing and default behavior | Default values and which controls the room surfaces |
| One timeline of accepted notes, parameter edits, and visual feedback for people in the same performance | Starting prompt and the variation and participation settings for a new performance |

The configuration is versioned data interpreted by the shared code. Renderers and instruments are reusable code modules chosen by that data. Use the existing playable-room shell, command timing, and visual sampler. Move room choices out of the existing view and score branches as part of this slice. A comparable third room should load from its definition alone.

A new performance can start with a fresh seed and evolve from live input and generative material. Commit each accepted note, phrase, asset, or control change once to the current performance. For guests hearing that performance together, schedule those decisions on the same timeline. This supports continuity and recovery during a session and allows successive sessions to differ.

## Three build steps

### 1. Package the rack and qualify the sound

Create an editable openDAW template with separate Cubed and Playfield drum tracks in a group, delivered as an `.odb` bundle and a small Obliq rack manifest. The manifest pins the device revisions, stable roles, approved parameter mappings, and content hashes of the samples. Keep composition separate and feed each track its own note events. The Open303 MIDI is the audition fixture. Route the recorded Fischer 808 kick, clap, closed hat, and open hat to separate pads. The kit takes scheduled drum events and supports individual levels. Keep its kick anchored in the Relay profile.

Map Cubed’s cutoff, resonance, envelope modulation, decay, and accent to its native ranges. Preserve note velocities and legato overlaps. Compare a level-matched Cubed take with a phrase-length performance curve against the preferred Open303 take. Capture the rack configuration with the clips. Select the audio default after the ear check. Ship the reusable Cubed rack for audition either way.

**Acceptance.** Open the bundle in a fresh openDAW project with the kit assets present. Start the shared score twice through the rack loader, verify timing and articulation, and adjust the Cubed tone and 808 kit levels independently. Compare with the Open303 take before promoting a device preset to the room default. [Project bundles](https://opendaw.studio/manuals/project-management) · [Group buses](https://opendaw.studio/manuals/group-bus)

### 2. Bind real knobs through the shared player

Start with **Acid Cutoff, Resonance, Env Mod, Decay, Accent**, and **808 Kit, Kick, Clap, and Hats level** groups. The kit selector is a scheduled swap and the level controls act on separate pads or the drum bus. Present each room's available parameters from its manifest. Moss Creek shows the analogous controls on its existing instruments and can load the new rack by changing its room definition.

Submit edits through one frame-addressed parameter command. Smooth continuous changes. Schedule kit and device changes at safe boundaries. A room operator's knob and an accepted prompt set the same base parameter. Image modulation adds a bounded offset where a room has enabled a route. Show the base knob position and the current modulation together. Use the headless Cubed proof as the openDAW adapter reference and keep the player interface independent of its host implementation.

**Acceptance.** With both rooms playing separately, their knobs act on their own devices through the same UI and command path. The acid cutoff can be moved during a phrase, the 808 mix is audible, and a bar-aligned kit change leaves the timeline running. A third room can select either rack through its definition alone.

### 3. Add one image- and prompt-driven texture

Add one quiet **metallic signal** track from a licensed or original one-shot through a stock sampler and a short stereo delay. Use the existing fixed scene measurement to send smoothed luminance motion to **gate depth** on that texture. Leave its rhythmic grid on the score clock. Name and display the route. Give the user **Texture Level**, **Motion Amount**, and **Delay Send**. Surface **Scan Speed** as a scene setting wherever its scene actually has a scan light.

Route the text *“make the metal flicker with the movement, then make it drier”* to bounded changes in motion amount and delay send. Use the shared prompt-to-parameter proposal path and preview the affected controls. Set the image route's amount to zero to audition the texture without image modulation. Use the shared motion trace for guests on the same performance. Configure an equivalent texture route for Moss Creek with its own source sample or reuse the signal instrument through its manifest.

**Acceptance.** With one test phrase held constant, moving the image audibly chops the texture. A prompt changes named controls, those same controls accept manual edits, and the 808 kick remains on its scheduled beats. In a two-client test fixture, both receive the same accepted cue and motion events. Check that low motion, paused scans, and device load failure leave the rest of the rack playable.

## What the device terms mean

- **Cubed** is the built-in acid bass synth. **Playfield** is a drum pad instrument that can play samples or instruments. Use them as separate tracks with independent scores here.
- **Apparat** is a JavaScript instrument editor. It can turn a small synth or sampler idea into an instrument with automatable knobs. This slice uses stock devices for its first texture.
- **WebCLAP** is a packaged instrument, effect, or MIDI processor compiled for a browser host. **SoundFonts** are files of sampled instrument presets. Both can add choices to the shared device catalog.

[openDAW devices](https://opendaw.org/) · [Apparat source manual](https://github.com/andremichelle/openDAW/blob/main/packages/app/manual/public/devices/instruments/apparat.md) · [WebCLAP](https://opendaw.studio/manuals/devices/audio/wclap) · [SoundFonts](https://opendaw.studio/manuals/devices/instruments/soundfont)

## Local implementation

Both routes now mount the same player. Room definitions select the score, renderer,
control labels and texture pitch. Cubed and Playfield render Relay's composer events
through the private openDAW adapter. Moss Creek runs its native creek instruments.
The texture is an original metallic strike with stereo delay in a shared
AudioWorklet. Scene motion sets the depth of its gate on the audio clock.

The SDK is AGPL-3.0-or-later. The build cache supplies the SDK assets to an isolated
loopback server for this audition. The editable `.odb` preserves the separate device
tracks and drum samples. The native renderer is the public-source runtime path.
Open303 remains the sound reference for the rack. The image motion routing and text
proposals run locally, with multiplayer cue and motion synchronization pending.

[Rack build and verification](obliq_magenta_spike/shared-rack/README.md) · [Local audio comparison](obliq_magenta_spike/audio-ears/README.md) · [openDAW source and license](https://github.com/andremichelle/openDAW)

## Completion gates

| Work | Evidence and remaining gate |
| --- | --- |
| Local rack and shared controls | Relay passes Cubed, recorded 808, live controls, downbeat kit change, and pause/resume. Moss Creek uses the same player with the native rack. Finish full-window and monitor fullscreen on the playable route, and add the planned voice and LFO controls. |
| Hosted Moss Creek openDAW spike | The local Relay result proves the SDK adapter seam. The hosted spike still needs a richer Moss Creek rack, one common audio feed, two independent receivers, captured A/V timing, and reconnect and 30-minute soak results. |
| Magenta | The eight-bar offline MIDI-guided render is available. Drumless isolation and a musically useful role still need audition. |
| Shared room and prompts | Connect the shared player to a room clock and committed cue history. Reuse the invite and proposal review flow, then verify two guests hear the approved morph together before enabling model-backed proposals. |
| Spectators and scale | Add the fixed-camera subscriber and qualify one broadcast destination after the shared-room test. The 5,000-rack catalog is an authoring and scale target. |

[Moss Creek acceptance plan](obliq_moss_creek_next_slice.md) · [Hosted openDAW tests](obliq_opendaw_spike_plan.md) · [Magenta render](obliq_magenta_spike_plan.md) · [Spectator and scale design](obliq_world_engine_blueprint.md)
