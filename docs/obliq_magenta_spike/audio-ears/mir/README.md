# Local audio evidence for Obliq

The same eight-second Metro and Relay excerpts run through three local stages.
FFmpeg decodes the audio. Harmonic/percussive median masks estimate sustained
pitched material and short transients. Basic Pitch proposes note events, and
MusicCoCa compares audio embeddings. Use the measured event windows and a
matched audition to judge a rack change. Results ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `metro-relay.json`)

## What the pilot can measure

The 200 KB Basic Pitch Lite checkpoint recovered 25 of 25 programmed note-ons
on the dry Open303 fixture within a ±75 ms pitch-and-time match window. It
returned two extra candidates and a 4.6 ms median absolute onset error among
the matches. The matching pitch range was MIDI 31–55. This test covers one
isolated eight-second phrase. The Metro mix yields provisional pitch events,
including octave ambiguity after filtering. Model activation scores are used
as evidence, without interpreting them as a probability. Calibration ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `open303-note-check.json`) · [Basic Pitch](https://github.com/spotify/basic-pitch)

After loudness alignment, the median harmonic 2.5–8 kHz level between drum
hits is −39.7 dBFS in Metro, −44.7 dBFS in Relay D, and −40.5 dBFS in Relay E.
These figures describe the specified windows after approximate separation.
They support the harder acid-drive audition. MusicCoCa ranked the baseline
ahead of D and E for whole-clip similarity to Metro. The embedding and the
targeted spectral measurement answer different questions. Matched chart ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `hard-drive-spectrum.png`)

## Where an audio language model fits

Add a local model that describes timestamped excerpts after the current
measurement stage. Evaluate whether it recognizes the hat entry, distinguishes
gain-matched drive and envelope changes, and grounds each observation in a
time range. Keep the rack update as a typed proposal for audition. TinyMU is
the first candidate. Its author release contains 2.41 GB of model files before
dependencies, above the available disk space during this pilot. The installed
local tools ran without another dependency install or audio upload. [TinyMU paper](https://arxiv.org/html/2604.15849v1) · [Released files](https://huggingface.co/AndreasXi/TinyMU/tree/main)

## Run

With the existing audio environment, run from the repository root. Basic Pitch
and MusicCoCa both take actual decoded audio. The first measurement stage can
run on its own by omitting the two model options.

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/audio-ears/mir/analyze.py \
  --pitch-model .cache/obliq-mir/nmp-0.4.0.tflite \
  --musiccoca .cache/obliq-magenta/home/magenta-rt-v2/resources/musiccoca
```
