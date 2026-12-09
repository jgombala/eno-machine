import { AnimationFrame } from "@opendaw/lib-dom";
import { UUID, ValueMapping } from "@opendaw/lib-std";
import { Interpolation } from "@opendaw/lib-dsp";
import { AudioBusFactory, InstrumentFactories, InterpolationFieldAdapter, ProjectSkeleton } from "@opendaw/studio-adapters";
import { AuxSendBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox } from "@opendaw/studio-boxes";
import type { AudioUnitBox, DattorroReverbDeviceBox, NoteEventBox, RevampDeviceBox, WaveshaperDeviceBox } from "@opendaw/studio-boxes";
import { AudioSendRouting, AudioUnitType, Colors, IconSymbol } from "@opendaw/studio-enums";
import { AudioWorklets, EffectFactories, GlobalSampleLoaderManager, GlobalSoundfontLoaderManager,
  Project, SampleService, SoundfontService, Workers } from "@opendaw/studio-core";
import { WasmEngine } from "@opendaw/studio-core-wasm";
import workersUrl from "@opendaw/studio-core/workers-main.js?worker&url";
import processorUrl from "@opendaw/studio-core-wasm/wasm-processor.js?url";
import offlineWorkerUrl from "@opendaw/studio-core-wasm/wasm-offline-worker.js?worker&url";
import { parse } from "yaml";
import { CONTROL_IDS } from "../src/room/room-config.js";
import yaml from "./glass-chamber.yaml?raw";

type Point = [number, number];
type Note = [beat: number, gate: number, pitch: number, velocity: number, cents?: number];
type Eq = [low: number, high: number, middle?: number, db?: number, q?: number];
type Settings = Record<string, string | number>;
type Voice = {
  name: string; type: keyof typeof InstrumentFactories.Named; volume_db: number; settings: Settings;
  params: Eq[]; notes: Note[]; gain?: Point[]; oscillators?: Settings[]; pan?: number;
  drive?: Settings; corrode?: Settings; fold?: Settings; sends?: Record<string, number>;
  grid_pitch?: number; grid_gate?: number;
};
type Phrase = { gain_db: number; strike_gain: number };
type Return = {name:string; volume_db:number; params:Eq[]; settings:Settings; delay?:Settings; drive?:Settings; gain:Point[]};
type Recipe = {
  opendaw: {bpm:number; sample_rate:number; beats_per_bar:number; ppq:number; bars:number; steps_per_bar:number;
    loop_start_beat:number; master_db:number; phrases:Phrase[]};
  controls: {drone:{initial:number;filter_octaves:number;bow_intensity_span:number};
    reverb:{initial:number;decay_span:number;wet_db_span:number}; overdrive:{initial:number;drive_db_span:number}};
  instruments: Record<"pressure"|"impact"|"bow"|"strike",Voice> & {
    drones: Omit<Voice,"name"|"notes"> & {tidal:Settings;voices:(Pick<Voice,"name"|"notes"|"oscillators"|"pan"> & {tidal_rate:number})[]}};
  effects: Record<string,Return>;
};
const recipe = parse(yaml) as Recipe;
const clock = recipe.opendaw;
const bars = clock.bars;
const barTicks = clock.beats_per_bar * clock.ppq;
const totalBeats = bars * clock.beats_per_bar;
const phraseBeats = totalBeats / clock.phrases.length;
const duration = totalBeats * clock.ppq;
const stepBeats = clock.beats_per_bar / clock.steps_per_bar;
const bpm = clock.bpm;
const rate = clock.sample_rate;
const ticks = (beat: number) => Math.round(clock.ppq * beat);
const frames = (position: number) => Math.round(position * rate * 60 / (clock.ppq * bpm));
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const fx = EffectFactories.AudioNamed;
const lanes = ["impact", "strike"] as const;
const knobIds = [CONTROL_IDS["glass.drone"], CONTROL_IDS["glass.reverb"], CONTROL_IDS["glass.overdrive"]];
type Lane = typeof lanes[number];
type Field = {setValue(value: number | string): void};
type Cue = {state: "scheduled" | "applied"; frame: number; mood: number; sampleRate: number};
type Options = {
  context: AudioContext; destination: AudioNode;
  onTelemetry(message: Record<string, number>): void;
  onCue(message: Cue): void;
};

