# openDAW Waveshaper on Relay’s acid stem

The openDAW 0.0.192 offline engine rendered the same eight-second dry Open303 stem twice in headless Chromium. A Tape track played the stem at its original 48 kHz speed through the stock Waveshaper. A used 0% mix. B used Hardclip, +20 dB input, −14 dB output, and 65% wet. The test project disabled the output maximizer. The two bounces are matched to −20 LUFS with constant gain. [Waveshaper manual](https://opendaw.studio/manuals/devices/audio/waveshaper)

- A · Waveshaper bypass ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `waveshaper-bypass.wav`)
- B · openDAW Waveshaper Hardclip ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `waveshaper-hardclip.wav`)
- Measurements ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `metrics.json`)

At matched loudness B measured **9.32 dB higher from 4–10 kHz** and **3.68 dB lower from 2.5–8 kHz**. Those overlapping bands respond differently because the strongest changes occur above the lower part of the spectrum. Both clips are stereo and 384,000 frames long. This comparison is the isolated acid voice, so it can expose the effect without masking from the kick or hats.

From the repository root, use the existing local openDAW SDK, Chrome, and the prepared dry stem at `.cache/obliq-mir/relay-open303-dry.wav`.

```sh
bash docs/obliq_magenta_spike/metro-tone/opendaw/build.sh
node .cache/obliq-waveshaper-proof/run-headless.mjs .cache/obliq-waveshaper-proof
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/metro-tone/opendaw/measure.py
```

## Clip 1 acid-house audition

The headless openDAW session uses the existing dry Open303 take on Tape. The take keeps the accents and slides, and openDAW adds a slow 1–4 kHz resonant EQ sweep and Tanh overdrive. A Vaporisateur holds F minor. Separate Playfield tracks play the round Fischer 808 kick and low-passed hats, with the offbeat hats slightly louder than the tucked swung hits. Native stereo Delay and Dattorro Reverb share a dark return, and a Tanh Waveshaper rounds the mix peaks.

The dry instruments and the effects return route through the same automated bus. The kick routes directly to the master, so it carries through from 4.4–4.8 and 7.5–8 seconds. The verifier compares those sections to a kick-only render and matches the eight-second mix to Tone G using constant gain. WAV ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `clip-one.wav`) · Measurements ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `clip-one-metrics.json`) · [Listen against Tone G](http://127.0.0.1:4175/listening-lab/?compare=clip-one)

Run from the repository root with the same openDAW SDK, Chrome, and prepared dry source as the Waveshaper audition.

```sh
bash docs/obliq_magenta_spike/metro-tone/opendaw/build-clip-one.sh
node .cache/obliq-clip-one/run-headless.mjs .cache/obliq-clip-one
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/metro-tone/opendaw/finish-clip-one.py
```

## Filtered turnaround pilot

The [reference-loop plan](../../../obliq_audio_reference_loop.md) uses the first Clip 1 break as a controlled experiment. The first cutoff pass used 1.1, 1.7, and 2.5 kHz. All three attenuated the upper band more than the chosen target. The refined pass tried 3.3, 4.1, and 5 kHz. The scorer picked 5 kHz with an 8.06 dB reduction at 2.5–8 kHz and about 0 dB change at 400–1,200 Hz during the measured part of the turnaround. The audition measures −17.02 LUFS against −17.01 for the hard-mute version. Filtered audition WAV ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `clip-one-turnaround.wav`) · All scores ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `turnaround-metrics.json`)

```sh
VITE_OBLIQ_TURNAROUND_PILOT=1 bash docs/obliq_magenta_spike/metro-tone/opendaw/build-clip-one.sh
node .cache/obliq-clip-one/run-headless.mjs .cache/obliq-clip-one
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/metro-tone/opendaw/score-turnaround.py
```
