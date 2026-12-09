# Back up Obliq work

Use the `codex/obliq-checkpoint` branch for the room engine, Web player, tools, and production notes. Runtime assets such as the station image and licensed 808 one-shots travel with the source.

## Media backup

Keep the private media archive and its checksum together. The current verified copy lives under `_docs/obliq_backups/2026-12-08-49f44ab/`. Copy the archive and checksum to the owner's designated external drive or private versioned storage. Public GitHub contains the source and the [asset manifest](obliq_media_manifest.tsv).

The media archive holds the source recordings, original and reference-derived renders, editable openDAW projects, private inputs, and analysis results. The manifest maps important media to archive members, restore paths, hashes, and source or recipe. The archive's own manifest also enumerates the historical bounces and stage inputs.

## Restore the room and Listening Lab

1. Fetch the checkpoint branch from GitHub. The Git bundle beside the local media archive preserves the earlier local checkpoint and can be verified with `git bundle verify <checkpoint.bundle>`. Use a separate recovery branch if importing the earlier checkpoint.
2. Verify the media archive against its adjacent SHA-256 file. Inspect its member list before extracting into an empty directory. Its internal `Obliq-backup-manifest.json` lists each member's byte count and SHA-256.
3. Restore the four original MP4s named in [the media manifest](obliq_media_manifest.tsv) to `_docs/obliq_magenta_spike/references/`. The December checkpoint archive stores these files under the original `.cache/relay-references/` paths. The local dev server prefers the durable path and accepts the original paths from older checkouts.
4. Restore the associated reference excerpt, render, and editable project to their recorded paths under `_docs/obliq_magenta_spike/`. For Telemetry use the three `telemetry` artifacts in the media manifest and [the reconstruction runbook](obliq_magenta_spike/telemetry-reset/WAV_RECONSTRUCTION.md). Historical experiments may expect their original stage paths. Restore only the needed stage inputs.
5. Use [the room build commands](../packages/oblique-web/README.md) to regenerate WASM and openDAW bundles. Serve Listening Lab locally and check that the restored reference and render both load.

The private archive covers the Obliq notes, original recordings, editable projects, renders, and historical experiment inputs and scripts. It includes the modified Cubed experiment sources. Re-downloadable model weights, Python environments, browser profiles, generated web builds, and toolchains are excluded. This archive contains third-party references for private comparison.

## Share the download cache

Run new local model and package downloads through [the cache launcher](../packages/oblique-web/scripts/obliq-download-cache.py). It gives uv, pip, Hugging Face Hub and Xet separate subdirectories under one root, `.cache/obliq-downloads`. The default budget is 8 GiB. A job must declare how much space it expects to add. The launcher serializes jobs, checks the reservation against the budget and volume space, and reports actual use afterward. The reservation depends on the size estimate, so check the download before selecting it.

```sh
python3 packages/oblique-web/scripts/obliq-download-cache.py status
python3 packages/oblique-web/scripts/obliq-download-cache.py run --reserve-gib 7 -- \
  hf download mlx-community/Qwen2-Audio-7B-Instruct-4bit --revision c65570002626f41b4dc08b7b54f42f99f3e82e7f
```

The [TinyMU model files](https://huggingface.co/AndreasXi/TinyMU/tree/0735fc5) are available at revision `0735fc5`. Its [pinned bootstrap](obliq_magenta_spike/audio-ears/tinymu/bootstrap.sh) records the Python dependencies. TinyMU's [SmolLM2 weights](https://huggingface.co/HuggingFaceTB/SmolLM2-135M/tree/93efa2f097d58c2a74874c7e644dbc9b0cee75a2) used revision `93efa2f097d58c2a74874c7e644dbc9b0cee75a2`. The prior Magenta file inventory is archived at `.cache/obliq-magenta/model-files.json`. The browser's source dependencies are pinned in `package-lock.json` and the engine's `Cargo.lock`.

| Local experiment | Verified core package versions |
| --- | --- |
| Qwen audio | Python 3.11, mlx 0.32.5, mlx-audio 0.6.9, huggingface-hub 2.6.0, transformers 5.26.0 |
| Magenta | Python 3.12, magenta-rt 2.0.3, mlx 0.31.1, numpy 2.3.5, scipy 1.18.1, soundfile 0.14.0 |

Keep new recordings, approved renders, authored rack files, and analysis results under the durable project paths before replacing an experiment. Clear specific disposable downloads when switching models, with the next download's size in view. Older Python environments and historical scripts can still use their existing paths until those experiments are migrated.
