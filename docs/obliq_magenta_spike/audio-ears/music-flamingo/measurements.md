# What Metro still carries between kicks

Comparison of the actual eight-second stereo WAVs in the Listening Lab. Metro, Relay F, and Relay G each measure −17.01 LUFS. The spectrum comes from the local PCM, with an approximate harmonic/percussive split. Beat-relative windows start at 0.020 seconds in Metro and at zero in Relay.

| Listen for | Metro | Relay G |
| --- | ---: | ---: |
| Median 180–500 Hz harmonic energy across 20 ms windows | −36.4 dBFS | −30.4 dBFS |
| 10th percentile of 2.5–8 kHz harmonic energy | −45.9 dBFS | −55.5 dBFS |
| 90th percentile of 2.5–8 kHz harmonic energy | −36.1 dBFS | −34.7 dBFS |
| 500 Hz–2.5 kHz median within-beat rise, early to late | +11.6 dB | +6.6 dB |
| 8–14 kHz percussive energy on median offbeat, second half | −30.0 dBFS | −43.1 dBFS |

At **about 4.6–4.7 seconds**, the 2.5–8 kHz band averages −31.8 dBFS in Metro's full mix and −78.6 dBFS in the corresponding Relay G window. G returns to −29.2 dBFS at the next offbeat. This gap appears even without the approximate separation. At **about 4.25–4.35 seconds** and the next offbeats, Metro has a brighter percussive layer. Both tracks have an increase in that band in the second half.

G's sustained low-mid layer fills in the body, and its brightest moments already meet or exceed the reference in the measured band. The remaining difference is the high and upper-mid texture that stays audible through the gaps and the way that texture evolves across beats. A staggered sound or short, filtered return could fill those gaps.

## Gemini’s blind spectrogram comparison

Gemini saw Relay F on the left and Metro on the right. Its description of a brief F dropout around 4.4–4.8 seconds and sharper Metro offbeats agrees with the audio in the narrower windows below. The spectral shapes leave the exact sources and processing uncertain. F’s documented signal chain includes an overdriven acid return and a kick-ducked delay and plate return. [Tone F render notes](../../metro-tone/README.md)

| Measurement | Relay F | Metro | Relay G |
| --- | ---: | ---: | ---: |
| 2.5–8 kHz in the full mix about 4.6–4.7 s | −80.4 dBFS | −31.8 dBFS | −78.6 dBFS |
| Estimated 500 Hz–2.5 kHz harmonic energy in the same window | −61.4 dBFS | −37.4 dBFS | −35.7 dBFS |
| Median 8–14 kHz offbeat energy, estimated percussive component, second half | −42.8 dBFS | −30.0 dBFS | −43.1 dBFS |

G fills in the 500 Hz–2.5 kHz gap in this beat. The remaining lull starts above it. [F and Metro](http://127.0.0.1:4175/listening-lab/?compare=metro-tone-f&t=4.5) · [Metro and G](http://127.0.0.1:4175/listening-lab/?compare=metro-low-mid&t=4.5)

## Stereo waveform check

These windows use the same absolute timestamps in all three WAVs. Stereo levels average the power in the two separately filtered channels. Mid and side use half the channel sum and difference, respectively.

| Window | Relay F | Metro | Relay G |
| --- | ---: | ---: | ---: |
| 4.63–4.71 s, 2.5–8 kHz stereo | −78.17 dBFS | −29.37 dBFS | −77.03 dBFS |
| 4.63–4.71 s, 2.5–8 kHz mid | −80.34 dBFS | −31.53 dBFS | −78.49 dBFS |
| 4.63–4.71 s, 2.5–8 kHz side | −82.21 dBFS | −33.44 dBFS | −82.47 dBFS |
| 4.76–4.84 s, 2.5–8 kHz stereo | −27.90 dBFS | −29.04 dBFS | −28.18 dBFS |
| 4.76–4.84 s, 8–14 kHz stereo | −37.84 dBFS | −28.26 dBFS | −38.12 dBFS |

There is little 2.5–8 kHz energy in either Relay channel just before the offbeat. Metro has energy in both mid and side during that gap. At the offbeat, the two mixes reach similar 2.5–8 kHz levels, and Metro still has more energy from 8–14 kHz. The stereo waveform supports testing the timing and tone of a return. The exact processors behind Metro remain uncertain.

## Arrangement check against the raw-audio descriptions

The F comparison presents Relay on the left. The G comparison presents Metro on the left. Use the selected track names to map any blind labels to files.

Metro’s second-half offbeats gain 15.6 dB relative to the first half in the median 8–14 kHz percussive estimate. Relay F and G each gain 10.2 dB in the same comparison. Metro’s 120 BPM pulse is steady while the upper percussion builds. At the end, both Relay mixes have a weaker upper-mid gap near 7.6 s and recover on the 7.75 s offbeat. The eight-second files end around this phrase boundary, so the endpoint alone gives limited evidence about the arrangement beyond it.

## Music Flamingo results

NVIDIA’s Hugging Face Space received the two matched eight-second Metro and Relay G WAVs separately with the same prompt and generic filenames. The answers put the first kick at 1.5 and 1.95 seconds. Both clips have a kick every half second from the start. A second test supplied the known kick pattern and concatenated seconds 4–6 of each mix with a half-second gap. It attributed a brighter synth texture to Relay in the supplied window, where the PCM shows the opposite in the upper mids. Use the PCM for time and frequency claims from this comparison. Blind responses ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `space-results.json`) · Focused response ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `focused-result.json`)

The published Music Flamingo model config sets the feature extractor’s sample rate to 16 kHz. Those inputs cannot represent the 8–14 kHz band in the stereo checks. [Processor configuration](https://huggingface.co/nvidia/music-flamingo-2601-hf/blob/main/processor_config.json)

Run the analysis from the repo root using the existing Obliq Magenta environment. Measurements ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `measurements.json`)

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/audio-ears/music-flamingo/measurements.py
```
