# What the reference waveforms reveal

I decoded the cached audio from four stereo mixes and compared 16 beats at 120 BPM. The analysis measures the 4.5–10 kHz attack envelope in 5 ms steps and folds a 40 ms time-frequency analysis over each beat. The Greedin references use the strongest repeated bright attack as a timing anchor. The rendered Open303 bounces use the known kick clock. Reported frequencies are rounded peaks of the mixed signal in 33–200 Hz. Measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `beat-detail.json`) · Common-scale spectrogram ([private artifact](../../obliq_backup_and_cache.md#media-backup), `relay-dual-reference.png`)

| Excerpt | Rhythm evidence | Low-frequency evidence |
| --- | --- | --- |
| Greedin, *2 AM metro acid* | A bright attack lands in the same 5 ms bin on all 16 half-second beats. The strongest bright pulse in the offbeat window is about 265 ms later. | About 164 Hz at 20 ms after the attack, 82 Hz at 60 ms, and 47 Hz from 140–200 ms. The recurring sweep and tail support a pitched kick/sub role. |
| Greedin, *12 AM intercom acid* | Also 120 BPM. The high attack is in the modal bin on 13 of 16 beats, with a bright offbeat around 255 ms. | The repeated sweep is visible but the later low peaks are less stable in the full mix. |
| Open303 A and B, seconds 12–20 | Both carry the fixed half-second kick pulse. Strong recurring highs sit roughly on the offbeat. | The dominant low peak is around 59 Hz at 20 ms and 50 Hz at 60 ms in both. The recorded 808 gets to the sub range earlier than the *Metro* sweep. |

In Dusso Labs’ *Wobbles*, the 30–90 Hz level falls about 47 dB from the opening to seconds 2–3.25. Over the same change, side-to-mid increases from about −23 dB to −2 dB. Pitched peaks around 233 and 209 Hz remain in that section before a renewed low-end hit. That supports using a wide pitched answer through a low-end break, or keeping the Relay drums fixed and giving the synth layers a similar change in density. [*Wobbles* reference](https://www.instagram.com/reel/Deo3kxCzNfi/)

A stereo master gives enough evidence to infer musical roles such as a falling kick, a bright offbeat, and a pitched harmonic phrase. A filter movement hypothesis becomes stronger when harmonic strengths change while their spacing stays stable. A moving fundamental instead suggests a pitch change. Echoes can appear as weaker repetitions of the same shape. Each inference can have multiple causes because instruments and effects share bands in the mix. The recording cannot uniquely determine a hardware model, exact cutoff and resonance settings, or the original routing. Use those measurements as targets for the named instrument and compare its individual stems against the mix. [Greedin Metro](https://www.instagram.com/reel/DdMYmpMOP0U/) · [Greedin Intercom](https://www.instagram.com/reel/DdrDo4_ulkx/)

Run this from the repository root with the existing NumPy, SciPy, and FFmpeg setup. The script reads the cached sources and writes the JSON beside this note.

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/audio-ears/beat-detail.py
```
