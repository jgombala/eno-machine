# Red Desert Relay sound comparison

All prints use the same 16 seconds from the native rack at 120 BPM, seed
`52445231`, and the same drum kit, pitches, accents, slides, envelopes,
filter settings, and synthetic feedback trace. The first eight seconds have
zero visual motion. The rest uses a 30 Hz replay of a 1.6-second sweep between
0.075 and 0.275. Red, blue, and luminance are held at 0.5. Playback files are
48 kHz stereo, 24-bit PCM. A constant gain per file matches integrated
loudness. No mastering compressor or additional limiter was applied.

| File | Device change | Integrated loudness | True peak |
| --- | --- | ---: | ---: |
| 01 Baseline ([private artifact](../../obliq_backup_and_cache.md#media-backup), `relay_01_baseline.wav`) | Existing saw/pulse pair and stereo reverb | −16.00 LUFS | −4.29 dBTP |
| 02 Waveform ([private artifact](../../obliq_backup_and_cache.md#media-backup), `relay_02_waveform.wav`) | Adventure Kid rounded saw and pulse on the acid voice | −16.00 LUFS | −4.02 dBTP |
| 03 EMT 140 plate ([private artifact](../../obliq_backup_and_cache.md#media-backup), `relay_03_emt140.wav`) | Captured EMT 140 replaces the existing reverb on the synth send | −16.01 LUFS | −4.29 dBTP |

The two single-cycle waveforms were phase-aligned, band-limited, and RMS
matched to the original oscillator tables before they fed the existing acid
filter. The upper synth keeps its original waves. The plate render uses the
baseline synth send and dry bus with the current rack gain curve. Its wet
return was RMS-matched to the baseline wet return, with the same master
limiter after the mix. The drum chain remains dry. These comparisons run
offline. The live rack retains its existing device settings.

## Sources

- **Adventure Kid / Kristoffer Ekstrand**, CC0 1.0. The sources are
  `AKWF/AKWF_bw_sawrounded/AKWF_R_asym_saw_09.wav` and
  `AKWF/AKWF_bw_squrounded/AKWF_rAsymSqu_09.wav`.
  [Snapshot](https://github.com/KristofferKarlAxelEkstrand/AKWF-FREE/tree/8de90bf94376670947369e69de0af6b9fbd19286)
- **Greg Hopkins**, Creative Commons Attribution. The recording is
  `emt_140_medium_2.wav`. The render removes the initial near-silent frames
  and adjusts the return gain.
  [Original collection](https://hopkinsmedia.services/ir) · [Sample mirror](https://oramics.github.io/sampled/IR/EMT140-Plate/)

The input assets are cached locally in `.cache/relay-ab/`. Run the
[render harness](../render_relay_ab.py) with Python, NumPy, SciPy, FFmpeg,
and the pinned room Rust toolchain.

```sh
python docs/obliq_magenta_spike/render_relay_ab.py \
  .cache/relay-ab/AKWF_R_asym_saw_09.wav \
  .cache/relay-ab/AKWF_rAsymSqu_09.wav \
  .cache/relay-ab/emt_140_medium_2.wav \
  _docs/obliq_magenta_spike/sound_ab
```
