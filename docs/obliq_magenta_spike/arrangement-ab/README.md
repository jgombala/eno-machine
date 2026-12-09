# Red Desert Relay phrase audition

Both 32-second clips use the Fischer 808 drum bed at 120 BPM. The kick lands
on every quarter note. Both masters measured −16.0 LUFS after a single gain
adjustment per clip. A peaks at −2.42 dBTP and B peaks at −2.36 dBTP.

- A — Open303 reference ([private artifact](../../obliq_backup_and_cache.md#media-backup), `A_open303_reference.wav`) is the earlier production audition.
- B — Phrase and answer ([private artifact](../../obliq_backup_and_cache.md#media-backup), `B_phrase_and_answer.wav`) revisits the acid score and automation
  on the same Open303 synth. Bars 1–4 establish the motif and leave gaps for a short
  metallic answer. Bars 5–8 introduce a denser figure and open the filter. Around
  0:18 the acid line drops away for a bar while the kick and stereo answers continue.
  From 0:22 the line builds back to the final phrase.

B combines changes to arrangement, automation, and texture. It tests whether this
musical direction works as a whole. A follow-up can mute the texture and audition
the arrangement and gesture changes independently. The render belongs to the
offline audition. Loudness and peak measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `metrics.json`) · Spectral comparison ([private artifact](../../obliq_backup_and_cache.md#media-backup), `spectral-comparison.png`)

From the repository root, use the local Python environment with NumPy and SciPy.
The render reuses the installed Open303 source, Fischer samples, and plate IR
from the earlier production audition, plus FFmpeg and Clang.

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/arrangement-ab/render.py
```
