import { DefaultObservableValue, Option, UUID } from "@opendaw/lib-std";
import { AudioData, WavFile } from "@opendaw/lib-dsp";
import { AudioFileBox } from "@opendaw/studio-boxes";
import { InstrumentFactories, ProjectSkeleton } from "@opendaw/studio-adapters";
import { EffectFactories, GlobalSampleLoaderManager, OfflineEngineRenderer, Project } from "@opendaw/studio-core";
import type { WaveshaperDeviceBox } from "@opendaw/studio-boxes";
import { createRackEnvironment } from "./rack";

const rate = 48000;
const bpm = 120;
const seconds = 8;
const id = "1de1d00a-ec00-48f2-8d09-f569c78d3b87";

async function capture(name: string, data: ArrayBuffer) {
  const response = await fetch("/capture/" + name, { method: "POST", body: data });
  if (!response.ok) throw new Error("Capture failed " + name);
}

function rms(samples: Float32Array) {
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample ** 2, 0) / samples.length);
}

function peak(samples: Float32Array) {
  return samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
}

async function verify() {
  const context = new AudioContext({ sampleRate: rate });
  await context.resume();
  const response = await fetch("/room/generated/opendaw/input.wav");
  if (!response.ok) throw new Error("Dry Open303 fixture not found");
  const decoded = await context.decodeAudioData(await response.arrayBuffer());
  const audio = AudioData.create(decoded.sampleRate, decoded.length, decoded.numberOfChannels);
  audio.frames.forEach((destination, channel) => destination.set(decoded.getChannelData(channel)));
  const source = { name: "Relay Open303 dry", duration: seconds, bpm, sample_rate: rate, origin: "import" as const };
  const { env } = await createRackEnvironment(context);
  const sampleManager = new GlobalSampleLoaderManager({
    fetch: async uuid => {
      if (UUID.toString(uuid) !== id) throw new Error("Unexpected sample");
      return [audio, source];
    },
  });
  const project = Project.fromSkeleton({ ...env, sampleManager }, ProjectSkeleton.empty({
    createDefaultUser: true, createOutputMaximizer: false,
  }));
  try {
    const effect = project.editing.modify(() => {
      const { api, boxGraph } = project;
      api.setBpm(bpm);
      project.timelineBox.loopArea.enabled.setValue(false);
      const { audioUnitBox, trackBox } = api.createInstrument(InstrumentFactories.Tape, { name: "Dry Open303" });
      const audioFileBox = AudioFileBox.create(boxGraph, UUID.parse(id), box => {
        box.fileName.setValue(source.name);
        box.endInSeconds.setValue(seconds);
      });
      api.createNotStretchedRegion({ boxGraph, targetTrack: trackBox, audioFileBox,
        sample: { ...source, uuid: id }, position: 0, name: source.name });
      const device = api.insertEffect(audioUnitBox.audioEffects, EffectFactories.AudioNamed.Waveshaper) as WaveshaperDeviceBox;
      device.equation.setValue("hardclip");
      device.inputGain.setValue(20);
      device.outputGain.setValue(-14);
      device.mix.setValue(0);
      return device;
    }).unwrap();
    const render = () => OfflineEngineRenderer.renderSection(project, Option.None,
      { type: "song" as const, key: "obliq-waveshaper", label: "Relay Open303", start: 0, end: 15360, tail: false, passes: 1 as const },
      new DefaultObservableValue(0), AbortSignal.timeout(20000), rate);
    const dry = await render();
    project.editing.modify(() => effect.mix.setValue(0.65));
    const wet = await render();
    const dryRms = rms(dry.frames[0]);
    const wetRms = rms(wet.frames[0]);
    const balance = dryRms / wetRms;
    if (!(dryRms > .001 && Number.isFinite(balance) && dry.numberOfFrames === rate * seconds &&
        wet.numberOfFrames === dry.numberOfFrames)) throw new Error("Unexpected render: " + JSON.stringify({dryRms, wetRms, balance, length: dry.numberOfFrames}));
    for (const channel of wet.frames) for (let i = 0; i < channel.length; i++) channel[i] *= balance;
    const delta = Math.sqrt(dry.frames[0].reduce((sum, x, i) => sum + (x - wet.frames[0][i]) ** 2, 0) / dry.numberOfFrames);
    if (!(delta > .001)) throw new Error("Waveshaper did not transform the rendered stem");
    const outputScale = Math.min(1, 0.95 / Math.max(peak(dry.frames[0]), peak(wet.frames[0])));
    for (const render of [dry, wet]) for (const channel of render.frames) for (let i = 0; i < channel.length; i++) channel[i] *= outputScale;
    await capture("waveshaper-bypass.wav", WavFile.encodeFloats(dry));
    await capture("waveshaper-hardclip.wav", WavFile.encodeFloats(wet));
    return {
      processor: "openDAW Waveshaper Hardclip", inputGainDb: 20, outputGainDb: -14, wetMix: 0.65,
      dryRms, wetRms, wetRmsMatchFactor: balance, outputScale, rmsMatchedDelta: delta * outputScale,
      dryPeak: peak(dry.frames[0]), wetPeak: peak(wet.frames[0]), frames: dry.numberOfFrames,
    };
  } finally {
    project.terminate();
    await context.close();
  }
}

verify().then(result => Object.assign(window, { result }), error => {
  Object.assign(window, { failure: error.stack ?? String(error) });
  console.error(error);
});
