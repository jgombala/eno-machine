import { AnimationFrame } from "@opendaw/lib-dom";
import { DefaultObservableValue, Option, UUID } from "@opendaw/lib-std";
import { WavFile } from "@opendaw/lib-dsp";
import { InstrumentFactories, ProjectSkeleton } from "@opendaw/studio-adapters";
import { AudioFileBox } from "@opendaw/studio-boxes";
import { AudioWorklets, GlobalSampleLoaderManager, GlobalSoundfontLoaderManager, OfflineEngineRenderer,
  Project, ProjectBundle, ProjectMeta, ProjectProfile, SampleService, SampleStorage, SoundfontService, Workers } from "@opendaw/studio-core";
import { WasmEngine } from "@opendaw/studio-core-wasm";
import workersUrl from "@opendaw/studio-core/workers-main.js?worker&url";
import processorUrl from "@opendaw/studio-core-wasm/wasm-processor.js?url";
import offlineWorkerUrl from "@opendaw/studio-core-wasm/wasm-offline-worker.js?worker&url";

const rate = 48000;
const tempo = 100;
const tracks = [
  ["Low pressure", "low.wav", "18ca5237-5657-452a-8f6b-d1b968105353"],
  ["Midrange oscillators", "mid.wav", "274a113c-37d4-4337-bf08-fea1e29eee97"],
  ["High-frequency resynthesis", "texture.wav", "db103300-c28e-4f52-83cb-c02fc260cc81"],
] as const;

async function capture(name: string, data: ArrayBuffer) {
  const response = await fetch("/capture/" + name, { method: "POST", body: data });
  if (!response.ok) throw new Error("Capture failed for " + name);
}
async function verify() {
  const config = await fetch(import.meta.env.BASE_URL + "project.json");
  if (!config.ok) throw new Error("Missing reconstruction project configuration");
  const { frames } = await config.json();
  if (!Number.isSafeInteger(frames) || frames <= 0 || frames % 30 !== 0) throw new Error("Invalid project frame count");
  const seconds = frames / rate;
  const ppqn = frames / 30;
  const meta = (name: string) => ({ name, duration: seconds, bpm: 0, sample_rate: rate, origin: "openDAW" as const });
  const context = new AudioContext({ sampleRate: rate });
  let source: Project | undefined;
  let reopened: Project | undefined;
  try {
    await context.resume();
    AnimationFrame.start(window);
    await Workers.install(workersUrl);
    WasmEngine.install({ processorUrl, offlineWorkerUrl, wasmUrl: import.meta.env.BASE_URL.replace(/\/$/, "") });
    if (!await WasmEngine.ensureReady(context)) throw new Error("openDAW WASM engine did not load");
    const storage = new GlobalSampleLoaderManager({ fetch: async uuid => {
      const row = tracks.find(track => track[2] === UUID.toString(uuid));
      if (!row) throw new Error("Unknown stem");
      const response = await fetch(import.meta.env.BASE_URL + row[1]);
      if (!response.ok) throw new Error("Missing stem " + row[1]);
      const audio = WavFile.decodeFloats(await response.arrayBuffer());
      if (audio.numberOfFrames !== frames || audio.frames.length !== 2) throw new Error("Invalid stem audio");
      return [audio, meta(row[0])];
    } });
    const env = { audioContext: context, audioWorklets: new AudioWorklets(context),
      sampleService: new SampleService(context), sampleManager: storage, soundfontService: new SoundfontService(),
      soundfontManager: new GlobalSoundfontLoaderManager({ fetch: async () => { throw new Error("Unexpected SoundFont"); } }) };
    const project = Project.fromSkeleton(env, ProjectSkeleton.empty({ createDefaultUser: true, createOutputMaximizer: false }));
    source = project;
    project.editing.modify(() => {
      project.api.setBpm(tempo);
      project.timelineBox.loopArea.enabled.setValue(false);
      for (const [name, , id] of tracks) {
        const unit = project.api.createInstrument(InstrumentFactories.Tape, { name });
        unit.audioUnitBox.volume.setValue(0);
        const audioFileBox = AudioFileBox.create(project.boxGraph, UUID.parse(id), box => box.fileName.setValue(name));
        project.api.createNotStretchedRegion({ boxGraph: project.boxGraph, targetTrack: unit.trackBox, audioFileBox,
          sample: meta(name), position: 0, duration: seconds, name, gainInDb: 0, disableQuantize: true });
      }
    });
    await Promise.all(tracks.map(row => storage.getAudioData(UUID.parse(row[2]))));
    const profile = new ProjectProfile(UUID.generate(), project, {
      ...ProjectMeta.init("Obliq · WAV spectral reconstruction"),
      description: "Editable three-track resynthesis built from measured oscillator and spectral envelopes.",
      tags: ["Obliq", "resynthesis"],
    }, Option.None);
    const bundle = await ProjectBundle.encode(profile, () => {});
    await capture("reconstruction.odb", bundle);
    const stored = new GlobalSampleLoaderManager({ fetch: async uuid => {
      const [audio, , metadata] = await SampleStorage.get().load(uuid);
      return [audio, metadata];
    } });
    reopened = (await ProjectBundle.decode({ ...env, sampleManager: stored }, bundle)).project;
    const mix = await OfflineEngineRenderer.renderSection(reopened, Option.None,
      { type: "song", label: "WAV spectral reconstruction", key: "spectral-study", start: 0,
        end: ppqn, tail: false, passes: 1 }, new DefaultObservableValue(0), AbortSignal.timeout(22000), rate);
    if (mix.numberOfFrames !== frames || mix.frames.length !== 2) throw new Error("Invalid render");
    await capture("openDAW-float.wav", WavFile.encodeFloats(mix));
    return { seconds, rate, stemCount: tracks.length, reopenedProject: true };
  } finally {
    reopened?.terminate();
    source?.terminate();
    await context.close();
  }
}
verify().then(result => Object.assign(window, { result }), error => {
  Object.assign(window, { failure: error.stack ?? String(error) });
  console.error(error);
});
