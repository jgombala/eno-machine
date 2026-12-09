# Telemetry overdrive study

## Listening decision

Jeff rejected the isolated Cubed pair as worse than the earlier mixes. It verifies that the Waveshaper changes the signal in openDAW. The solo test removed the relationship between the low end and the driven layer that the listening feedback had identified. Keep the pair as a renderer check. Any production candidate needs a level-matched full-mix comparison with Telemetry.

Use 8.4–10.14 seconds of the original excerpt as the first comparison. It captures the lead-in, the low-end break and the return. Listen for the rough upper texture becoming more exposed as the low end recedes and settling back when it returns. In the 9.12–9.54 second window, the shared-echo mix’s 32–62 Hz band is 13.8 dB louder than the reference and its 1.8–7 kHz band is 3.6 dB quieter. Stereo side energy from 180 Hz to 7 kHz is −42.2 dBFS in both. These readings use the original stereo files, with both full excerpts gain-matched to −23 LUFS before measuring the window. They point to the relationship between the bass break and the driven layer as an issue to fix in context. The exact hardware, routing and effect chain in the source remain unknown.

## What to borrow from production practice

Roland publishes a midrange 303 phrase before and after BOSS OD-1 overdrive. The drive makes the quieter portions of the phrase more present and adds upper harmonics. Roland follows it with tone shaping and optionally stereo delay. Ableton’s Overdrive similarly lets a producer select what hits the nonlinear stage, then shape the result. In openDAW, Revamp can prepare the signal and Waveshaper provides separate input gain, curve, wet mix, and output trim. These controls let us change the distortion at the same playback level. [Roland’s paired examples](https://articles.roland.com/using-synths-with-roland-cloud-boss-effects-pedals/) · [Ableton Overdrive](https://www.ableton.com/en/live-manual/12/live-audio-effect-reference/#overdrive) · [openDAW Waveshaper](https://opendaw.studio/manuals/devices/audio/waveshaper)

The last Telemetry audition summed several sources into OpenRB, band-limited the signal and set the return to −18 dB. A bypass check confirmed that the plug-in worked. In the loudness-matched full mix, enabling it increased average 3.5–7 kHz energy by 0.14 dB and the RMS of the on-minus-off signal sat 23.8 dB below the enabled mix. The return moved parts of the midrange, while most of the upper-band energy stayed the same. Dusso Labs’ exact chain remains unverified. Shared-return settings ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-shared-return-metrics.json`)

## Isolated openDAW bench

Both clips use the same 14.4-second, 100 BPM Cubed take, including cutoff automation, the note overlaps that create slides, and accents. The shared Revamp pass uses an 85 Hz high-pass and a 6.5 kHz low-pass. The driven take uses the stock Waveshaper Asymmetric curve as an insert at +24 dB input, 100% wet and −6 dB output trim. The dry take bypasses Waveshaper. A constant gain adjustment matches the stereo WAVs for comparison.

| Level-matched change with drive enabled | Roland OD-1 demonstration | openDAW Cubed bench |
| --- | ---: | ---: |
| Peak-to-RMS ratio | −10.87 dB | −12.54 dB |
| Average 3.5–7 kHz energy | +14.41 dB | +4.22 dB |

For each pair, match integrated LUFS with gain alone, then measure the mean square of the summed-to-mono signal in the 3.5–7 kHz band with a third-order Butterworth bandpass at 48 kHz. Peak-to-RMS uses FFmpeg true peak and mono RMS. The Roland demonstration and the Cubed bench use different synth phrases. The measurements describe the change within each pair. The Cubed bench shows stronger peak rounding than the Roland example and a smaller upper-band lift, which is a reason to compare a pedal curve before committing to this sound.

## Full-mix break A/B

[Listen in the lab](http://127.0.0.1:4175/listening-lab/?compare=telemetry-break&v=3). A is Dusso Labs’ reference and B is the new openDAW full mix. The decks start at 7.8 seconds and loop to 10.8 seconds. Download either full 14.4-second WAV in the lab.

The 100 BPM score and OpenRB settings carry over from the shared-echo mix. The automation adds 10 dB of attenuation to the sub bus during the break and raises the shared drive return from −22 to −7 dB there. The raw render differs from the prior take by −147 dB RMS relative outside the break and its tails. The audition files match within 0.01 LU on the selected loop using gain alone.

| Band during 9.12–9.54 s | Telemetry | Prior mix | New mix |
| --- | ---: | ---: | ---: |
| 32–62 Hz | −52.36 dBFS | −38.67 dBFS | −52.34 dBFS |
| 1.8–7 kHz | −36.66 dBFS | −40.29 dBFS | −36.13 dBFS |

The readings verify the intended mix change. The A/B is for judging the sound of the distortion, its movement and the way the low end returns. Render measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-break-metrics.json`)

