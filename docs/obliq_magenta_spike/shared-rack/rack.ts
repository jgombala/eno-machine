import { UUID } from "@opendaw/lib-std";
import { WavFile } from "@opendaw/lib-dsp";
import { AnimationFrame } from "@opendaw/lib-dom";
import { AudioFileBox } from "@opendaw/studio-boxes";
import { InstrumentFactories } from "@opendaw/studio-adapters";
import {
  AudioWorklets, GlobalSampleLoaderManager, GlobalSoundfontLoaderManager, Project, SampleService,
  SoundfontService, Workers,
} from "@opendaw/studio-core";
import { WasmEngine } from "@opendaw/studio-core-wasm";
import workersUrl from "@opendaw/studio-core/workers-main.js?worker&url";
import processorUrl from "@opendaw/studio-core-wasm/wasm-processor.js?url";
import offlineWorkerUrl from "@opendaw/studio-core-wasm/wasm-offline-worker.js?worker&url";

type Pad = {
  id: string; name: string; note: number; control: number; gainDb: number;
  uuid: string; file: string; duration: number;
};
type Manifest = { samples: Pad[] };
export type Note = { frame: number; gate: number; note: number; velocity: number; role: number; slide: boolean };
type Options = {
  context: AudioContext; destination: AudioNode; seed: number; profile: number; bpm: number;
  readBar: (bar: number, mood: number) => Note[];
  onTelemetry: (telemetry: Record<string, number>) => void;
  onCue: (cue: { state: string; frame: number; mood: number; sampleRate: number }) => void;
};

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const rate = 48000;
const ppq = 960;
const barTicks = ppq * 4;
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const defaults = [.36, .55, .54, .42, .66, .68, .60, .68];
const textureByMood = [[.68, .38], [.92, .23], [.30, .78]];
let installWorkers: Promise<unknown> | undefined;
let resources: Promise<{ manifest: Manifest; files: Map<string, ArrayBuffer> }> | undefined;

async function fetchAsset(relative: string) {
  const response = await fetch(base + "/fischer/" + relative);
  if (!response.ok) throw new Error(`openDAW rack asset ${relative} returned ${response.status}`);
  return response;
}

export async function createRackEnvironment(context: AudioContext) {
  if (!crossOriginIsolated) throw new Error("openDAW rack needs cross-origin isolation");
  if (!installWorkers) {
    AnimationFrame.start(window);
    installWorkers = Workers.install(workersUrl);
    WasmEngine.install({ processorUrl, offlineWorkerUrl, wasmUrl: base });
  }
  await installWorkers;
  // AudioWorklet module registration is per context. The compiled engine is shared by the SDK.
  if (WasmEngine.isReady()) await context.audioWorklet.addModule(processorUrl);
  else if (!await WasmEngine.ensureReady(context)) throw new Error("openDAW WASM engine did not load");

  resources ??= (async () => {
    const manifest: Manifest = await (await fetchAsset("manifest.json")).json();
    const files = new Map(await Promise.all(manifest.samples.map(async pad =>
      [pad.uuid, await (await fetchAsset(pad.file)).arrayBuffer()] as const)));
    return { manifest, files };
  })();
  const { manifest, files } = await resources;
  const sampleManager = new GlobalSampleLoaderManager({ fetch: async uuid => {
    const key = UUID.toString(uuid);
    const pad = manifest.samples.find(entry => entry.uuid === key);
    const bytes = files.get(key);
    if (!pad || !bytes) throw new Error("Unknown 808 rack sample " + key);
    // WavFile.decodeFloats makes a shared PCM buffer. Source bytes remain available for later contexts.
    const data = WavFile.decodeFloats(bytes);
    return [data, { name: pad.name, duration: pad.duration, bpm: 120, sample_rate: data.sampleRate, origin: "import" }];
  } });
  return {
    manifest,
    env: {
      audioContext: context, audioWorklets: new AudioWorklets(context), sampleService: new SampleService(context),
      sampleManager, soundfontService: new SoundfontService(),
      soundfontManager: new GlobalSoundfontLoaderManager({
        fetch: async () => { throw new Error("The Cubed and 808 rack has no SoundFonts"); }
      })
    }
  };
}

