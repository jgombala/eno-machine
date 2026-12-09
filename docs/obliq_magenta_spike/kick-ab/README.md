# Relay kick A/B

**A** is Relay's recorded Fischer 808. **B** is an original synthesized kick with
a longer pitch fall. The pitched body starts at 260 Hz and moves through 164 Hz
at 20 ms, 82 Hz at 60 ms, and 47 Hz at 140 ms. A short synthesized attack gives
the fall a clear downbeat. Both files last 440 ms and contain mono 32 kHz PCM16.
The target points come from low-band measurements of a mixed reference recording.
[Reference analysis](../audio-ears/beat-detail.md)

The check repeats each kick on 16 quarter notes at 120 BPM using the room's
48 kHz interpolation and nominal kick gain. The two kick transients have
different peak levels. Integrated loudness
is −20.25 LUFS for A and −20.27 LUFS for B, a difference of 0.02 LU. True peak is
−5.68 dBTP for A and −8.37 dBTP for B. Measured results ([private artifact](../../obliq_backup_and_cache.md#media-backup), `kick-match.json`)

The kick spectrogram ([private artifact](../../obliq_backup_and_cache.md#media-backup), `kick-spectrogram.png`) shows both isolated samples on the
same 0–440 ms, 30–500 Hz, and magnitude scales. Cyan markers on B identify the
pitch design targets. The heatmap comes from the audio samples.

Run from the repository root with Python, NumPy, SciPy, and FFmpeg. The workspace
environment currently has those already installed.

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/kick-ab/build-long-drop.py
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/kick-ab/plot-kicks.py
```
