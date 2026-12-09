import { AnimationFrame } from "@opendaw/lib-dom";
import { DefaultObservableValue, Option, UUID } from "@opendaw/lib-std";
import { AudioData, WavFile } from "@opendaw/lib-dsp";
import { ProjectSkeleton } from "@opendaw/studio-adapters";
import { AudioUnitBox, WaveshaperDeviceBox } from "@opendaw/studio-boxes";
import {
  AudioWorklets, GlobalSampleLoaderManager, GlobalSoundfontLoaderManager, OfflineEngineRenderer,
  Project, ProjectBundle, ProjectMeta, ProjectProfile, SampleService, SampleStorage, SoundfontService, Workers,
} from "@opendaw/studio-core";
import { WasmEngine } from "@opendaw/studio-core-wasm";
import { OPENDAW_SDK_VERSION } from "@opendaw/studio-sdk";
import workersUrl from "@opendaw/studio-core/workers-main.js?worker&url";
import processorUrl from "@opendaw/studio-core-wasm/wasm-processor.js?url";
import offlineWorkerUrl from "@opendaw/studio-core-wasm/wasm-offline-worker.js?worker&url";
import { bpm, buildScore, duration, gritSample, gritSampleId, rate, seconds } from "./rack";

const breakGrit = import.meta.env.VITE_OBLIQ_BREAK_GRIT === "1";

function mechanicalAir() {
  const data = AudioData.create(rate, Math.round(rate * gritSample.duration), 1);
  const samples = data.frames[0];
  let seed = 0x539b1f53;
  let smoothed = 0;
  for (let frame = 0; frame < samples.length; frame++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const white = (seed >>> 0) / 2 ** 31 - 1;
    smoothed += .38 * (white - smoothed);
    const time = frame / rate;
    const edge = Math.min(1, time / .025, (gritSample.duration - time) / .04);
    const flutter = .88 + .12 * Math.cos(2 * Math.PI * time / .15);
    samples[frame] = smoothed * edge * flutter * .75;
  }
  return data;
}

async function capture(name: string, data: Blob | ArrayBuffer) {
  const response = await fetch("/capture/" + name, { method: "POST", body: data });
  if (!response.ok) throw new Error("Capture failed " + name);
}

async function render() {
  const context = new AudioContext({ sampleRate: rate });
  try {
    await context.resume();
    AnimationFrame.start(window);
    await Workers.install(workersUrl);
    WasmEngine.install({ processorUrl, offlineWorkerUrl, wasmUrl: import.meta.env.BASE_URL.replace(/\/$/, "") });
    if (!await WasmEngine.ensureReady(context)) throw new Error("openDAW WASM engine did not load");
    const env = {
      audioContext: context,
      audioWorklets: new AudioWorklets(context),
      sampleService: new SampleService(context),
      sampleManager: new GlobalSampleLoaderManager({ fetch: async uuid => {
        if (breakGrit && UUID.equals(uuid, gritSampleId)) return [mechanicalAir(), gritSample];
        throw new Error("Unexpected sample request");
      } }),
      soundfontService: new SoundfontService(),
      soundfontManager: new GlobalSoundfontLoaderManager({ fetch: async () => { throw new Error("Unexpected SoundFont request"); } }),
    };
    const source = Project.fromSkeleton(env, ProjectSkeleton.empty({ createDefaultUser: true, createOutputMaximizer: false }));
    let project: Project | undefined;
    try {
      const graph = source.editing.modify(() => buildScore(source, breakGrit)).unwrap();
      if (breakGrit) await env.sampleManager.getAudioData(gritSampleId);
      const profileId = breakGrit ? "38f4f494-dd1d-4594-b6d4-d7d63d9fd10a" : "a4652aa3-d849-48ab-a28b-ae9fba0a77c3";
      const profile = new ProjectProfile(UUID.parse(profileId), source, {
        ...ProjectMeta.init(breakGrit ? "Obliq Industrial Study · Grit through the break" : "Obliq Industrial Study"),
        description: "100 BPM original industrial rhythm. Modeled strings, bowed wire, low pressure and metal percussion.",
        tags: ["Obliq", "industrial", "rhythm"],
      }, Option.None);
      const bundle = await ProjectBundle.encode(profile, () => {});
      await capture("reset.odb", bundle);
      const sampleManager = new GlobalSampleLoaderManager({ fetch: async uuid => {
        const [audio, , meta] = await SampleStorage.get().load(uuid);
        return [audio, meta];
      } });
      const reopened = await ProjectBundle.decode({ ...env, sampleManager }, bundle);
      project = reopened.project;
      const guitarStages = graph.guitarStages.map(effect => {
        const box = reopened.project.boxGraph.findBox(effect.address.uuid).unwrap();
        if (!(box instanceof WaveshaperDeviceBox)) throw new Error("Missing guitar drive in the reopened project");
        return box;
      });
      const bounce = async (key: string) => {
        const mix = await OfflineEngineRenderer.renderSection(reopened.project, Option.None,
          { type: "song", label: "Industrial study", key, start: 0, end: duration, tail: false, passes: 1 },
          new DefaultObservableValue(0), AbortSignal.timeout(22000), rate);
        if (mix.numberOfFrames !== Math.round(seconds * rate) || mix.frames.length !== 2) throw new Error("Invalid render length or channel count");
        await capture(key + ".wav", WavFile.encodeFloats(mix));
      };
      await bounce("reset");
      if (graph.gritMute) {
        const grit = reopened.project.boxGraph.findBox(graph.gritMute.address.uuid).unwrap();
        if (!(grit instanceof AudioUnitBox)) throw new Error("Missing grit track in the reopened project");
        project.editing.modify(() => grit.mute.setValue(true));
        await bounce("reset-no-grit");
        project.editing.modify(() => grit.mute.setValue(false));
      }
      project.editing.modify(() => guitarStages.forEach(effect => effect.enabled.setValue(false)));
      await bounce("reset-clean-guitar");
      return { sdk: OPENDAW_SDK_VERSION, bpm, seconds, breakGrit, guitarStages: guitarStages.length, reopenedProject: true };
    } finally {
      project?.terminate();
      source.terminate();
    }
  } finally {
    await context.close();
  }
}

render().then(result => Object.assign(window, { result }), error => {
  Object.assign(window, { failure: error.stack ?? String(error) });
  console.error(error);
});
