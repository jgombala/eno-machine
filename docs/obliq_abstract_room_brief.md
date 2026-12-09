# Afterimage

Abstract room brief · December 4, 2026

**The animation makes the music.** Enter a sparse, moving composition of ink contours, suspended lines, and translucent color. Watch a line tighten or a shape cross another layer and hear what that movement does. A prompt changes how the artwork behaves, and the composition changes because the artwork now moves differently.

Afterimage is a working name for a room separate from Moss Creek and Red Desert Relay. It uses the existing Obliq room timeline and sound engine with a new scene recipe and a score derived partly from that scene.

## What to take from the reference

The six screenshots supplied in the brief are labeled LAB/013, “I hate Techno,” by Duss.o Labs. They show a changing black figure with pale contour traces, oversized diagonal lines, translucent amber and red blocks, and pale blue-green negative space. Technical controls are visible as part of the composition. The still frames establish a visual direction. They don’t establish which movements generated the sound in the original.

For Obliq, make an original articulated form from loops, rods, and ink-like ribbons. It should feel loosely bodily as it folds and opens. Use a pale mineral field, charcoal contours, spare orange and rust overlays, and brief traces where a contour used to be. Let empty space and pauses do some of the work. If a measurement appears on the artwork, it should describe something the room is actually using.

## How a prompt becomes moving art and music

Start with three art behaviors. A fold opens and closes the figure. Strands stretch and change direction. Colored blocks slide past one another and sometimes overlap. A typed scene recipe specifies the seed, palette, geometry, speed ranges, layer spacing, and permitted transition. For the first prototype, author three recipes. The text router can later turn ordinary language into the same bounded parameters.

For example, *“Pull the lines taut, leave more empty space, then bring the orange panels together slowly”* should reduce layer density, increase strand tension, and make overlaps rarer and longer. The visitor should hear fewer strike notes, a brighter vibrating tone, and sustained harmony when two panels finally overlap.

```text
Text prompt → validated scene recipe → seeded animation on the room clock
                                          ├── visible shapes and movement
                                          └── measured crossings, tension, overlap
                                                           ↓
                                                 composer and rack
                                                           ↓
                                                  audible room mix
```

| What the artwork does | What the listener hears |
| --- | --- |
| A strand crosses a marked region | A short note or percussion accent. The crossing direction selects the voice and speed sets velocity. |
| Two colored panels begin to overlap | An additional harmonic voice enters on the next available subdivision. It releases as overlap recedes. |
| The central form opens, contracts, or holds | The composer chooses a more open voicing, shortens its phrase, or leaves a deliberate rest. |
| Tension increases across the strands | Filter cutoff and modulation depth rise within the rack’s authored range. |
| Motion density climbs for several beats | The following bar has more eligible accents. The bed keeps a steady downbeat. |

## Shared timing and implementation

- Use the same seeded, frame-addressed scene evaluator for drawing and for musical measurements. Evaluate crossings and overlaps from geometry at a fixed control step, then interpolate the display. That ties a sound to a specific action and makes it reproducible across clients. Keep the existing small rendered-pixel pass available for color and motion modulation. [Moss Creek measurement hook](../packages/oblique-web/src/room/scene.js#L298) · [Shared telemetry design](obliq_world_engine_blueprint.md#2-room-state-and-telemetrybus)
- Emit discrete events with a stable ID and a canonical frame. Quantize strike events to a defined musical subdivision, schedule harmonic changes on the phrase, and smooth continuous controls. Use per-voice spacing, threshold hysteresis, and cue budgets to keep the texture legible when the figure moves quickly.
- Keep audio-to-art effects secondary in this room. A small trace can follow a note’s decay. Hold that cosmetic layer out of the measured geometry so it won’t trigger new notes through its own reaction.
- Share the scene recipe, seed, canonical clock, and committed morphs. Guests can use separate cameras and reduced-motion presentation while listening to the same sequence of events. Let the operator briefly solo a mapping to hear what one motion is doing.

## First prototype and acceptance

Build one fixed composition with one original rack, three authored scene morphs, and three mappings. Start with line crossings, panel overlaps, and tension-to-filter. Add the prompt interpreter once those mappings are audible and the cue log replays.

1. An observer can point to a visible crossing and recognize the note it caused. Stopping crossings removes those notes while other layers continue.
2. The same seed and scene cue log reproduce the same strike events and harmonic changes. Changing frame rate or camera framing preserves the shared performance.
3. A scene prompt produces a clearly observable change in motion and a clearly audible change in phrasing or timbre.
4. A still or reduced-motion view remains usable, and the room stays readable with decorative readouts collapsed.

[Moss Creek reference implementation](obliq_first_playable_build_plan.md) · [Red Desert Relay spike](obliq_magenta_spike_plan.md)