export function createStockRack(env: Awaited<ReturnType<typeof createRackEnvironment>>["env"], manifest: Manifest, bpm: number) {
  const project = Project.new(env);
  const setup = project.editing.modify(() => {
    const { api, boxGraph } = project;
    api.setBpm(bpm);
    project.timelineBox.loopArea.enabled.setValue(false);
    const acid = api.createInstrument(InstrumentFactories.Cubed, { name: "Cubed acid" });
    const drums = api.createInstrument(InstrumentFactories.Playfield, { name: "Fischer 808" });
    acid.audioUnitBox.volume.setValue(-8);
    drums.audioUnitBox.volume.setValue(-8);
    const instrument = acid.instrumentBox;
    const acidControls = [instrument.cutoff, instrument.resonance, instrument.envMod, instrument.decay, instrument.accent];
    acidControls.forEach((field, index) => field.setValue(defaults[index]));
    instrument.waveform.setValue(0);
    instrument.volume.setValue(-5);

    const pads = manifest.samples.map(sample => {
      const file = AudioFileBox.create(boxGraph, UUID.parse(sample.uuid), box => box.fileName.setValue(sample.name));
      const { cellBox, instrumentBox } = api.createPlayfieldPad(drums.instrumentBox, sample.note, InstrumentFactories.Nano, file).result();
      instrumentBox.label.setValue(sample.name);
      instrumentBox.rootKey.setValue(sample.note);
      instrumentBox.oneShot.setValue(true);
      instrumentBox.fixedPitch.setValue(true);
      cellBox.gain.setValue(sample.gainDb);
      return { sample, cellBox };
    });
    return { acid, drums, pads, acidControls };
  }).unwrap();
  return { project, ...setup };
}

export function appendScore(rack: ReturnType<typeof createStockRack>, bpm: number, bar: number, notes: Note[], kit: number) {
  const { project, acid, drums } = rack;
  const { api } = project;
  const trackNotes = api.createNoteRegion({ trackBox: acid.trackBox, position: bar * barTicks, duration: barTicks, name: "Acid" });
  const trackDrums = api.createNoteRegion({ trackBox: drums.trackBox, position: bar * barTicks, duration: barTicks, name: "808" });
  const toTicks = (frame: number) => Math.round(frame * bpm * ppq / (60 * rate));
  const drumKey = (role: number) => role === 3 ? (kit ? 35 : 36) : ({ 4: 42, 5: 39, 6: 46 }[role]);
  const acidNotes = notes.filter(note => note.role === 2 && !isNaN(note.note));
  let active = 0;
  for (const note of notes) {
    const isAcid = note.role === 2;
    const pitch = isAcid ? note.note : drumKey(note.role);
    if (pitch === undefined) continue;
    const position = toTicks(note.frame);
    let duration = Math.min(barTicks - position, Math.max(1, toTicks(note.frame + note.gate) - position));
    const following = isAcid ? acidNotes[++active] : undefined;
    // Cubed infers its slide from overlapping MIDI notes.
    if (following?.slide && following.note !== pitch) {
      duration = Math.min(barTicks - position, Math.max(duration, toTicks(following.frame) - position + 4));
    }
    if (duration > 0) api.createNoteEvent({
      owner: isAcid ? trackNotes : trackDrums, position, duration, pitch, velocity: clamp(note.velocity / 127),
    });
  }
  return [trackNotes, trackDrums];
}

