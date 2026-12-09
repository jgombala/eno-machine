# Metro and Relay E between the kicks

The same eight-second excerpts were normalized to −17 LUFS and aligned to the
120 BPM kick grid. The harmonic/percussive split is approximate. These numbers
measure energy in the audio and do not isolate an effects return.

| Harmonic mid measurement | Metro | Relay E |
| --- | ---: | ---: |
| 2.5–8 kHz, quiet 20 ms bins, P10 | −45.9 dBFS | −66.8 dBFS |
| 2.5–8 kHz, loud 20 ms bins, P90 | −36.1 dBFS | −35.0 dBFS |
| 180–500 Hz, median 20 ms bin | −36.4 dBFS | −50.0 dBFS |
| 500 Hz–2.5 kHz, 20–70 ms after kick | −41.3 dBFS | −38.5 dBFS |
| 500 Hz–2.5 kHz, 345–445 ms after kick | −30.7 dBFS | −38.6 dBFS |

Metro holds more high-frequency energy during quiet moments, even though the
loudest windows are similar. It also has more sustained low-mid body. Its
harmonic midrange rises by about 10.6 dB between the early and late phases of
the beat. The same band in Relay E stays within 0.1 dB between those windows.
The late window is louder than the early window on all 16 beats in Metro,
with a median within-beat rise of 11.6 dB. That happens on 8 of 16 beats in
Relay E, with a median rise of 0.2 dB.
Across the full excerpt, stereo side-to-mid energy is −17.1 dB in Metro and
−18.9 dB in E. Raw measurements ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `metro-fx.json`)

One useful audition would hold the dry mix fixed and add a short, filtered
distortion-and-ambience return that continues between notes. Feed only that
return with a kick-triggered ducking envelope and test its recovery through
the beat. Compare a separate pass with a quiet low-mid layer answering the acid
line. The reference supports testing those ideas. The stereo master leaves the
instrument layers, reverb, distortion stage, and trigger routing ambiguous.

Run `metro-fx.py` using the same local Python environment as the
[MIR pilot](README.md). Both input clips stay local.