To reproduce with the previously prepared Telemetry assets and OpenRB bundle, run from the workspace root.

```sh
stage="$PWD/.cache/obliq-telemetry-break"
python=".cache/obliq-magenta/venv/bin/python"
compare="docs/obliq_magenta_spike/telemetry/compare-return.py"
"$python" "$compare" prepare-break
OBLIQ_TELEMETRY_STAGE="$stage" bash docs/obliq_magenta_spike/telemetry/build.sh
node "$stage/run-headless.mjs" "$stage"
"$python" "$compare" finish-break
```

## Brief rest before the break

[Listen to the revised A/B](http://127.0.0.1:4175/listening-lab/?compare=telemetry-pause&v=4). Jeff heard our pitched attacks as distinct keyboard notes and pointed out that the reference makes space before the break. In the reference, the upper texture dips around 8.9 seconds while the sub is still present. The previous mix’s pronounced midrange attacks continued into that space.

The revised mix uses pre-send gain automation to fade out the Cubed and tuned replies and lowers the detuned stereo voice. It softens the metal attacks through the transition. At 9 seconds, a short layer of filtered, seeded noise goes into the existing OpenRB drive and 79 ms stereo echo. That gives the break a rough tail without introducing a played pitch. Both mixes measure −20.00 LUFS from 7.8 through 10.8 seconds. The original groove is preserved outside the transition. Render measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-pause-metrics.json`)

Jeff confirmed the pattern and pause are right and said the sound landscape still differs substantially from Telemetry. Keep the note timing, rest and bass return as the control. The next production comparison needs to change the voices and how their tails sit together.

To reproduce, use `.cache/obliq-telemetry-pause` as the stage and `prepare-pause` and `finish-pause` in the commands above. Keep the previous `break-focus` raw capture for the regression comparison.

## Signal path and room mix

In the current audition, Cubed and the break texture route their full outputs into the shared drive return. The low-mid motor, pitched replies and metal hits each send a portion and keep a direct path. The return runs input EQ, OpenRB distortion, a 79 ms stereo echo, output EQ and Dattorro reverb. The detuned stereo voice has its own reverb, and the sub has a direct path through the low-end bus to the main mix. The drive receives audio from those sources. A sidechain would pass a control signal, such as a kick envelope ducking a return. [openDAW bus routing](https://opendaw.studio/manuals/audio-bus)

For the next version, give each voice its own sound before the sends. For example, shape the motor with its own pre-EQ and overdrive, soften the metallic transients in their own channel, and adjust the diffuse texture’s decay independently. Give each voice separate send levels for short dark echo, longer reverb and any shared dirt. The room is the combined production. It owns the return effects, bus levels and phrase automation. The pattern supplies the events for accents, the rest, and the return of the bass. Compare changes on individual voices for diagnosis and judge them in the full mix.

## Individual instrument effects A/B

[Listen to the full-mix A/B](http://127.0.0.1:4175/listening-lab/?compare=telemetry-voices&v=5). A is Telemetry and B is the mix with individual instrument effects. The 100 BPM score, pre-break rest, bass automation and noise entering at 9 seconds use the previous audition’s pattern. The selected loop covers 7.8–10.8 seconds and both full renders are downloadable.

The motor has a separately filtered saturation path so the 40 Hz sub and the original motor line can keep their dry routing. Cubed gets Fold and Asymmetric Waveshaper followed by a dark echo. The tuned replies use a short echo and a narrow input band to soften the pitched attack. The metals have light Crusher and a small room tail. The unpitched break texture gets its own asymmetric drive and longer stereo tail, and the detuned bed gets its own diffuse delay and reverb. A low-level shared OpenRB return adds common space. This uses the industrial production ideas as direction and keeps the sound design on the openDAW devices. Settings and measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-room-voices-metrics.json`)