function apply(device: object, settings: Settings) {
  const fields = device as Record<string, Field>;
  for (const [parameter, value] of Object.entries(settings)) fields[parameter].setValue(value);
}

function notes(notes: Note[], velocity: (phrase: Phrase) => number = () => 1): Note[] {
  return clock.phrases.flatMap((phrase, index) => notes.map(([beat, gate, pitch, strength, cents]) =>
    [beat + index * phraseBeats, gate, pitch, clamp(strength * velocity(phrase)), cents]));
}

function stepIndex(beat: number) {
  return Math.floor(beat / clock.beats_per_bar) * clock.steps_per_bar +
    Math.min(clock.steps_per_bar - 1, Math.round((beat % clock.beats_per_bar) / stepBeats));
}

function groupSteps<T>(part: Note[], make: (note: Note) => T) {
  const grouped = new Map<number, T[]>();
  for (const note of part) {
    const step = stepIndex(note[0]);
    let items = grouped.get(step);
    if (!items) grouped.set(step, items = []);
    items.push(make(note));
  }
  return grouped;
}

const laneNotes = {
  impact: notes(recipe.instruments.impact.notes, (phrase) => phrase.strike_gain),
  strike: notes(recipe.instruments.strike.notes, (phrase) => phrase.strike_gain)
};

export function getGlassChamberPattern() {
  return {
    bars, steps: clock.steps_per_bar, lanes: lanes.map((id) => ({
      id, label: recipe.instruments[id].name,
      active: [...groupSteps(laneNotes[id], (note) => note).keys()],
    })),
  };
}

function automation(project: Project, unit: AudioUnitBox, label: string, points: Point[], offset: number) {
  const { api, boxGraph } = project;
  const track = api.createAutomationTrack(unit, unit.volume);
  const events = ValueEventCollectionBox.create(boxGraph, UUID.generate());
  ValueRegionBox.create(boxGraph, UUID.generate(), (region) => {
    region.position.setValue(0);
    region.duration.setValue(duration);
    region.loopDuration.setValue(duration);
    region.label.setValue(label);
    region.events.refer(events.owners);
    region.regions.refer(track.regions);
  });
  // Share boundary values between phrases and between the last and first transport pass.
  const timeline = clock.phrases.flatMap((phrase, index) => points.slice(0, -1).map(([beat, db], point) =>
    [index * phraseBeats + beat, offset + db + (point === 0 ? 0 : phrase.gain_db)] as const));
  const end = timeline.at(0)![1];
  [...timeline, [totalBeats, end]].forEach(([beat, value], index) => {
    ValueEventBox.create(boxGraph, UUID.generate(), (event) => {
      event.position.setValue(Math.min(duration - 1, ticks(beat)));
      event.index.setValue(index);
      event.value.setValue(ValueMapping.DefaultDecibel.x(value));
      InterpolationFieldAdapter.write(event.interpolation, Interpolation.Linear);
      event.events.refer(events.events);
    });
  });
}