export async function createOpenDawAudio({ context, destination, bpm, readBar, onTelemetry, onCue }: Options) {
  if (context.sampleRate !== rate) throw new Error("The openDAW room renderer uses a 48 kHz clock");
  const { env, manifest } = await createRackEnvironment(context);
  const rack = createStockRack(env, manifest, bpm);
  const { project, pads, acidControls } = rack;
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  const samples = new Float32Array(analyser.fftSize);
  const memory = defaults.slice();
  const renderBars = new Map<number, ReturnType<typeof appendScore>>();
  const toFrames = (ticks: number) => Math.round(ticks * 60 * rate / (ppq * bpm));
  let addedThrough = -1;
  let kit = 0;
  let mood = 0;
  let cue: { bar: number; mood: number } | undefined;
  let kitCue: { bar: number; kit: number } | undefined;
  let animation = 0;
  let anchor: { contextFrame: number; frame: number } | undefined;
  let opened = false;
  let started = false;
  let disposed = false;
  let lastStep = -1;
  let node;
  const now = () => Math.max(0, node?.position.getValue() ?? 0);
  const performanceMood = (bar: number) => cue && bar >= cue.bar ? cue.mood : mood;

  function replenish(bar: number) {
    const unsafeToRemove = bar - 3;
    const first = Math.max(addedThrough + 1, bar);
    const last = Math.max(addedThrough, bar + 1);
    if (first > last && !renderBars.has(unsafeToRemove)) return;
    project.editing.modify(() => {
      for (const [index, tracks] of renderBars) {
        if (index > unsafeToRemove) break;
        tracks.forEach(track => track.delete());
        renderBars.delete(index);
      }
      for (let next = first; next <= last; next++) {
        const nextMood = performanceMood(next);
        const nextKit = kitCue && next >= kitCue.bar ? kitCue.kit : kit;
        renderBars.set(next, appendScore(rack, bpm, next, readBar(next, nextMood), nextKit));
      }
    });
    addedThrough = last;
  }

  function report() {
    if (!opened || disposed) return;
    const position = now();
    const bar = Math.floor(position / barTicks);
    if (cue && bar >= cue.bar) {
      mood = cue.mood;
      onCue({ state: "applied", frame: toFrames(cue.bar * barTicks), mood, sampleRate: rate });
      cue = undefined;
    }
    if (kitCue && bar >= kitCue.bar) {
      kit = kitCue.kit;
      kitCue = undefined;
    }
    replenish(bar);
    const phase = position / barTicks;
    const dottedQuarterPhase = (position / (ppq * 1.5)) % 1;
    const gesture = .5 - .5 * Math.cos(Math.PI * 2 * phase / 4);
    const step = Math.floor(position / 60);
    if (step !== lastStep) {
      lastStep = step;
      node.overrideDeviceField(acidControls[0].address.uuid, acidControls[0].fieldKey, clamp(memory[0] + .18 * gesture));
      node.overrideDeviceField(acidControls[1].address.uuid, acidControls[1].fieldKey, clamp(memory[1] + .15 * gesture));
      node.overrideDeviceField(acidControls[2].address.uuid, acidControls[2].fieldKey, clamp(memory[2] + .09 * gesture));
    }
    analyser.getFloatTimeDomainData(samples);
    const envelope = clamp(Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) * 2.4);
    const [warmth, fog] = textureByMood[mood];
    onTelemetry({
      frame: toFrames(position), sampleRate: rate, section: Math.floor(bar / 8) % 4, mood,
      lfo: .5 + .5 * Math.sin(dottedQuarterPhase * Math.PI * 2), envelope, warmth, fog,
      phase: dottedQuarterPhase, resonance: clamp(memory[1] + .15 * gesture), space: .35, wavetableScan: memory[0],
    });
    animation = requestAnimationFrame(report);
  }

  try {
    replenish(0);
    node = project.startAudioWorklet();
    node.disconnect(context.destination);
    node.connect(destination);
    node.connect(analyser);
    await node.isReady();
    const timeout = performance.now() + 3500;
    while (!await node.queryLoadingComplete()) {
      if (performance.now() >= timeout) throw new Error("openDAW 808 pads did not finish loading");
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  } catch (error) {
    project.terminate();
    throw error;
  }

  return {
    async start() {
      if (disposed || opened) return anchor;
      await context.resume();
      if (disposed || opened) return anchor;
      anchor = { contextFrame: Math.round(context.currentTime * rate), frame: toFrames(now()) };
      opened = true;
      report();
      if (!started) {
        started = true;
        const pendingAnchor = new Promise<typeof anchor>(resolve => {
          const finish = (value: typeof anchor) => {
            clearTimeout(timeout);
            subscription.terminate();
            resolve(value);
          };
          const subscription = node.subscribeTransportAnchors(anchors => {
            const start = anchors.find(entry => entry.kind === "start");
            if (start) finish({ contextFrame: Math.round(start.contextTime * rate), frame: toFrames(start.position) });
          });
          const timeout = setTimeout(() => finish(anchor), 500);
        });
        node.play();
        anchor = await pendingAnchor;
      }
      return anchor;
    },
    async pause() {
      if (disposed || !opened) return;
      opened = false;
      cancelAnimationFrame(animation);
      // Suspend the shared context so openDAW holds its sequencer and active voices.
      await context.suspend();
    },
    setParameter(id: number, value: number) {
      if (disposed || !Number.isInteger(id) || id < 0 || id > 8 || !Number.isFinite(value)) return;
      const next = clamp(value);
      if (id === 8) {
        kitCue = { kit: next >= .5 ? 1 : 0, bar: addedThrough + 1 };
        return toFrames(kitCue.bar * barTicks);
      }
      memory[id] = next;
      project.editing.modify(() => {
        if (id < 5) {
          acidControls[id].setValue(next);
        } else {
          for (const { sample, cellBox } of pads) {
            if (sample.control === id) {
              const gain = next <= 0 ? -72 : sample.gainDb + 20 * Math.log10(next / defaults[id]);
              cellBox.gain.setValue(clamp(gain, -72, 6));
            }
          }
        }
      });
      lastStep = -1;
      return toFrames(now());
    },
    setMood(next: number) {
      if (disposed || !Number.isInteger(next) || !textureByMood[next]) return;
      const bar = Math.ceil((addedThrough + 1) / 4) * 4;
      cue = { bar, mood: next };
      const frame = toFrames(bar * barTicks);
      onCue({ state: "scheduled", frame, mood: next, sampleRate: rate });
      return frame;
    },
    // The shared texture worklet receives the image motion route independently of this source.
    setFeedback() {},
    dispose() {
      if (disposed) return;
      disposed = true;
      opened = false;
      cancelAnimationFrame(animation);
      node.stop(false);
      node.disconnect();
      analyser.disconnect();
      project.terminate();
    }
  };
}
