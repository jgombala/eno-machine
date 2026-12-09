# Red Desert Relay Magenta spike

December 4, 2026

**Deliverable.** One eight-bar, drumless metallic synth layer generated with Magenta RealTime 2 from Obliq’s composer MIDI, plus a mix over our own drums. The test is offline and independent of the Moss Creek openDAW playback spike.

[Red Desert Relay creative brief](obliq_opendaw_spike_plan.md#separate-creative-brief--red-desert-relay) · [Moss Creek openDAW scope](obliq_opendaw_spike_plan.md#spike-scope) · [Four user stories](obliq_moss_creek_next_slice.md)

## Input and render

1. Export eight bars from the existing seeded composer as a MIDI motif and a matching note-event trace. Keep Red Desert Relay’s provisional 132 BPM in 4/4. Map from the composer’s existing beat positions onto that grid so no change to Moss Creek’s runtime tempo is needed. Render or reuse our original kit on that same grid.
2. Use the MRT2 Small checkpoint for the first Apple Silicon test. Pin code and checkpoint, feed note onsets and holds through the supported MIDI or note-conditioning interface, and explicitly enable drumless generation. Ask for a short, gated metallic synth with a narrow, dark room sound. Save the raw output, render settings and seed. The model estimates note timing at its frame rate. The bar grid and drum timing remain fixed in the mix. [MRT2 technical overview](https://magenta.withgoogle.com/magenta-realtime-2) · [MRT2 model card](https://huggingface.co/google/magenta-realtime-2)
3. Align the capture to the composer’s downbeat and trim the working print to eight bars. At 132 BPM this is about 14.545 seconds, or 698,182 samples at 48 kHz. Keep any tail separately. Level-match against the drums-only mix. Audition the raw synth before adding any grid-locked gate or EQ, then print one combined stereo comparison.

## Acceptance

- Keep the source `.mid`, event trace, drum bed, solo synth, and combined mix together. Record sample rate, tempo, seed, model and settings, and how the downbeat was aligned.
- Listen for meaningful motif following, a clear chopped texture, strong drum transients, and breathing room for the kick. Check the solo generation for stray percussion, measure headroom, and report alignment problems. Regenerating from a seed is a distinct test from replaying the saved print.
- Advance to a live test only if the layer earns its place musically. The live test can use an audio track in openDAW later. This offline comparison requires neither an openDAW session nor shared playback.

## How to use the research

The attached *MusicLM* paper demonstrates that a melody supplied as audio can steer a generated passage while text supplies a style. That suggests a useful listening test here. Keep the composer’s motif fixed and judge whether the rendered layer keeps it recognizable while the timbre changes. The actual experiment uses MRT2’s separate MIDI and drumless controls. [MusicLM, Appendix C](https://arxiv.org/abs/2301.11325) · [MRT2 note and drum conditioning](https://magenta.withgoogle.com/magenta-realtime-2)

## Parallel work for the spikes and four user stories

This session has four total slots, including the lead. Run three implementation lanes alongside the lead. Assign one owner per shared interface and give the isolated experiments their own directories.

| Lane | Starts independently | Handoff or dependency |
| --- | --- | --- |
| **Magenta experiment** | Export the composer fixture, generate the synth, and produce the A/B mix. | Hands a MIDI fixture and WAVs to the lead. The experiment works independently of openDAW playback and the live room. |
| **Moss Creek openDAW** | Qualify the richer rack, live knobs, and kit swap in its private harness. | Hands the playback clock, telemetry and two-receiver results to the lead. The product room can proceed on the current player while this backend is evaluated. |
| **Immersion and Creek Voices** | Story 1 adds viewport and monitor fullscreen. Story 2 exposes the first rack controls using a shared control contract. | Owns the room view and rack-control integration. Land the presentation change separately from shared control behavior. |
| **Lead and next available lane** | Own the shared cue and room-access contracts early. Reuse Jackson’s safe invite and suggestion behavior for story 4. Research structured morphs for story 3 in parallel. | Wire guest playback onto the committed timeline. Turn on LLM proposals once the typed morph and review/apply path are stable. Product acceptance joins two browsers, validates controls, and checks that approved proposals are applied once. |

Release order remains immersive controls, shared Moss Creek, then model-backed text proposals. The two audio spikes have their own acceptance gates. Production audio routing is decided from the evidence.

## First render

Rendered locally with MRT2 Small, `magenta-rt` 2.0.3, MLX 0.31.1, and Google’s model files at revision `010aa0d`. The export identifies MLX 0.31.1. MLX 0.32.5 rejected it, so the successful run uses the matching version. [Upstream import error](https://github.com/magenta/magenta-realtime/issues/103)

The experiment passed 17 distinct lead onsets from Obliq’s MIDI trace and supplied the model’s drumless token on every generated frame. The raw synthesis took 8.32 seconds after the model initialized. Compare the original drum bed, the aligned synth, and the mix:

- Drums-only reference ([private artifact](obliq_backup_and_cache.md#media-backup), `relay_drums_reference.wav`)
- Aligned Magenta synth layer ([private artifact](obliq_backup_and_cache.md#media-backup), `relay_synth_aligned.wav`)
- Stereo mix ([private artifact](obliq_backup_and_cache.md#media-backup), `relay_mix.wav`)
- MIDI motif ([private artifact](obliq_backup_and_cache.md#media-backup), `relay_motif.mid`) · [Input provenance](obliq_magenta_spike/INPUTS.md) · Render settings ([private artifact](obliq_backup_and_cache.md#media-backup), `relay_synth.json`) · Mix metrics ([private artifact](obliq_backup_and_cache.md#media-backup), `relay_mix_metrics.json`)

The three listening files are 48 kHz stereo and exactly 698,182 frames. In the synth capture, the strongest nearby envelope rises lagged the MIDI by a median of 70 ms. The audition advances the synth by 3,360 samples and uses a 110 Hz high-pass filter to make room for the kick. The mix peaks at −7.55 dBFS. Keep the raw take for further audition and use the recorded alignment as a setting for this render. Motif recognizability, sound character, and any stray drum-like content are listening-review criteria.
