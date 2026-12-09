# TinyMU comparison of Metro Acid and Relay

The first run uses the eight-second Metro excerpt and Relay E, the hard-drive
mix. The two mono inputs are gain-matched to −17 LUFS before Opus transport.
The worker decodes both to 32 kHz PCM, loads one pinned TinyMU checkpoint, and
asks the same three questions about the sound, texture, and arrangement. The
runner emits the model's responses as JSON. It clears the input environment
after copying the clips. The job needs no published dataset or exposed port.

Run the [bootstrap](bootstrap.sh) on `python:3.11-slim` with the [runner](runner.py)
source passed as its first argument. Set `OBLIQ_TINYMU_THREADS=8` on a `cpu-upgrade`
worker and a 20-minute job timeout. Supply base64 chunks under
`OBLIQ_METRO_0`, `OBLIQ_METRO_1`, and so on, and `OBLIQ_RELAY_0`,
`OBLIQ_RELAY_1`, and so on, as private job inputs. Keep the transport out of logs.
[Official model code](https://github.com/xiquan-li/TinyMU) · [Hugging Face job configuration](https://huggingface.co/docs/hub/en/jobs-configuration)

After billing was enabled, the compare job ran under `heliosinnov`. The service
rejected the larger transport payload, so the submitted clips use 24 kbps Opus
with both excerpts decoded to eight seconds. The resulting clip levels are
−17.02 and −16.99 LUFS. Local spectral evidence uses the original files.
[Hugging Face job](https://huggingface.co/jobs/heliosinnov/6b132f015f905d9800573344)

## Result

The job completed with all six responses. On the texture question, TinyMU
described Metro as dense and enveloping and Relay E as distorted. That broadly
agrees with the stronger between-hit floor and body seen in Metro's source
audio. On the arrangement question, TinyMU described an effects fade in Metro
and repeated its description of Relay. It did not identify Metro's measured
bright offbeat entrance. Its Metro caption also proposed a female vocal that
this test did not independently verify. Treat its descriptions as hypotheses
whose timing and instrument claims need separate checks. Full responses ([private artifact](../../../obliq_backup_and_cache.md#media-backup), `results.json`)

Compare the model's descriptions with the [measured FX evidence](../mir/metro-fx.md).
Metro's sustained high-band floor and low-mid body are stronger, and its midrange
grows between kicks. The [kick-keyed space audition](http://127.0.0.1:4175/listening-lab/?compare=kick-space)
keeps Relay E's performance and adds a filtered acid delay and plate return.
This is a test of a possible effect routing. The stereo reference leaves the
original routing ambiguous.