To reproduce, use `.cache/obliq-telemetry-voices` as the stage and `prepare-voices` and `finish-voices` in the commands above. Keep the `break-pause` raw capture so the finish step can verify sub timing against the approved pattern.

## Texture from the reference recording

The per-instrument effects audition still misses the sound Jeff is after. Keep the confirmed pattern and treat the two sounds that cross the break as separate production targets. In the reference, the brighter foreground retreats just before 9 seconds while a wide low-mid sound remains underneath. The gritty sound that comes forward after 9 seconds is concentrated much closer to the stereo center. The audition drains too much of the underlying stereo body before the break and spreads the grit farther across the stereo field.

| Measurement in the level-matched mixes | Telemetry | Latest audition |
| --- | ---: | ---: |
| 280–950 Hz side energy immediately before the break, 8.92–9.00 s | −43.3 dBFS | −59.2 dBFS |
| 280–950 Hz side energy during the sub break, 9.16–9.54 s | −40.2 dBFS | −53.2 dBFS |
| 2.8–7 kHz side energy relative to mid during that break | −27.3 dB | −10.5 dB |

Here `mid = (L + R) / 2` and `side = (L − R) / 2`. These are measurements of the supplied stereo recording and the playback-matched render. They show where energy sits and when it persists. The original sources and exact effect chain remain unknown.

