# Telemetry reference audition

The input was `telemetry.mp4`, identical by SHA-256 to the cached Dusso Labs video. The audition uses the first 14.4 seconds, covering twelve repetitions of the established 1.2-second rhythmic cell. The bright attacks show a 150 ms division, which gives the openDAW arrangement a 100 BPM grid. The repeated low carrier is near 40 Hz. Around 9 seconds that carrier drops while the stereo layer continues. [Original post](https://www.instagram.com/reel/DeTB8NtTvOj/)

## What the rack plays

- A centered Vaporisateur sub tuned to 40 Hz, with a quieter 33.3 Hz tone underneath. Separately tunable resonances around 113 and 120 Hz create the motor character above it.
- A short tuned reply with a second, higher oscillator, plus two synthetic metal hits in Playfield. The hits use seeded noise and decaying resonances. Their eight-step pattern and accent levels live on the openDAW timeline.
- A detuned stereo Vaporisateur with a short Dattorro return. Its volume changes independently of the sub bus, so it stays audible when the sub dips.

The reference WAV appears only in the measurement and listening stages. The rack renders its own musical output from the synth configuration and generated hits.

## Listening and verification

[Reference and final audition](http://127.0.0.1:4175/listening-lab/?compare=telemetry-loop) · [Jump to the stereo reveal and sub break](http://127.0.0.1:4175/listening-lab/?compare=telemetry-loop&t=7.2) · [First pass and final audition](http://127.0.0.1:4175/listening-lab/?compare=telemetry-progress)

Each measurement pass adjusts the next patch using residual errors in band balance, high-frequency accents, sub pulse and break depth, or stereo lift. The scorer uses a weighted sum of errors with a true-peak term. Its value is specific to these traits and does not estimate a percentage of perceptual similarity. Parameters, levels, and scores ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-metrics.json`)

| Trait | Reference | First pass | Final |
| --- | ---: | ---: | ---: |
| Dominant sub | 40.01 Hz | 40.01 Hz | 40.01 Hz |
| Sub dip near 9 s | −21.52 dB | −4.89 dB | −21.26 dB |
| Stereo side relative to mid during the reveal | −20.00 dB | −52.41 dB | −21.10 dB |
| 180–500 Hz relative to sub | −20.74 dB | −30.55 dB | −23.63 dB |
| Targeted error score, lower is closer | 0 | 6.82 | 0.77 |

The final mix is within 1 dB of the reference in four of the five measured bands above the sub. The broad mono MusicCoCa check favored the first pass at both excerpt starts. Cosine similarity went from 0.397 to 0.315 at the start and from 0.349 to 0.242 starting at 6.4 seconds. Those scores do not measure stereo movement and were held out of candidate selection. The two A/B links expose that difference for listening.

## Reproduce

Run from the repository root with the pinned openDAW SDK in `.cache/relay-cubed`, Chrome, FFmpeg, and the local Magenta Python environment. `--source` selects a different local copy of the same Telemetry reference.

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/telemetry/compare-renders.py prepare
bash docs/obliq_magenta_spike/telemetry/build.sh
node .cache/obliq-telemetry/run-headless.mjs .cache/obliq-telemetry
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/telemetry/compare-renders.py propose
cp .cache/obliq-telemetry/public/candidates.json .cache/obliq-telemetry/dist/candidates.json
node .cache/obliq-telemetry/run-headless.mjs .cache/obliq-telemetry
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/telemetry/compare-renders.py refine
cp .cache/obliq-telemetry/public/candidates.json .cache/obliq-telemetry/dist/candidates.json
node .cache/obliq-telemetry/run-headless.mjs .cache/obliq-telemetry
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/telemetry/compare-renders.py finish
```

Run the optional `audit` action with the cached MusicCoCa weights to repeat the mono comparison.

## Distortion and overdrive

Two native openDAW passes send only the motor synth through a parallel distortion return. The return is filtered at 160 Hz and 3.4 kHz and follows the existing sub break. Waveshaper Asymmetric at +24 dB drive added 2.49 dB in the 180–500 Hz band relative to the sub, reaching within 0.40 dB of the reference. Fold at +21 dB with 8× oversampling added 4.41 dB in that band, going 1.52 dB past the reference. The bounces match the original within 0.02 LUFS and shift the overall sub by less than 0.24 dB. [A/B with the original](http://127.0.0.1:4175/listening-lab/?compare=telemetry-drive) · [Waveshaper and Fold](http://127.0.0.1:4175/listening-lab/?compare=telemetry-drive-fx) · Measured results ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-distortion-metrics.json`)

| Processor | Role in the rack | Evidence |
| --- | --- | --- |
| Waveshaper Asymmetric and Fold | Stock options for analog-style harmonic grit and metallic wavefolding | Rendered here using the pinned SDK. [Waveshaper](https://opendaw.studio/manuals/devices/audio/waveshaper) · [Fold](https://opendaw.studio/manuals/devices/audio/fold) |
| Signalsmith Crunch | General-purpose saturation with a portable plugin preset | MIT WebCLAP port from the openDAW cloud. Verified in the 48 kHz headless audition. [Cloud catalog](https://github.com/andremichelle/openDAW#webclap) · [Upstream DSP](https://git.signalsmith-audio.co.uk/Signalsmith-Audio/basics/src/branch/main/crunch.h) |
| OpenRB-338 Distortion | ReBirth-era acid distortion effect | The dedicated GPL-3.0-only port uses the 44.1 kHz engine internally and rendered successfully in our 48 kHz session. [Port and license](https://github.com/andremichelle/open-webclap#plugins) |
| Neural Amp with a pedal-only NAM capture | Capture the response of a specific overdrive pedal | TONE3000 supplies captures. The stock Neural Amp device also loads local NAM files. The capture would need its own headless audition. [Neural Amp manual](https://opendaw.studio/manuals/devices/audio/neural-amp) |
| Werkstatt | Original scripted drive with controls shaped for Obliq | Available as a stock device in the pinned SDK. Use it when the stock and plug-in options miss the required response. [openDAW news](https://opendaw.org/news) |

To repeat the native distortion passes after the main Telemetry render, run `prepare-drive`, rebuild with `build.sh`, run the same headless runner, and run `finish-drive`.

### WebCLAP audition

Both bundles loaded in openDAW SDK 0.0.192. The runner set the parameters in a worklet, copied those settings into a fresh offline graph, and rendered an enabled and bypassed pass for each effect. The original Telemetry rack and the WebCLAP variants use the same 14.4-second score. OpenRB Amount 78 and Shape 9 added 3.10 dB in the 180–500 Hz band relative to the sub. Signalsmith Crunch with Fuzz at 36% added 0.41 dB there. Both mixes matched the baseline within 0.01 LUFS. [Crunch vs. OpenRB](http://127.0.0.1:4175/listening-lab/?compare=telemetry-webclap) · [Reference vs. OpenRB](http://127.0.0.1:4175/listening-lab/?compare=telemetry-openrb) · Settings and bypass checks ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-webclap-metrics.json`)

Use the official [OpenRB bundle at the tested commit](https://raw.githubusercontent.com/andremichelle/open-webclap/b6635fbe5fb03b87153df86df2054f171ad9b214/site/public/bundled/openrb-distortion.wclap.tar.gz) and the [openDAW-hosted Signalsmith Basics bundle](https://assets.opendaw.studio/wclaps/9fd374d3-27ab-43cc-b7d3-45c248b95fa0.wclap). Place the archives in `.cache/obliq-telemetry/public/webclap` as `openrb.wclap.tar.gz` and `crunch.wclap.tar.gz`. Run `prepare-webclap`, rebuild, run the same headless runner, and run `finish-webclap`. The third-party binaries stay in the local audition cache.

### Shared distortion return

```mermaid
flowchart LR
    Sub["40 Hz sub and its break automation"] --> Mix["Main mix"]
    Bed["Stereo resonator"] --> Mix
    Motor["Motor, tuned replies and metal hits"] -->|Dry| Mix
    Motor -->|Sends| Sum["Shared return input"]
    Acid["Cubed accents, slides and cutoff sweeps"] --> Sum
    Sum --> Focus["Pre-drive EQ"] --> Drive["OpenRB Distortion"] --> Echo["Short stereo echo"]
    Echo --> Tone["Post-drive EQ and short room"] --> Return["Return fader"] --> Mix
```

The experiment compares the previous steady motor drive, a resonant Cubed input by itself, the shared return, and the shared return with a 79 ms echo. The shared variants sum before the distortion. The sub and stereo resonator have direct paths to the main mix. The return rides down 4 dB during the sub reveal and keeps audible texture through it.

The range in the 3.3–5.3 kHz band over a typical 1.2-second cell fell from 30.9 dB in the previous OpenRB render to 24.5 dB with the echo, against 18.3 dB in the reference. The shared return without the echo came closer to the rise and fall of the 900–1,700 Hz band, while the echo helped the upper texture carry. These are level-matched measurements, and the exact processing in the reference remains unknown. [Previous vs. shared and echoed](http://127.0.0.1:4175/listening-lab/?compare=telemetry-side-bus&v=2) · [Against the reference](http://127.0.0.1:4175/listening-lab/?compare=telemetry-side-ref&v=2) · [Single source vs. shared](http://127.0.0.1:4175/listening-lab/?compare=telemetry-side-routing&v=2) · [Isolate the echo](http://127.0.0.1:4175/listening-lab/?compare=telemetry-side-echo&v=2) · Measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-shared-return-metrics.json`)

With the OpenRB bundle in the local cache, run `compare-return.py prepare` in the same Python environment, rebuild, run the headless runner, and run `compare-return.py finish`.

The [overdrive study](overdrive-study.md) follows up on listening feedback with a producer’s before-and-after example, gain staging measurements and a level-matched Cubed bench.
