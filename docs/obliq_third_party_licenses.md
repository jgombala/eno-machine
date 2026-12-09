# Obliq asset licenses

| Packaged files | Redistribution basis |
| --- | --- |
| Open303 DSP under `packages/oblique-engine/vendor/open303/dsp/` | Robin Schmidt's pinned upstream revision `313bf0d9ade7c1dcb6b3a74f5ea1780a29d70074` uses MIT. Preserve the copyright, permission notice, and disclaimer. The accompanying notice identifies the pinned upstream source. [Upstream license](https://github.com/RobinSchmidt/Open303/blob/313bf0d9ade7c1dcb6b3a74f5ea1780a29d70074/License.txt) |
| `fft4g.c` alongside the Open303 DSP | Takuya Ooura permits redistribution and modifications, including commercial use, and asks for a package reference when modified. The local notice preserves the credit and link. [Ooura's license](https://www.kurims.kyoto-u.ac.jp/~ooura/fft.html#license) |
| WASI and LLVM runtime pieces linked into a browser build | The Open303 build collects the applicable runtime notices from `vendor/open303/runtime-licenses/` and emits them beside the WASM. Preserve that notice if publishing a build. [Build script](../packages/oblique-web/scripts/build-open303.mjs) |
| `kick.pcm`, `clap.pcm`, `closed-hat.pcm`, and `open-hat.pcm` | Michael Fischer's recorded 808 one-shots, repackaged by TidalCycles under CC0 1.0 at `85fbecf1bec32553395625ea659e2a56dfd7c0e1`. The [local notice](../packages/oblique-engine/assets/relay/NOTICE) maps each PCM file to its upstream WAV. [Pinned upstream license](https://github.com/tidalcycles/sounds-tr808-fischer/blob/85fbecf1bec32553395625ea659e2a56dfd7c0e1/LICENSE) |
| `long-drop-kick.pcm` | Original synthesized Obliq fixture. The generator uses the reference as a sound-design target and generates the PCM from oscillators and envelopes. [Generator](obliq_magenta_spike/kick-ab/build-long-drop.py) |
| `relay-station.webp` | Original generated room artwork. The WebP was encoded from the project-generated image. |

## Private reference material

The archived Dusso Labs and Greedin videos, extracted WAVs, reference-derived audio, editable projects carrying that material, and sample or IR downloads with uncleared redistribution terms belong in the private media backup. This includes the reference-fitted Telemetry and Intercom artifacts. The CC0 grant applies to the identified Fischer files. It does not cover unrelated recordings, presets, or impulse responses.

The full Strudel reference composition and its direct transcription, vendored research checkouts, and copied third-party API guides are kept with the local research. See [the backup instructions](obliq_backup_and_cache.md#media-backup) for recovery paths.
