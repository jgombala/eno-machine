# Obliq Cubed + Fischer 808 rack

Open the editable project bundle ([private artifact](../../obliq_backup_and_cache.md#media-backup), `obliq-cubed-fischer-808.odb`) in openDAW. It contains two bars to audition, a Cubed monophonic synth, and a Playfield with five embedded Nano pads. The project plays the full kick in the first bar and a short decay version in the second. The clap and hats are shared between kits. The openDAW runtime adapter takes fresh bars from the Obliq composer at 120 BPM. Accents use the score's MIDI velocities, and note overlap carries Cubed slides. [Cubed manual](https://opendaw.studio/manuals/devices/instruments/cubed)

The editable bundle and the local renderer share one rack definition. The current mixer defines nine normalized controls. The synth exposes cutoff, resonance, envelope modulation, decay, and accent. The drums expose kick, clap, and hi-hat gain, plus the original or tight kick. The adapter schedules the kit at the first unscheduled bar and prompt cues at four-bar phrase boundaries. The shared player owns the image-motion layer and receives the openDAW transport frame for phase alignment.

The underlying kit is Michael Fischer's 1994 Roland TR-808 sample set. The checked-in manifest records the pad-to-note assignment, input and converted SHA-256 digests, and source. The tight kick uses a shortened, tapered edit of the same kick recording. [Fischer samples and license](https://github.com/tidalcycles/sounds-tr808-fischer/tree/85fbecf1bec32553395625ea659e2a56dfd7c0e1)

## Local verification

Build with the installed SDK from the [Cubed spike](../cubed/README.md). Set `OBLIQ_OPENDAW_SDK` to the directory containing the installed SDK if it lives outside `.cache/relay-cubed`. The pinned direct version is `@opendaw/studio-sdk@0.0.192`. The builder uses Python 3, Node, and Vite from that SDK installation.

```sh
bash docs/obliq_magenta_spike/shared-rack/build.sh
node docs/obliq_magenta_spike/shared-rack/run-headless.mjs
```

The SDK serves locally from `.cache/obliq-stock-rack/dist` under `/room/generated/opendaw/` with cross-origin isolation. The checker uses local Chromium, optionally set by `OBLIQ_CHROME_BINARY`. It exports and reopens the bundle through the openDAW SDK, renders the original and a cutoff variation, then checks live scheduling and transport. The export, four-second preview, and metrics are saved in `.cache/obliq-stock-rack/captures`.

The installed openDAW SDK and WASM packages are AGPL-3.0-or-later. The generated adapter is a private loopback integration for this slice. Any broader distribution of the renderer needs a licensing and deployment decision. [openDAW source and license](https://github.com/andremichelle/opendaw)