function build(project: Project) {
  const { api, boxGraph, timelineBox } = project;
  api.setBpm(bpm);
  timelineBox.loopArea.from.setValue(ticks(clock.loop_start_beat));
  timelineBox.loopArea.to.setValue(duration);
  timelineBox.loopArea.enabled.setValue(true);
  const master = project.primaryAudioBusBox.output.targetVertex.unwrap().box as AudioUnitBox;
  master.volume.setValue(clock.master_db);

  function filter(unit: AudioUnitBox, [low, high, middle, db, q]: Eq) {
    const device = api.insertEffect(unit.audioEffects, fx.Revamp) as RevampDeviceBox;
    apply(device.highPass, {frequency: low});
    device.highPass.enabled.setValue(true);
    device.lowPass.frequency.setValue(high);
    device.lowPass.enabled.setValue(true);
    if (middle !== undefined && db !== undefined) {
      device.midBell.enabled.setValue(true);
      apply(device.midBell, {frequency: middle, gain: db, q: q ?? .8});
    }
  }
  const drives: {device: WaveshaperDeviceBox; neutral: number}[] = [];
  function overdrive(unit: AudioUnitBox, settings: Settings) {
    const device = api.insertEffect(unit.audioEffects, fx.Waveshaper) as WaveshaperDeviceBox;
    apply(device, settings);
    drives.push({device, neutral: Number(settings.inputGain)});
  }
  const returns = Object.fromEntries(Object.entries(recipe.effects).map(([key, spec]) => {
    const bus = AudioBusFactory.create(project.skeleton, spec.name, IconSymbol.Effects, AudioUnitType.Aux, Colors.green,
      project.primaryAudioBusBox);
    const unit = bus.output.targetVertex.unwrap().box as AudioUnitBox;
    unit.volume.setValue(spec.volume_db);
    filter(unit, spec.params[0]);
    if (spec.delay) apply(api.insertEffect(unit.audioEffects, fx.Delay), spec.delay);
    const plate = api.insertEffect(unit.audioEffects, fx.DattorroReverb) as DattorroReverbDeviceBox;
    apply(plate, spec.settings);
    if (spec.drive) overdrive(unit, spec.drive);
    filter(unit, spec.params[1]);
    automation(project, unit, "Room opens as the center falls away", spec.gain, spec.volume_db);
    return [key, {bus, plate, spec}];
  }));

  function insert(voice: Voice, part: Note[], tidal?: Settings) {
    const track = api.createInstrument(InstrumentFactories.Named[voice.type], {name: voice.name});
    const { instrumentBox, audioUnitBox: unit, trackBox } = track;
    // Voice and effect fields stay editable on their native openDAW devices.
    apply(instrumentBox, voice.settings);
    if (voice.oscillators) {
      const { oscillators } = instrumentBox as unknown as {oscillators: {fields(): object[]}};
      oscillators.fields().forEach((oscillator, i) => apply(oscillator, voice.oscillators![i]));
    }
    unit.volume.setValue(voice.volume_db);
    if (voice.pan !== undefined) unit.panning.setValue(voice.pan);
    filter(unit, voice.params[0]);
    if (tidal) apply(api.insertEffect(unit.audioEffects, fx.Tidal), tidal);
    if (voice.drive) overdrive(unit, voice.drive);
    if (voice.corrode) apply(api.insertEffect(unit.audioEffects, fx.Corrode), voice.corrode);
    if (voice.fold) apply(api.insertEffect(unit.audioEffects, fx.Fold), voice.fold);
    if (voice.params[1]) filter(unit, voice.params[1]);
    if (voice.gain) automation(project, unit, "Phrase dynamics", voice.gain, voice.volume_db);
    const sends = Object.entries(voice.sends ?? {}).map(([key, gain]) => {
      const box = AuxSendBox.create(boxGraph, UUID.generate(), (send) => {
        send.audioUnit.refer(unit.auxSends);
        send.targetBus.refer(returns[key].bus.input);
        send.routing.setValue(AudioSendRouting.Post);
        send.sendGain.setValue(gain);
        send.sendPan.setValue(0);
      });
      return {box, gain};
    });
    const owner = api.createNoteRegion({trackBox, position: 0, duration, name: voice.name});
    function add([beat, gate, pitch, velocity, cent = 0]: Note) {
      return api.createNoteEvent({owner, position: ticks(beat), duration: ticks(gate), pitch, velocity, cent});
    }
    return {instrumentBox, unit, sends, add, existing: groupSteps(part, add)};
  }

  const { pressure, impact, bow, strike, drones } = recipe.instruments;
  insert(pressure, notes(pressure.notes));
  const editable = {impact: insert(impact, laneNotes.impact), strike: insert(strike, laneNotes.strike)};
  const bronze = insert(bow, notes(bow.notes)).instrumentBox;
  const oscillators = drones.voices.map((voice) => insert({...drones, ...voice},
    notes(voice.notes), {...drones.tidal, rate: voice.tidal_rate}).instrumentBox);
  return {editable, returns, drives, bronze, oscillators};
}

