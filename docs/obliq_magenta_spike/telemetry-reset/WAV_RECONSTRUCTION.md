# Reconstructing a reference WAV in openDAW

The pipeline takes a local recording and returns a loudness-matched reference WAV, a self-contained openDAW project, the WAV bounced from that project, and a report. It keeps the source file outside the project. Each of the three audio tracks contains newly synthesized samples.

## Algorithm

1. **Prepare the excerpt.** Decode to 48 kHz stereo and choose a common loudness target with headroom. The project uses a 100 BPM editing grid, and its clips use seconds so the source tempo plays at its original speed. An optional focus window gives a break or another passage its own comparison.
2. **Reconstruct the texture.** Analyze mid and side STFT magnitudes and start from seeded noise. Iteratively reconstruct the magnitude profile with generated phase.
3. **Reconstruct the low end and mids.** Estimate complex envelopes for a bank of oscillators on 72 Hz centers, sample their controls every 2 ms, and generate the oscillator audio. The complex controls carry source phase. This closely reconstructs the reference's bass and midrange. Blend that result with the generated upper texture.
4. **Fit the energy across time and frequency.** Alternate between matching the target log-mel power intervals and rebuilding one continuous waveform with overlapping windows. Check each checkpoint using the Listening Lab's worker. Keep the strongest checkpoint based on the weakest of the fitted views.
5. **Render in openDAW.** Split the result into complementary low, mid, and high audio tracks. Embed the stems in an `.odb`, reopen it through the openDAW SDK, and bounce that project. Score the **exported WAV** against the reference on the same 320 × 180, 32 Hz–16 kHz log-mel grid. The 99% gate applies to exact cells across the full clip and each selected focus window, with a second check that excludes cells silent on both sides. A shifted log-mel crop and the log-frequency FFT view are reported independently.

The code for the oscillator bank, magnitude fitting, and stem splitting is in [reconstruct.py](../../../packages/oblique-web/scripts/spectral-reconstruction/reconstruct.py). [render.ts](../../../packages/oblique-web/scripts/spectral-reconstruction/render.ts) performs the openDAW render. [score.mjs](../../../packages/oblique-web/scripts/spectral-reconstruction/score.mjs) calls the Listening Lab worker directly.

## Run a new excerpt

Use FFmpeg, Python 3.12 with the pinned [requirements](../../../packages/oblique-web/scripts/spectral-reconstruction/requirements.txt), Node.js 22.12 or newer, Chrome or Chromium, and openDAW SDK 0.0.192 with Vite. The repo's existing SDK installation is `.cache/relay-cubed/node_modules`. Use `--node-modules` for another location and `OBLIQ_CHROME_BINARY` for a different Chromium installation. On the project Mac, the existing `.cache/obliq-magenta/venv/bin/python` has the required Python packages.

```sh
.cache/obliq-magenta/venv/bin/python packages/oblique-web/scripts/spectral-reconstruction/run.py \
  /path/to/reference.wav --start 0 --seconds 8 --focus 2.6 2.8 \
  --output .cache/example-reconstruction --require-match
```

Inputs with an FFmpeg-readable audio stream work too. The command accepts a 0.5–30 second excerpt and a new output directory. Use `--fit-iterations` when a clip needs additional refinement. `--require-match` exits with status 2 if the post-openDAW result misses the threshold or the loudness difference exceeds 0.08 LU. The candidate and scores stay in the given output directory for inspection. The command never adds an audition to the Listening Lab.

## Telemetry verification

The reference and published bounce have different SHA-256 hashes and 99.99935% of their sample values differ. Summing the three embedded openDAW tracks recreates the published stereo bounce to within about `1.2e-7` full scale. The 30–120 Hz band nearly nulls at −96 dBFS because the oscillator model carries reference phase. The independently phased 3.5–15.5 kHz band has a zero-lag correlation of about −0.01 with the reference. These checks describe a close **reference-derived reconstruction**. They do not establish independent instrument design or a new composition. Waveform and project audit ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-spectrum-provenance.json`)

The winning Telemetry search used an independently phased mid/side magnitude reconstruction, a preliminary mel fit, and several overlap-add refinements to seed the upper texture. The oscillator-bank blend and 90 iterations of final log-mel fitting followed. The actual openDAW bounce cleared 99.92% across 0–14.4 s and 99.36% over 7.8–10.6 s on the specified log-mel views. The generic command starts from seeded noise. Different initialization or analysis views can produce different scores. The self-contained project preserves the exact stems used for the published bounce. Comparison and alternate-view scores ([private artifact](../../obliq_backup_and_cache.md#media-backup), `telemetry-spectrum-match.json`) · Original openDAW reconstruction project ([private artifact](../../obliq_backup_and_cache.md#media-backup), `obliq-telemetry-spectrum.odb`)

The saved runner reproduced every sample of the published Telemetry bounce using the retained texture checkpoint at `.cache/obliq-telemetry-density/continuation-120.float.wav` with `--texture-seed`, `--fit-iterations 90`, and `--focus 7.8 2.8`. That checkpoint is local cache. The published project already embeds the final audio tracks.

## Greedin's 12 AM Intercom Acid

The same pipeline started from noise without a saved Telemetry seed. It processed the first eight seconds of Intercom Acid with 160 phase iterations, 300 log-mel fitting iterations, and a 2.6–5.4 s focus window. The actual openDAW bounce matched 99.905% of all full-clip log-mel pixels and 99.313% of the selected window. Ref and bounce differ by 0.002 LU. The shifted window and the log-frequency FFT had 75.446% and 79.377% exact pixel matches, respectively. [Level-matched A/B](http://127.0.0.1:4175/listening-lab/?compare=intercom-spectrum&view=mel&t=2.6) · Measurements ([private artifact](../../obliq_backup_and_cache.md#media-backup), `measurements.json`) · Editable openDAW project ([private artifact](../../obliq_backup_and_cache.md#media-backup), `obliq-intercom-reconstruction.odb`)
