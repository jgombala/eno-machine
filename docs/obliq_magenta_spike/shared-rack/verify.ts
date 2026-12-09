import { DefaultObservableValue, Option, UUID } from "@opendaw/lib-std";
import { WavFile } from "@opendaw/lib-dsp";
import { CubedDeviceBox, PlayfieldDeviceBox, NanoDeviceBox } from "@opendaw/studio-boxes";
import { GlobalSampleLoaderManager, OfflineEngineRenderer, ProjectBundle, ProjectMeta, ProjectProfile, SampleStorage } from "@opendaw/studio-core";
import { appendScore, createOpenDawAudio, createRackEnvironment, createStockRack } from "./rack";
import type { Note } from "./rack";

const rate = 48000;
const bpm = 120;
const barFrames = 96000;
const barTicks = 3840;
const wait = (delay: number) => new Promise(resolve => setTimeout(resolve, delay));

async function capture(name: string, data: Blob | ArrayBuffer) {
  const response = await fetch("/capture/" + name, { method: "POST", body: data });
  if (!response.ok) throw new Error("Capture failed " + name);
}

// A small editable audition in the template. The room adapter takes its score from the Obliq composer.
function demoScore(bar: number): Note[] {
  const phrases = [[36, null, 36, 43, null, 38, 46, null, 36, null, 48, 46, null, 43, 38, null],
                   [36, null, 38, 46, null, 48, 43, null, 36, null, 46, 43, null, 38, 48, null]];
  const notes: Note[] = [];
  const add = (step: number, gate: number, note: number, velocity: number, role: number, slide = false) =>
    notes.push({ frame: step * 6000, gate, note, velocity, role, slide });
  for (let step = 0; step < 16; step++) {
    const pitch = phrases[bar % phrases.length][step];
    if (pitch !== null) add(step, 2600, pitch, step % 4 === 0 ? 120 : 92, 2, step === 3 || step === 11);
    if (step % 4 === 0) add(step, 1200, 36, 118, 3);
    if (step === 4 || step === 12) add(step, 1200, 39, 107, 5);
    if (step % 4 === 2) add(step, 1000, 46, 87, 6);
    else if (step % 2) add(step, 1000, 42, 81, 4);
  }
  return notes;
}

async function verify() {
  const context = new AudioContext({ sampleRate: rate });
  await context.resume();
  const { env, manifest } = await createRackEnvironment(context);
  const rack = createStockRack(env, manifest, bpm);
  rack.project.editing.modify(() => {
    for (let bar = 0; bar < 2; bar++) appendScore(rack, bpm, bar, demoScore(bar), bar);
  });
  const profile = new ProjectProfile(UUID.parse("53004b03-d2c4-4936-8b0d-e555059be390"), rack.project, {
    ...ProjectMeta.init("Obliq Cubed + Fischer 808"),
    description: "Two-bar editable audition. Cubed acid and five recorded Fischer 808 Playfield pads.",
    tags: ["Obliq", "acid", "808"],
  }, Option.None);
  const bundle = await ProjectBundle.encode(profile, () => {});
  await capture("obliq-cubed-fischer-808.odb", bundle);
  rack.project.terminate();

  const stored = new GlobalSampleLoaderManager({ fetch: async uuid => {
    const [audio, , meta] = await SampleStorage.get().load(uuid);
    return [audio, meta];
  } });
  const reopened = await ProjectBundle.decode({ ...env, sampleManager: stored }, bundle);
  const boxes = reopened.project.boxGraph.boxes();
  const devices = [CubedDeviceBox, PlayfieldDeviceBox, NanoDeviceBox]
    .map(Type => boxes.filter(box => box instanceof Type).length);
  if (devices.join(",") !== "1,1,5") throw new Error("Unexpected reopened Cubed/Playfield/Pad counts " + devices);
  const acid = boxes.find(box => box instanceof CubedDeviceBox)!;
  const segment = { type: "song" as const, key: "obliq-stock-rack", label: "Rack audition", start: 0, end: 2 * barTicks, tail: false, passes: 1 as const };
  const render = () => OfflineEngineRenderer.renderSection(reopened.project, Option.None, segment,
    new DefaultObservableValue(0), AbortSignal.timeout(20000), rate);
  const rendered = await render();
  const frames = rendered.frames[0];
  const peak = frames.reduce((maximum, sample) => Math.max(maximum, Math.abs(sample)), 0);
  if (rendered.numberOfFrames !== 2 * barFrames || !(peak > .01 && peak < .95)) {
    throw new Error("Offline render has incorrect length or peak: " + peak);
  }
  await capture("obliq-cubed-fischer-808.wav", WavFile.encodeFloats(rendered));
  reopened.project.editing.modify(() => acid.cutoff.setValue(.83));
  const opened = (await render()).frames[0];
  const cutoffDifference = Math.sqrt(frames.reduce((sum, sample, index) => sum + (sample - opened[index]) ** 2, 0) / frames.length);
  reopened.project.terminate();
  if (cutoffDifference < .01) throw new Error("Cutoff made no measurable change to the same score");

  const telemetry: Record<string, number>[] = [];
  const bars: number[] = [];
  const live = await createOpenDawAudio({
    context, destination: context.destination, seed: 0, profile: 1, bpm,
    readBar(bar) { bars.push(bar); return demoScore(bar); },
    onTelemetry: (frame) => telemetry.push(frame), onCue: () => {},
  });
  const start = await live.start();
  await wait(650);
  const cutFrame = live.setParameter(0, .78);
  const kitFrame = live.setParameter(8, 1);
  await wait(5200);
  await live.pause();
  const pausedFrame = telemetry.at(-1)?.frame ?? 0;
  await wait(400);
  if ((telemetry.at(-1)?.frame ?? 0) !== pausedFrame) throw new Error("Transport kept reporting after pause");
  const resumed = await live.start();
  await wait(500);
  live.dispose();
  await context.close();
  const lastFrame = telemetry.at(-1)?.frame ?? 0;
  const livePeak = Math.max(...telemetry.map(entry => entry.envelope));
  if (bars.length < 3 || !cutFrame || !kitFrame || lastFrame < kitFrame || livePeak < .01 || !start || start.frame > 128 ||
      !resumed || resumed.frame < pausedFrame || resumed.frame - pausedFrame > .1 * rate || lastFrame <= resumed.frame)
    throw new Error(JSON.stringify({ bars, cutFrame, kitFrame, lastFrame, livePeak, start, resumed, pausedFrame }));
  return { devices: { cubed: devices[0], playfield: devices[1], samplePads: devices[2] },
    offlineFrames: rendered.numberOfFrames, offlinePeak: peak, cutoffDifference, cutFrame, kitFrame,
    lastFrame, livePeak, start, pausedFrame, resumed,
    bars, telemetryFrames: telemetry.length };
}

verify().then(result => Object.assign(window, { result }), error => {
  Object.assign(window, { failure: error.stack ?? String(error) });
  console.error(error);
});
