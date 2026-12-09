# Relay acid drive and filter comparison

All three bounces cover the same four bars at 120 BPM, from 0:12 to 0:20 of the
Open303 production audition. Compare A to B for drive, then B to C for filter
movement. The score, recorded 808 kit, and existing stereo delay and plate return
are common to all three.

| Clip | Acid voice | Mix loudness | True peak |
| --- | --- | --- | --- |
| A · Current Open303 ([private artifact](../../obliq_backup_and_cache.md#media-backup), `tone-a.wav`) | Original dry Open303 tone | −16.99 LUFS | −3.32 dBTP |
| B · Parallel drive ([private artifact](../../obliq_backup_and_cache.md#media-backup), `tone-b.wav`) | Adds asymmetric saturation to the dry synth, with the low end outside that parallel path | −16.99 LUFS | −3.23 dBTP |
| C · Drive and filter envelope ([private artifact](../../obliq_backup_and_cache.md#media-backup), `tone-c.wav`) | Keeps B's drive and gives accented notes a fast, deeper filter sweep | −17.03 LUFS | −4.29 dBTP |

The level-compensated dry synth has 3.17 dB more energy from 1.8 to 6.5 kHz
in B and 5.07 dB more in C, relative to A. C uses an approximately 3 ms rise,
43 ms decay, and up to 1.5 kHz of additional cutoff movement before resonance
and the filter respond. Regular notes receive a shallower sweep than accented notes.

These are original sound-design experiments prompted by the reference. The
cached Metro recording supplied a listening and analysis target. The three
clips use Obliq's own notes, instrument, and kit. Measured levels ([private artifact](../../obliq_backup_and_cache.md#media-backup), `metrics.json`)

## Hat arrangement

D · Drive, filter envelope, and building hats ([private artifact](../../obliq_backup_and_cache.md#media-backup), `tone-d.wav`) keeps the synth,
kick, clap, and effects from C. The opening four seconds leave space around
sparse closed hats. At 0:04 the second phrase adds offbeat open hats and short
closed accents, with a pickup into the last bar. The pattern uses the Relay kit
and its own accents. Compare C and D to hear the arrangement change.
Matched loudness and hat measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `hat-metrics.json`)

## Hard clipping

E · Hard-clipped acid ([private artifact](../../obliq_backup_and_cache.md#media-backup), `tone-e.wav`) adds an asymmetric hard-clipped return to
D's dry acid signal. The return uses 16× input drive, clipping at 192 kHz,
and anti-aliased downsampling to 48 kHz. A band-pass keeps the return focused
between 1.6 and 10.8 kHz. The acid voice is matched by RMS before mixing.
The same kick, hats, notes, and wet effects run underneath.

Compared with D, E has 3.51 dB more 2.5–8 kHz and 5.19 dB more 4–10 kHz in
the dry acid voice. In the full mix those bands rise by 2.51 dB and 3.04 dB.
The full-mix 35–110 Hz band falls by 0.96 dB after whole-mix loudness matching.
E measured −17.00 LUFS and −4.78 dBTP. Hard-drive measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `hard-metrics.json`)

## Kick-ducked acid space

F · Kick-ducked acid space ([private artifact](../../obliq_backup_and_cache.md#media-backup), `tone-f.wav`) adds a stereo delay and plate return
carrying only E's acid voice. The notes, dry acid, 120 BPM kit, existing echoes,
and master chain are the same as E. This uses the fixed Relay kick grid as the
trigger. The new return falls to 6% at each kick, recovers with a 75 ms release,
and ducks over the final 9 ms before the next hit. A 165 Hz high-pass keeps the
added return away from the kick sub. F measured −17.01 LUFS against E's −17.00.
Between kicks, the full mix gained 0.93 dB at 180–500 Hz and 0.51 dB at
2.5–8 kHz. Timing and band measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `space-metrics.json`)

From the repository root, rebuild using the existing Open303 source, local
Magenta Python environment, and FFmpeg.

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/metro-tone/render.py
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/metro-tone/render.py --hat-study
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/metro-tone/render.py --hard-study
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/metro-tone/render.py --space-study
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/metro-tone/render-low-mid.py
```

## Low-mid layer audition

Tone G adds a sustained pitched voice to Tone F. Each kick triggers ducking
on the dry voice and its short stereo delay. The layer gains energy between
kicks and follows the room lead's pitch class in live Relay. The same DSP
renders the isolated addition for the offline A/B, where the held notes fit
Tone F's phrase. The existing score, 808, Open303, and wet mix are the base.

F, G, and the Metro reference all measure −17.01 LUFS. G adds 11.8 dB at
180–500 Hz in the 110–420 ms windows after each kick. The 35–110 Hz band in the
full mix changes by −0.27 dB after level matching. Relay's **Low-mid texture**
level controls the new layer during playback.

A/B and measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `low-mid-metrics.json`)
