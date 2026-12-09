# openDAW spike and techno room brief

Plan for review · December 4, 2026

**Decision to make.** Can one hosted openDAW instance play an evolving Obliq composition through a richer rack, respond to a control while the music is running, swap a drum kit on the chosen downbeat, and let two guests hear that same performance with synchronized visuals?

[Moss Creek build plan](obliq_first_playable_build_plan.md) · [Next-slice controls and collaboration](obliq_moss_creek_next_slice.md) · [World engine blueprint](obliq_world_engine_blueprint.md)

## Spike scope

Use Moss Creek at its existing 96 BPM with its existing seeded composer and scene. Create one richer rack with a rounded bass, wavetable pad, glassy lead, two contrasting drum kit presets, a resonant filter, a synced LFO, and a shared reverb. Route both kits from the same programmed drum events. Use one fixed seed and two preloaded kits so the test is about changing sound during playback. Clear rights for any samples used in the room.

Keep the spike in an isolated audio-provider harness alongside the current Moss Creek player. Use the existing composer twice, first to export a known event trace as the baseline and then to generate successive bars during the live test. The existing Rust module exposes the phrase logic internally, while its browser ABI exposes rendered output and controls. Add the smallest adapter for scheduled note events, with the same seed, roles, sample frames, velocity and gate. Preserve the composer and the current rack implementation. [Composer source](../packages/oblique-engine/src/score.rs#L121) · [Current engine boundary](../packages/oblique-engine/src/lib.rs#L135)

### Proposed path

```text
Existing Obliq composer ── frame-stamped notes ──┐
Creek Voices controls ─── frame-stamped cues ────┤
                                                ▼
                                  One openDAW project and audio clock
                                      │                      │
                                  Stereo mix            Timed telemetry
                                      │                      │
                             One encoded program             │
                                      └──────────┬───────────┘
                                         Both guests receive
                                      the mix and scene timing
                        Local 3D views follow audible room time
```

- **Rack host.** Start with the official openDAW SDK template in a pinned headless Chromium process. Use explicit track and device bindings for note scheduling, control ramps, and kit selection. Evaluate third-party MCP for authoring the rack and exporting a reference render. Scheduled playback goes through a narrow SDK adapter. Confirm the pinned version can output continuous audio and that the target controls are available while transport runs. [openDAW SDK template](https://github.com/andremichelle/opendaw-headless) · [openDAW engine architecture](https://github.com/andremichelle/openDAW/blob/main/introduction.md) · [Third-party MCP capabilities](https://pypi.org/project/opendaw-mcp/)
- **Controls.** Expose two live knobs first. Brightness maps to the pad’s cutoff and Space to reverb wetness. Coalesce drag updates and apply short frame-stamped ramps to avoid zipper noise. For the kit test, preload both kits, schedule the active kit change on the next eligible bar, and let the outgoing kit’s tails decay. The bass and motif continue.
- **Media and visuals.** Capture one stereo master before per-guest volume changes. Start with one low-latency WebRTC program feeding both guests, with the room scene rendering locally. Map audio media timestamps to the canonical room frame and send telemetry with that frame. Each browser samples the visual bus at its estimated audible playhead. Instrument actual output because receiver jitter and hardware can shift playout. An identifiable audio marker and a matching rendered flash establish the offset during tests. Hold the pixel feedback input constant at first. Reintroduce one shared recorded feedback trace after mix and visual timing pass. [WebRTC receiver timing](https://www.w3.org/TR/webrtc/#rtcrtpreceiver-interface) · [WebRTC statistics](https://www.w3.org/TR/webrtc-stats/)
- **Scope.** One renderer, one room, two independent listening clients, one host control surface, and two kit presets. Reuse the Moss Creek UI, shader inputs, and room cue vocabulary. This spike uses a private test entry point with no public broadcast or production catalog rollout. Confirm openDAW and all asset rights before any broader deployment. openDAW documents AGPL and commercial licensing options. [openDAW licensing](https://github.com/andremichelle/openDAW#dual-licensing-model)

## Acceptance and measurements

These are proposed test gates. Record the exact software versions, hardware, audio outputs, network conditions, and where each timing observation was taken.

| Test | Pass condition |
| --- | --- |
| **Same composer** | Compare a seeded note/event trace with the current engine’s trace. The same pitches, roles, musical onset positions, and durations reach the DAW. Start live generation from the same score. Log that the DAW keeps playing fresh bars through multiple phrases without intervention. |
| **Live knob changes** | A sweep of Brightness and Space produces the intended audible change with no restart or abrupt clicks. Measure control input to DAW output separately from input to guest playback. Aim for ≤150 ms p95 input-to-guest response on the agreed regional test path as a provisional target. |
| **Bar-aligned kit swap** | Approve a swap during playback. Automated source capture confirms the first scheduled hit on the target downbeat uses the new kit, with no dropped or duplicated first hit. The old tail decays and bass and lead retain their positions. Repeat immediately before and after the scheduling cut-off. |
| **Two guests, one mix** | Two separate browsers subscribe to the same published program. Record the source mix and both receiver outputs. Align the recordings using the test markers and compare groove, kit onset, and audible content. Measure inter-guest onset skew separately from host control delay. Aim for ≤20 ms p95 on the wired reference setup and report regional-network results separately. Use timestamp and content comparisons for encoded audio, since codec compression and jitter correction can change sample values. |
| **Local visual sync** | In both clients, compare the same distinctive drum accent or test marker to a corresponding scene flash. Target ≤50 ms p95 absolute audio/visual offset, measured at output with a synchronized capture when possible. Confirm visual timing stays usable after a late join and a reconnect. Log audio jitter-buffer delay and telemetry lateness. |
| **Stability and capacity** | Record a 30-minute two-client session with repeated knob sweeps and kit changes. Capture underruns, late cues, CPU and memory per active room, warm/cold start, and delivered bitrate. Interrupt one guest’s connection and verify the other keeps playing. Use those results to estimate the cost of running multiple active room renderers. |

### Evidence and decision

Produce a before/after rack audition, versioned rack fixture, source and receiver captures, timing log, and a short report with failures and reproduction steps. Run the clean local tests first, then repeat shared playback under controlled jitter and loss.

- **Live runtime candidate.** Advance openDAW for more shared-room testing if the rack sounds materially richer and the control, kit, sync, and resource tests support it.
- **Authoring and offline rendering.** If the DAW is musically useful and live timing or delivery misses the gates, evaluate it for rack design, stems, and playable asset generation. Keep the existing room player as the live reference.
- **Inconclusive.** If continuous audio works but the audio-clock mapping or license path is unclear, document the unresolved dependency and isolate the next proof before making a runtime commitment.

## Separate creative brief · Red Desert Relay

Use the existing [Red Desert Relay starter](../packages/oblique-api/src/index.ts#L195) as a seed for a second, original room. Imagine a desert communications station at night, with tall black signal masts, dust passing through narrow amber light, and pale city glow on the horizon. Let the big architecture stay calm while relay lights, glass, and reflections respond to the music. The visual direction is provisional until the Instagram reference has been reviewed.

| Musical element | Starting idea to audition |
| --- | --- |
| **Tempo and drums** | Try 132 BPM with a firm four-on-the-floor kick, metallic offbeat hats, and a short broken percussion fill across phrase boundaries. |
| **Bass and synth** | A narrow, pulsing low end with a choppy gated wavetable voice above it. Try a sixteenth-note gate with periodic gaps and a slower LFO changing the filter or table position. |
| **Form** | Build intensity through density and register. Introduce a distant signal motif, strip the arrangement to kick and pulse, then bring back the motif with a changed rhythm or register. |
| **Space and visual cues** | Keep kick and sub centered. Put short reflections on the rhythmic synth and a long, restrained tail on distant signals. Let the gated synth drive relay lights, the kick shape surface highlights, and the slower LFO move dust and glass. |

When the reference is available, analyze a segment with a steady groove and, ideally, a transition. Identify tempo, onset spacing, swing, kick and hat patterns, bass movement, tonal material, saturation and filtering, gate envelope, and the placement of dry and reverberant elements. Use waveform and spectrogram evidence to support what the mix reveals, and label instrument or plugin identifications as hypotheses. Turn those traits into an original rack patch, rhythm grammar, and scene mapping.

This pass defines the experiments and creative direction for review. Implementation starts after the plan is agreed.
