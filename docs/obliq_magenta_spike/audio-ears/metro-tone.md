# Metro Acid tone study

This compares the cached stereo mix of Greedin's *2 AM metro acid* with seconds
12–20 of Obliq's Open303 production audition. Both excerpts use 120 BPM. The
analysis uses 40 ms time-frequency windows, aligned to the repeating downbeat
attack at 20 ms in Metro and the known score clock in Obliq. Measurements omit
the windows around the kick and the strongest bright offbeat. Percussion tails
and any other layers still contribute.

The table shows 2.5–8 kHz energy relative to 300 Hz–2.5 kHz. Comparing the two
bands within each mix makes the result independent of overall playback gain.

| Time after downbeat | Metro | Open303 audition |
| --- | ---: | ---: |
| 100–150 ms | −2.5 dB | −19.0 dB |
| 150–215 ms | −5.0 dB | −19.0 dB |
| 340–390 ms | −7.5 dB | −9.6 dB |
| 390–455 ms | −8.4 dB | −14.5 dB |

The upper energy in Metro persists beyond the initial transient. The difference
between mixes is greatest in the first half of the beat. At 1.13 seconds in Metro,
about 63% of the 2.5–4.2 kHz energy sits within 14 Hz of an integer multiple of
roughly 164 Hz. Those narrow windows occupy about 17% of the band. This is
consistent with a pitched source contributing to the bright sound. In that same
passage, the high partials lose about 2 dB relative to the middle partials over
50 ms. Pitch tracking is approximate in a busy mix.

A brighter transient that narrows over a short interval is a useful target for
the acid voice. Try a faster filter-envelope decay and test saturation on the
synth alone at matched output level. The measurements cannot uniquely recover
the waveform, filter implementation, or location of any distortion. Saturation,
resonance, and layers beneath the riff could each contribute to the result.

## Hat-like change after two bars

The first strong new bright offbeat is around 4.28 seconds in the clip. Comparing
the first eight beats with the next eight, mean 8–14 kHz power during 255–305 ms
after each downbeat jumps from −37.0 to −23.5 dBFS. The 3–6 kHz band rises by a
smaller 4.7 dB in the same window. From 4 seconds onward, the 6–10 kHz peak lands
265 ms after the downbeat on all eight beats. The 8–14 kHz mid-channel signal
loses about 12 dB by 300–320 ms compared with its peak at 260–270 ms, and the
stereo side is about 17 dB below the mid near that peak.

The early half already has weaker bright activity around the offbeat. The later
rise and regular timing support a hat-like layer becoming prominent after two
bars. The mix leaves the sample identity and the cause of the change uncertain.
For an original arrangement, keep the four-on-the-floor kick and bring in
short, mostly centered hats after two bars, with the brightest attack peaking
roughly 10–15 ms after the eighth-note offbeat.

Measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `metro-tone.json`) · [Greedin reference](https://www.instagram.com/reel/DdMYmpMOP0U/)

To reproduce from the repository root:

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/audio-ears/metro-tone.py
```