let workers: Promise<unknown> | undefined;
export async function createGlassChamberAudio({ context, destination, onTelemetry, onCue }: Options) {
  if (context.sampleRate !== rate || !globalThis.crossOriginIsolated) {
    throw new Error("Glass Chamber needs an isolated 48 kHz audio context. Open the room on the room dev server.");
  }
  if (!workers) {
    AnimationFrame.start(window);
    workers = Workers.install(workersUrl);
    WasmEngine.install({processorUrl, offlineWorkerUrl, wasmUrl: import.meta.env.BASE_URL.replace(/\/$/, "")});
  }
  await workers;
  if (WasmEngine.isReady()) await context.audioWorklet.addModule(processorUrl);
  else if (!await WasmEngine.ensureReady(context)) throw new Error("openDAW could not initialize.");

  const env = {
    audioContext: context, audioWorklets: new AudioWorklets(context), sampleService: new SampleService(context),
    soundfontService: new SoundfontService(),
    sampleManager: new GlobalSampleLoaderManager({fetch: async () => { throw new Error("Unexpected audio file"); }}),
    soundfontManager: new GlobalSoundfontLoaderManager({fetch: async () => { throw new Error("Unexpected SoundFont"); }}),
  };
  const project = Project.fromSkeleton(env, ProjectSkeleton.empty({createDefaultUser:true, createOutputMaximizer:false}));
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  const samples = new Float32Array(analyser.fftSize);
  let graph: ReturnType<typeof build>;
  let node: ReturnType<typeof project.startAudioWorklet>;
  let animation = 0;
  let running = false;
  let disposed = false;
  let anchor: number | undefined;
  let mood = 0;
  let pending: {mood:number; frame:number} | undefined;
  let red = .5;
  let motion = 0;
  const settings = [recipe.controls.drone.initial / 100, recipe.controls.reverb.initial / 100, recipe.controls.overdrive.initial / 100];

  try {
    graph = project.editing.modify(() => build(project)).unwrap();
    node = project.startAudioWorklet();
    node.disconnect(context.destination);
    node.connect(destination);
    node.connect(analyser);
    await node.isReady();
    const deadline = performance.now() + 5000;
    while (!await node.queryLoadingComplete()) {
      if (performance.now() >= deadline) throw new Error("Glass Chamber instruments did not finish loading.");
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  } catch (error) {
    analyser.disconnect();
    project.terminate();
    throw error;
  }

  function morph() {
    project.editing.modify(() => {
      const [drone, reverb, drive] = settings.map((value) => value - .5);
      const color = [0, .14, -.13][mood] + (red - .5) * .12;
      const strike = motion * .8;
      const {controls, instruments} = recipe;
      const filter = Number(instruments.drones.settings.cutoff) * 2 ** (drone * controls.drone.filter_octaves + color);
      graph.oscillators.forEach(voice => apply(voice, {cutoff: filter}));
      apply(graph.bronze, {intensity: clamp(Number(instruments.bow.settings.intensity) + drone * controls.drone.bow_intensity_span + strike * .08)});
      for (const {plate, spec} of Object.values(graph.returns)) {
        plate.decay.setValue(clamp(Number(spec.settings.decay) + reverb * controls.reverb.decay_span, .50, .985));
        plate.wet.setValue(clamp(reverb * controls.reverb.wet_db_span, -18, 3));
      }
      graph.drives.forEach(({device,neutral}) => device.inputGain.setValue(clamp(neutral + drive * controls.overdrive.drive_db_span, 0, 36)));
    });
  }

  const original = {impact: groupSteps(laneNotes.impact, (note) => note), strike: groupSteps(laneNotes.strike, (note) => note)};
  const elapsed = () => Math.max(0, Math.round((context.currentTime - (anchor ?? context.currentTime)) * rate));

  function report() {
    if (!running || disposed) return;
    const position = ((node.position.getValue() % duration) + duration) % duration;
    const frame = elapsed();
    const bar = Math.floor(position / barTicks);
    if (pending && frame >= pending.frame) {
      mood = pending.mood;
      onCue({ ...pending, state: "applied", sampleRate: rate });
      pending = undefined;
      morph();
    }
    analyser.getFloatTimeDomainData(samples);
    const envelope = clamp(Math.sqrt(samples.reduce((sum, x) => sum + x*x, 0) / samples.length) * 4);
    const phase = position / (clock.ppq * 1.5) % 1;
    onTelemetry({
      frame, sampleRate: rate, bar, step: Math.floor(position % barTicks / ticks(stepBeats)), mood,
      section: Math.floor(bar / (bars / clock.phrases.length)), phase, lfo: .5 + .5*Math.sin(phase*Math.PI*2),
      envelope, warmth: [.42,.68,.24][mood], fog: [.53,.38,.68][mood],
      resonance: settings[2], space: settings[1], wavetableScan: settings[0],
    });
    animation = requestAnimationFrame(report);
  }

  return {
    async start() {
      await context.resume();
      if (running || disposed) return;
      running = true;
      if (anchor === undefined) {
        anchor = context.currentTime;
        node.play();
      }
      report();
    },
    async pause() {
      running = false;
      cancelAnimationFrame(animation);
      await context.suspend();
    },
    setParameter(id: number, value: number) {
      const index = knobIds.indexOf(id);
      if (index === -1) return;
      settings[index] = value;
      morph();
    },
    setMood(next: number) {
      const frame = elapsed() + frames(barTicks - node.position.getValue() % barTicks);
      pending = { mood: next, frame };
      onCue({...pending, state: "scheduled", sampleRate: rate});
    },
    setFeedback(reading: {red:number; motion:number}) {
      // Quantize the visual feedback updates to avoid an editing transaction every frame.
      const nextRed = Math.round(clamp(reading.red) * 16) / 16;
      const nextMotion = Math.round(clamp(reading.motion) * 8) / 8;
      if (nextRed === red && nextMotion === motion) return;
      red = nextRed;
      motion = nextMotion;
      morph();
    },
    setPatternStep(lane: Lane, bar: number, step: number, enabled: boolean) {
      if (!lanes.includes(lane) || !Number.isInteger(bar) || bar < 0 || bar >= bars ||
          !Number.isInteger(step) || step < 0 || step >= clock.steps_per_bar) return;
      const key = bar * clock.steps_per_bar + step;
      const track = graph.editable[lane];
      const existing = track.existing.get(key);
      if (Boolean(existing) === enabled) return;
      const config = recipe.instruments[lane];
      const { replacement } = project.editing.modify((): {replacement?: NoteEventBox[]} => {
        if (existing) {
          existing.forEach((note) => note.delete());
          return {};
        }
        const notes = original[lane].get(key) ??
          [[bar * clock.beats_per_bar + step * stepBeats, config.grid_gate!, config.grid_pitch!, .79]] as Note[];
        return {replacement: notes.map(track.add)};
      }).unwrap();
      if (replacement) track.existing.set(key, replacement);
      else track.existing.delete(key);
    },
    setTrackMute(lane: Lane, muted: boolean) {
      if (disposed || !lanes.includes(lane) || typeof muted !== "boolean") return;
      const {unit, sends} = graph.editable[lane];
      project.editing.modify(() => {
        unit.mute.setValue(muted);
        // Stop this voice from feeding the shared effects while existing tails decay.
        for (const {box, gain} of sends) box.sendGain.setValue(muted ? -72 : gain);
      });
    },
    dispose() {
      disposed = true;
      running = false;
      cancelAnimationFrame(animation);
      analyser.disconnect();
      project.terminate();
    },
  };
}