Build the low-mid bed from a continuous sound with movement already in it, such as a stereo machinery recording, and let it carry through the pause. Treat the foreground grit as a separate, centered sound. Try a short scrape or driven raw instrument hit, and shape its swell and tail before adding space. Two concrete source candidates are Garuda1982’s recorded handcart and dslrguide’s rough axe-on-sheet-metal scrape, both marked CC0 on their author pages. Compare any source audition against the immediate lead-in and break before using it in a full room mix. [Handcart recording](https://freesound.org/people/Garuda1982/sounds/527309/) · [Rough Metal Scrape Textured](https://freesound.org/people/dslrguide/sounds/321485/)

Run `.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/telemetry/texture-profile.py` for the current reference and audition. Two optional paths select a different pair of aligned, level-matched clips. `--diagnostics .cache/obliq-telemetry/texture-targets` writes matching three-second WAVs for the stereo low-mid band and the centered upper band, with the same gain lift in all four. These filtered views still contain mixed sources.

## Listening Lab spectrum

The two FFT views display peak energy on a logarithmic frequency axis in hertz. The Log-mel view uses the same 2,048-sample Hann window and 4,096-point FFT, then projects stereo-average power onto 180 overlapping triangular mel bands and displays the band energies in decibels. Both decks always share the selected view, range and color scale. The charts discard phase, so stereo effects and exact signal chains require separate evidence. [Open the same A/B in log-mel](http://127.0.0.1:4175/listening-lab/?compare=telemetry-voices&view=mel&v=5) · [Mel spectrogram definition](https://librosa.org/doc/main/api/generated/librosa.feature.melspectrogram.html)

## OpenDAW effects and instruments to audition

| Device | What to try | openDAW route |
| --- | --- | --- |
| ZL Warm | Compare a dedicated distortion processor on the same shared return. | An upstream WebCLAP port exists. Verify the bundle with Obliq’s pinned headless SDK. [Port catalog](https://github.com/andremichelle/open-webclap#plugins) · [DSP project](https://github.com/ZL-Audio/ZLWarm) |
| ProCo RAT | Feed the existing motor and acid parts through a capture of a physical pedal. Start with one capture so the output is easy to compare at matched loudness. | Load a compatible `.nam` capture into Neural Amp. The pack contains 49 combinations of the pedal’s Distortion and Filter settings. The capture and its model variant need a headless test. [Roman Records capture pack](https://www.tone3000.com/tones/proco-rat-36551) · [Neural Amp manual](https://opendaw.studio/manuals/devices/audio/neural-amp) |
| EMT 140 plate | Give the driven layer a real plate tail with one shared reverb send. | Load a WAV impulse response into Convolver. Greg Hopkins publishes real EMT 140 captures with Creative Commons Attribution. Verify the SDK path and record attribution with the rack. [Hopkins plate captures](https://hopkinsmedia.services/ir) · [Convolver manual](https://opendaw.studio/manuals/devices/audio/convolver) |
| Surgeon | Generate an evolving metallic FM voice for the motor or upper texture. Its pitch and modulation lanes can move on different lengths. | A stock instrument documented for openDAW 1.1. Use its track-note mode to test a fixed score, or use its seeded patterns to evaluate generative variation. Verify availability in the SDK used by Obliq. [Surgeon manual](https://opendaw.studio/manuals/devices/instruments/surgeon) · [openDAW 1.1 release](https://buttondown.com/opendaw/archive/opendaw-11-is-out/) |
| Pearls | Make rough, tempo-synced tails from a send of the motor or percussion. | An MIT WebCLAP granular effect, with tempo sync, delay and reverb modes. Test host automation and reproducibility before using it in shared rooms. [Port catalog](https://github.com/andremichelle/open-webclap#plugins) |

## Evaluating a processor change

1. Use the new break mix as the control and preserve its score. Compare the lead-in, break and return at the same playback loudness.
2. Compare drive as a separate change in that mix. A pedal-only Neural Amp capture is one option. Keep the drive input the same for each processor and trim output levels before comparing. Use a bypass pass to verify the change, then judge whether the attack, grit and tail hold together in the full mix. [openDAW Neural Amp](https://opendaw.studio/manuals/devices/audio/neural-amp) · [Example ProCo RAT captures](https://www.tone3000.com/tones/proco-rat-36551)
3. Record the listening decision alongside the level and signal checks before promoting a candidate. Save the accepted curve or pedal capture, its version, input EQ, drive, output trim and send levels as reusable rack settings. Expose drive and send separately for room control.

Use the Roland before/after pair to establish what the lab can detect. Use the actual Telemetry reference and listening feedback to judge the tone, particularly between attacks. A loudness match, plug-in bypass check and spectrum make each iteration comparable. The listening decision belongs in the record alongside those measurements.

## Reproduce the isolated pair

Run from the workspace root with the same pinned openDAW SDK, Chrome, FFmpeg and Python environment as the full audition.

```sh
stage="$PWD/.cache/obliq-telemetry-drive"
mkdir -p "$stage/public"
printf '[{"id":"acid-drive","driveBenchDb":24}]\n' > "$stage/public/candidates.json"
OBLIQ_TELEMETRY_STAGE="$stage" bash docs/obliq_magenta_spike/telemetry/build.sh
node "$stage/run-headless.mjs" "$stage"
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/telemetry/match-drive-bench.py "$stage"
```

The output files are `cubed-dry-level-matched.wav` and `cubed-driven-level-matched.wav`. The measured playback levels were −23.01 and −23.00 LUFS. True peaks were −3.52 and −15.63 dBTP, respectively.
