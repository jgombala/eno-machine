import { DefaultObservableValue, Option, UUID, ValueMapping } from "@opendaw/lib-std";
import { Interpolation, WavFile } from "@opendaw/lib-dsp";
import { AudioBusFactory, InstrumentFactories, InterpolationFieldAdapter } from "@opendaw/studio-adapters";
import { AudioFileBox, AudioRegionBox, AuxSendBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox } from "@opendaw/studio-boxes";
import type { AudioUnitBox, DattorroReverbDeviceBox, DelayDeviceBox, FoldDeviceBox, RevampDeviceBox,
  WaveshaperDeviceBox, WclapInstrumentBox, WclapParameterBox } from "@opendaw/studio-boxes";
import { AudioSendRouting, AudioUnitType, Colors, IconSymbol } from "@opendaw/studio-enums";
import { EffectFactories, GlobalSampleLoaderManager, OfflineEngineRenderer, ProjectBundle, ProjectMeta, ProjectProfile,
  SampleStorage, WclapStates } from "@opendaw/studio-core";
import type { Project } from "@opendaw/studio-core";
import { appendScore, createRackEnvironment, createStockRack } from "./rack";
import type { Note } from "./rack";

const rate = 48_000;
const bpm = 100;
const measures = 6;
const barTicks = 3840;
const duration = barTicks * measures;
const seconds = 14.4;
const ticks = (at: number) => Math.round(1600 * at);
const base = import.meta.env.BASE_URL;
const fx = EffectFactories.AudioNamed;
type Point = readonly [at: number, value: number];
type RenderSettings = { sub: number; motor: number; acid: number; grit: number; plates: number; hats: number; drive: number; wire?: number; rumble?: number; noise?: number };

const tuning: RenderSettings = {
  sub: -2.6, motor: -6, acid: -22, grit: -25, plates: -21,
  hats: -11, drive: -35, wire: -15, rumble: -13, noise: -30,
};

type BurstPatch = {
  level: number; head: number; drive: number; fold: number;
  lowCut: number; shelf: number; bedShelf: number; settle: number; cutBody?: number;
};

const tries: ReadonlyArray<BurstPatch | undefined> = [
  undefined,
  {level:-21, head:.023, drive:18, fold:7, lowCut:3250, shelf:1.5, bedShelf:-11, settle:.82},
  {level:-17, head:.026, drive:21, fold:10, lowCut:3760, shelf:3, bedShelf:-15, settle:.75},
  {level:-19, head:.034, drive:19, fold:13, lowCut:3100, shelf:2.5, bedShelf:-18, settle:.80},
  {level:-22, head:.027, drive:22, fold:15, lowCut:4280, shelf:4, bedShelf:-12, settle:.88},
  {level:-18.5, head:.026, drive:20, fold:14, lowCut:4650, shelf:3, bedShelf:-15, settle:.88,cutBody:-5.5},
  {level:-18, head:.028, drive:21, fold:16, lowCut:4650, shelf:2, bedShelf:-16, settle:.91,cutBody:-7},
  {level:-20, head:.031, drive:24, fold:10, lowCut:4800, shelf:3, bedShelf:-15, settle:.90,cutBody:-4.5},
];

function automation(project: Project, unit: AudioUnitBox, name: string, points: readonly Point[],
  field: Parameters<Project["api"]["createAutomationTrack"]>[1] = unit.volume, mapping = ValueMapping.DefaultDecibel) {
  const { api, boxGraph } = project;
  const track = api.createAutomationTrack(unit, field);
  const sequence = ValueEventCollectionBox.create(boxGraph, UUID.generate());
  ValueRegionBox.create(boxGraph, UUID.generate(), region => {
    region.position.setValue(0);
    region.duration.setValue(duration);
    region.loopDuration.setValue(duration);
    region.label.setValue(name);
    region.events.refer(sequence.owners);
    region.regions.refer(track.regions);
  });
  points.forEach(([at, value], index) => ValueEventBox.create(boxGraph, UUID.generate(), event => {
    event.position.setValue(Math.max(0, Math.min(duration - 1, ticks(at))));
    event.index.setValue(index);
    event.value.setValue(mapping.x(value));
    InterpolationFieldAdapter.write(event.interpolation, Interpolation.Linear);
    event.events.refer(sequence.events);
  }));
}

function band(project: Project, unit: AudioUnitBox, lo: number, hi: number) {
  const eq = project.api.insertEffect(unit.audioEffects, fx.Revamp) as RevampDeviceBox;
  eq.highPass.enabled.setValue(true);
  eq.highPass.frequency.setValue(lo);
  eq.lowPass.enabled.setValue(true);
  eq.lowPass.frequency.setValue(hi);
  return eq;
}

function drive(project: Project, unit: AudioUnitBox, input: number, trim: number, curve = "asymmetric") {
  const effect = project.api.insertEffect(unit.audioEffects, fx.Waveshaper) as WaveshaperDeviceBox;
  effect.equation.setValue(curve);
  effect.inputGain.setValue(input);
  effect.outputGain.setValue(trim);
  effect.mix.setValue(1);
  return effect;
}

function noteRegion(project: Project, track: Parameters<Project["api"]["createNoteRegion"]>[0]["trackBox"], name: string) {
  const { api } = project;
  const owner = api.createNoteRegion({ trackBox: track, position: 0, duration, name });
  return (at: number, gate: number, pitch: number, velocity: number, cent = 0) => {
    if (at < 0 || at >= seconds) return;
    api.createNoteEvent({ owner, position: ticks(at), duration: Math.min(ticks(gate), duration - ticks(at)), pitch, velocity, cent });
  };
}

function tunedSine(project: Project, name: string, hz: number, low: number, high: number, level: number) {
  const product = project.api.createInstrument(InstrumentFactories.Vaporisateur, { name });
  const { audioUnitBox, instrumentBox, trackBox } = product;
  const [oscillator, second] = instrumentBox.oscillators.fields();
  instrumentBox.attack.setValue(.012);
  instrumentBox.release.setValue(.035);
  instrumentBox.sustain.setValue(1);
  instrumentBox.cutoff.setValue(290);
  instrumentBox.resonance.setValue(.03);
  instrumentBox.unisonCount.setValue(1);
  oscillator.waveform.setValue(0);
  oscillator.volume.setValue(-2);
  second.volume.setValue(-72);
  band(project, audioUnitBox, low, high);
  audioUnitBox.volume.setValue(level);
  const tone = 69 + 12 * Math.log2(hz / 440);
  const pitch = Math.round(tone);
  noteRegion(project, trackBox, "Sustained carrier")(0, 14.36, pitch, .92, (tone - pitch) * 100);
  return audioUnitBox;
}

function build(project: Project, acid: AudioUnitBox, tuning: RenderSettings) {
  const { api, boxGraph } = project;
  const pressure = tunedSine(project, "40 Hz pressure", 39.75, 28, 54, tuning.sub);
  const pressurePulse = Array.from({ length: 24 }, (_, beat) => [
    .6 * beat + .18, tuning.sub + [0,-1.3,-.5,-1.9,0,-1.1][beat % 6],
  ] as const);
  automation(project, pressure, "Pressure falls after the rest", [
    [0,tuning.sub - .8], ...pressurePulse.filter(([time]) => time < 8.99),
    [9.005,tuning.sub - .75],[9.127,tuning.sub - 32],[9.563,tuning.sub - 32],[9.643,tuning.sub],
    ...pressurePulse.filter(([time]) => time > 9.7),
  ]);

  const motor = tunedSine(project, "Motor body", 116.5, 86, 161, tuning.motor);
  const lower = tunedSine(project, "Second harmonic", 78.6, 58, 98, tuning.motor - 5);
  for (const [unit, gain, drop] of [[motor,tuning.motor,17],[lower,tuning.motor - 5,6]] as const) {
    const movement = Array.from({length:24}, (_, beat) => [.6*beat+.065,gain - (beat % 2 === 0 ? 1.5 : 4)] as const);
    automation(project, unit, "Motor lets go through the break", [
      [0,gain], ...movement.filter(([time]) => time < 8.9),[8.95,gain],[9.142,gain - drop],[9.57,gain - drop],
      [9.67,gain], ...movement.filter(([time]) => time > 9.7),
    ]);
  }

  const rattle = tunedSine(project, "Distant motor resonance", 194.7, 162, 305, tuning.rumble ?? -15);
  rattle.panning.setValue(-.18);
  lower.panning.setValue(.14);
  motor.panning.setValue(-.07);
  const motorPulse = Array.from({length:24}, (_, beat) => [.6 * beat + .15, (tuning.rumble ?? -15) + [-4,-7,-5,-6][beat%4]] as const);
  automation(project, rattle, "Low-mid resonance comes forward", [
    [0,tuning.rumble ?? -15], ...motorPulse.filter(([time]) => time < 7.8),
    [7.86,(tuning.rumble ?? -15)-3],[8.60,(tuning.rumble ?? -15)+1],[9.13,(tuning.rumble ?? -15)-1],
    [9.55,(tuning.rumble ?? -15)-2],[9.65,(tuning.rumble ?? -15)-4],...motorPulse.filter(([time]) => time > 9.7),
  ]);

  acid.volume.setValue(tuning.acid);
  band(project, acid, 212, 5300);
  drive(project, acid, 17, -14);
  automation(project, acid, "Acid duck and rest", [
    [0,tuning.acid],[5.2,tuning.acid - 2],[7.2,tuning.acid + 2],[8.58,tuning.acid - 3],
    [8.82,-63],[9.62,-63],[9.82,tuning.acid + 3],[12,tuning.acid],[14.38,tuning.acid - 2],
  ]);

  const teeth = api.createInstrument(InstrumentFactories.OpenDrumHat, { name: "Dry metal ticks" });
  const hat = teeth.instrumentBox;
  hat.color.setValue(.83);
  hat.hold.setValue(.008);
  hat.decay.setValue(.078);
  hat.spread.setValue(.10);
  hat.panning.setValue(.10);
  hat.ring.setValue(.41);
  teeth.audioUnitBox.volume.setValue(tuning.hats);
  band(project, teeth.audioUnitBox, 3900, 15500);
  const hats = noteRegion(project, teeth.trackBox, "Varying 150 ms accents");
  for (let phrase = 0; phrase < 12; phrase++) {
    const steps = phrase % 3 === 0 ? [0,1,3,4,6,7] : phrase % 3 === 1 ? [0,2,3,4,5,7] : [0,1,2,4,6,7];
    steps.forEach((step, index) => {
      const at = phrase * 1.2 + step * .15 + (step % 2 ? .007 : 0);
      if (at < 8.84 || at >= 9.60) hats(at,.065,42,[.86,.43,.68,.96,.54,.74][index]);
    });
  }

  const scraper = api.createInstrument(InstrumentFactories.OpenDrumShaker, { name: "Driven air and scrape" });
  const brush = scraper.instrumentBox;
  brush.attack.setValue(.012);
  brush.decay.setValue(.15);
  brush.color.setValue(.76);
  brush.curve.setValue(.38);
  brush.panning.setValue(-.12);
  const air = noteRegion(project, scraper.trackBox, "Scrape swells from the center");
  for (let beat = 0; beat < 24; beat++) {
    const at = beat*.6 + .15;
    if (at < 8.83 || at >= 9.62) {
      air(at,.11,63,beat % 4 === 0 ? .88 : .56);
      if (beat % 3 !== 0) air(at+.3,.07,63,.47);
    }
  }
  air(8.62,.23,63,.7);
  air(9.02,.16,63,.97);
  air(9.17,.16,63,.85);
  air(9.31,.17,63,.74);
  air(9.46,.13,63,.59);
  band(project, scraper.audioUnitBox, 2650, 12200);
  const airDrive = drive(project, scraper.audioUnitBox, 23, -10, "hardclip");
  const airShelf = band(project, scraper.audioUnitBox, 2150, 14800);
  airShelf.highShelf.enabled.setValue(true);
  airShelf.highShelf.frequency.setValue(6600);
  airShelf.highShelf.gain.setValue(6);
  scraper.audioUnitBox.volume.setValue(tuning.grit);
  automation(project, scraper.audioUnitBox, "Grit exposed between hits", [
    [0,tuning.grit - 2],[6.5,tuning.grit - 2],[8.58,tuning.grit + 1],[8.88,tuning.grit - 3],
    [9.04,tuning.grit - 4],[9.28,tuning.grit - 5],[9.53,tuning.grit - 6],[9.8,tuning.grit - 1],[14.38,tuning.grit - 2],
  ]);

  const wireHit = api.createInstrument(InstrumentFactories.OpenDrumSnare, { name: "Filtered wire strikes" });
  const wire = wireHit.instrumentBox;
  wire.level.setValue(.9);
  wire.wireDecay.setValue(.11);
  wire.tone.setValue(3700);
  wire.width.setValue(.07);
  wire.click.setValue(.16);
  wire.decay.setValue(.055);
  wire.punch.setValue(.02);
  wireHit.audioUnitBox.volume.setValue(tuning.wire ?? -17);
  band(project, wireHit.audioUnitBox, 1470, 4900);
  drive(project, wireHit.audioUnitBox, 14, -8, "tanh");
  band(project, wireHit.audioUnitBox, 1380, 5800);
  const wires = noteRegion(project, wireHit.trackBox, "Wire flutter and jagged accents");
  for (let beat = 0; beat < 24; beat++) {
    for (const [index,beatPart] of [0,.25,.5,.75].entries()) {
      const at = (beat + beatPart) * .6 + ((index % 2) ? .009 : 0);
      if (at >= 8.8 && at < 9.66) continue;
      const opened = ((beat + 1) * (index + 1)) % 5;
      wires(at,.075,57,[.63,.28,.51,.21,.38][opened]);
    }
  }
  wires(9.105,.10,57,.86);
  wires(9.246,.12,57,.74);
  wires(9.438,.12,57,.66);

  const plate = api.createInstrument(InstrumentFactories.Korpus, { name: "Bowed plate and wire" });
  const voice = plate.instrumentBox;
  voice.exciter.setValue(2);
  voice.objectA.setValue(5);
  voice.objectB.setValue(4);
  voice.dampingA.setValue(.31);
  voice.dampingB.setValue(.49);
  voice.position.setValue(.37);
  voice.intensity.setValue(.66);
  voice.vibrato.setValue(.023);
  voice.air.setValue(.30);
  voice.widthA.setValue(.89);
  voice.widthB.setValue(.71);
  voice.levelA.setValue(.65);
  voice.levelB.setValue(.52);
  voice.routing.setValue(1);
  voice.couple.setValue(.51);
  voice.tuneB.setValue(-4.1);
  voice.volume.setValue(-3);
  const bow = noteRegion(project, plate.trackBox, "Non-melodic texture across the break");
  bow(.035,7.4,44,.87,-29);
  bow(7.426,6.79,44,.91,-31);
  band(project, plate.audioUnitBox, 211, 1480);
  drive(project, plate.audioUnitBox, 15, -10, "tanh");
  const echo = api.insertEffect(plate.audioUnitBox.audioEffects, fx.Delay) as DelayDeviceBox;
  echo.delayMusical.setValue(0);
  echo.delayMillis.setValue(38);
  echo.preSyncTimeLeft.setValue(0);
  echo.preSyncTimeRight.setValue(0);
  echo.preMillisTimeLeft.setValue(8);
  echo.preMillisTimeRight.setValue(29);
  echo.feedback.setValue(.21);
  echo.cross.setValue(.20);
  echo.dry.setValue(-4);
  echo.wet.setValue(-2);
  const space = api.insertEffect(plate.audioUnitBox.audioEffects, fx.DattorroReverb) as DattorroReverbDeviceBox;
  space.preDelay.setValue(19);
  space.bandwidth.setValue(.48);
  space.decay.setValue(.43);
  space.dry.setValue(0);
  space.wet.setValue(-12);
  const plateColor = band(project, plate.audioUnitBox, 245, 1780);
  plateColor.midBell.enabled.setValue(true);
  plateColor.midBell.frequency.setValue(1000);
  plateColor.midBell.gain.setValue(5);
  plate.audioUnitBox.volume.setValue(tuning.plates);
  automation(project, plate.audioUnitBox, "Stereo texture stays", [
    [0,tuning.plates - 5],[4.8,tuning.plates - 3],[7.2,tuning.plates - 1],[8.64,tuning.plates + 4],
    [9.14,tuning.plates + 4],[9.55,tuning.plates + 4],[10.02,tuning.plates - 2],[14.38,tuning.plates - 5],
  ]);

  const bus = AudioBusFactory.create(project.skeleton, "Shared overdrive return", IconSymbol.Effects, AudioUnitType.Aux,
    Colors.green, project.primaryAudioBusBox);
  const shared = bus.output.targetVertex.unwrap().box as AudioUnitBox;
  shared.volume.setValue(tuning.drive);
  for (const [source, gain] of [[acid,-5],[scraper.audioUnitBox,-2],[plate.audioUnitBox,-10]] as const) {
    AuxSendBox.create(boxGraph, UUID.generate(), send => {
      send.audioUnit.refer(source.auxSends);
      send.targetBus.refer(bus.input);
      send.routing.setValue(AudioSendRouting.Post);
      send.sendGain.setValue(gain);
      send.sendPan.setValue(0);
    });
  }
  band(project, shared, 2720, 11000);
  const fold = api.insertEffect(shared.audioEffects, fx.Fold) as FoldDeviceBox;
  fold.drive.setValue(.36);
  drive(project, shared, 25, -2);
  band(project, shared, 2280, 12900);
  automation(project, shared, "Overdrive carries the break", [
    [0,tuning.drive - 2],[6.9,tuning.drive],[8.63,tuning.drive + 2],[8.83,tuning.drive - 2],
    [9.03,tuning.drive + 3],[9.24,tuning.drive + 2],[9.56,tuning.drive],[9.86,tuning.drive],[14.38,tuning.drive - 2],
  ]);
  return { airDrive };
}

function burstLane(project: Project, patch: BurstPatch) {
  const { api } = project;
  const percussion = api.createInstrument(InstrumentFactories.OpenDrumPerc, {name:"Short overdriven metal bursts"});
  const {audioUnitBox: unit, instrumentBox: synth, trackBox} = percussion;
  synth.tune.setValue(371);
  synth.ratio.setValue(6.13);
  synth.index.setValue(.54);
  synth.bite.setValue(.018);
  synth.pitch.setValue(11);
  synth.sweep.setValue(.0048);
  synth.decay.setValue(patch.head);
  synth.curve.setValue(.28);
  synth.noise.setValue(.33);
  synth.drive.setValue(7);
  synth.volume.setValue(-5);
  unit.volume.setValue(patch.level);
  unit.panning.setValue(.035);
  const gate = noteRegion(project,trackBox,"Short sixteenths and varying accents");
  const accents = [
    [.92,.55,.79,.64,.95,.49,.86,.62],
    [.88,.58,.89,.60,.94,.61,.77,.53],
    [.94,.65,.79,.58,.98,.56,.81,.72],
    [.89,.63,.92,.66,.96,.62,.86,.57],
  ];
  for (let step=0; step<96; step++) {
    const at = step*.15+.010+(step%2?.002:0);
    if (at >= 8.83 && at < 9.60) continue;
    const bank = Math.floor(step/8);
    const strength = accents[bank%accents.length][step%8];
    // Keep the sub break in place. The high accents become more exposed ahead of it.
    const swell = at >= 7.8 && at < 8.78 ? 1.13 : at >= 9.6 ? patch.settle : 1;
    gate(at,.047,step%8===6 ? 66 : 65,Math.min(.99,strength*swell),[0,-14,8,3][step%4]);
  }
  gate(9.035,.043,63,.56);
  gate(9.184,.035,64,.27);
  gate(9.459,.031,62,.22);
  band(project,unit,1440,11700);
  const fold = api.insertEffect(unit.audioEffects,fx.Fold) as FoldDeviceBox;
  fold.drive.setValue(patch.fold);
  fold.overSampling.setValue(2);
  fold.volume.setValue(-6);
  const overdrive = drive(project,unit,patch.drive,-8);
  const shape = band(project,unit,patch.lowCut,14700);
  if (patch.cutBody !== undefined) {
    shape.lowShelf.enabled.setValue(true);
    shape.lowShelf.frequency.setValue(6000);
    shape.lowShelf.gain.setValue(patch.cutBody);
  }
  shape.highShelf.enabled.setValue(true);
  shape.highShelf.frequency.setValue(6900);
  shape.highShelf.gain.setValue(patch.shelf);
  return {fold,overdrive};
}

function sequence() {
  const stems: Note[][] = Array.from({ length: measures }, () => []);
  const pitchGroups = [
    [[1,39],[4,39],[7,39],[10,41],[13,39]],
    [[0,39],[3,39],[6,39],[7,46],[11,39],[14,39]],
    [[2,39],[5,39],[8,39],[11,41],[13,39]],
    [[0,39],[3,39],[5,39],[8,39]],
    [[1,39],[4,39],[8,39],[11,42],[15,39]],
    [[1,39],[3,39],[6,39],[7,41],[11,39],[14,39]],
  ];
  for (let bar = 0; bar < measures; bar++) {
    for (const [index, [step, pitch]] of pitchGroups[bar].entries()) {
      const frame = step * 7200 + (step % 2 ? 336 : 0);
      if ((bar * 16 + step) * .15 >= 8.72 && (bar * 16 + step) * .15 < 9.67) continue;
      stems[bar].push({ role:2, note:pitch, frame, gate: index % 3 === 0 ? 5940 : 3920, velocity: index % 3 === 0 ? 117 : 83, slide:pitch !== 39 && step % 2 === 1 });
    }
    for (const step of (bar === 3 ? [0,4,8] : [0,4,8,12])) {
      stems[bar].push({ role:3, note:36, frame:step*7200, gate:1600, velocity:step===0 ? 101 : 83, slide:false });
    }
    stems[bar].sort((a,b) => a.frame - b.frame);
  }
  return stems;
}

async function pluginReady(project: Project, plugin: WclapInstrumentBox) {
  let subscription: { terminate(): void } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve,reject) => {
      timer = setTimeout(() => reject(new Error("Open303 WebCLAP setup timed out")), 12000);
      subscription = project.engine.subscribeWclapStatus(UUID.toString(plugin.address.uuid), status => {
        if (status.state === "ready") resolve();
        if (status.state === "failed") reject(new Error(status.message));
      });
    });
  } finally {
    clearTimeout(timer);
    subscription?.terminate();
  }
}

function configureOpen303(project: Project, plugin: WclapInstrumentBox, unit: AudioUnitBox) {
    const fields = new Map(plugin.parameters.pointerHub.incoming().map(({ box }) => {
      const control = box as WclapParameterBox;
      return [control.label.getValue(), control.value];
    }));
    if (fields.size !== 6) throw new Error("Missing Open303 controls");
    project.editing.modify(() => {
      fields.get("Resonance")!.setValue(.64);
      fields.get("Waveform")!.setValue(.14);
      fields.get("Envelope")!.setValue(.43);
      fields.get("Decay")!.setValue(.12);
      fields.get("Accent")!.setValue(.83);
      automation(project, unit, "Resonant pulse", [[0,.28],[1.5,.40],[3.6,.43],[6.3,.37],[8.4,.28],[9.75,.44],[11.2,.38],[13.5,.48],[14.38,.28]],
        fields.get("Cutoff")!, ValueMapping.linear(0,1));
    });
    return [...fields.keys()];
}

async function send(name: string, payload: ArrayBuffer) {
  const result = await fetch("/capture/" + name, {method:"POST",body:payload});
  if (!result.ok) throw new Error("Capture failed for " + name);
}

async function run() {
  const context = new AudioContext({sampleRate:rate});
  try {
    await context.resume();
    const { env, manifest } = await createRackEnvironment(context);
    const scores = sequence();
    const archiveSamples = new GlobalSampleLoaderManager({fetch:async uuid => {
      const [audio, , meta] = await SampleStorage.get().load(uuid);
      return [audio,meta];
    }});
    for (const [index,burst] of tries.entries()) {
      if (index < 5) continue;
      const stock = createStockRack(env,manifest,bpm);
      try {
        const { project } = stock;
        const graph = project.editing.modify(() => {
          const acid = project.api.createInstrument(InstrumentFactories.Wclap,{name:"Open303 - recessed accent"});
          WclapStates.select(acid.instrumentBox,new URL(base+"webclap/open303.wclap.tar.gz",location.origin).href,"so.obliq.open303");
          stock.acid.audioUnitBox.mute.setValue(true);
          stock.drums.audioUnitBox.volume.setValue(-30);
          band(project,stock.drums.audioUnitBox,75,1750);
          const drumAndAcid = {...stock,acid} as unknown as typeof stock;
          scores.forEach((barNotes,bar) => appendScore(drumAndAcid,bpm,bar,barNotes,0));
          const texture = project.api.createInstrument(InstrumentFactories.Wclap,{name:"Procedural turbulence"});
          WclapStates.select(texture.instrumentBox,new URL(base+"webclap/turbulent-air.wclap.tar.gz",location.origin).href,"so.obliq.turbulent-air");
          const gritNote = noteRegion(project,texture.trackBox,"Seeded air under the metal attacks");
          gritNote(.025,8.795,52,.81);
          gritNote(9.012,.548,54,.96);
          gritNote(9.635,4.71,53,.79);
          const textureBand = band(project,texture.audioUnitBox,215,15300);
          textureBand.midBell.enabled.setValue(true);
          textureBand.midBell.frequency.setValue(1820);
          textureBand.midBell.gain.setValue(4.0);
          textureBand.highShelf.enabled.setValue(true);
          textureBand.highShelf.frequency.setValue(6200);
          textureBand.highShelf.gain.setValue(burst?.bedShelf ?? -3.5);
          const noise = tuning.noise ?? -31;
          texture.audioUnitBox.panning.setValue(.095);
          automation(project,texture.audioUnitBox,"Turbulence blooms as the sub disappears",[
            [0,noise-4],[2.1,noise-1],[4.65,noise-2],[6.5,noise],[8.69,noise],[8.94,noise-4],
            [9.05,noise+1],[9.42,noise],[9.67,noise-1],[10.7,noise-3],[13.2,noise-1],[14.38,noise-2],
          ]);
          const bed = build(project,acid.audioUnitBox,tuning);
          return { acid,texture,bed,bursts: burst ? burstLane(project,burst) : undefined };
        }).unwrap();
        project.startAudioWorklet();
        await Promise.all([
          pluginReady(project,graph.acid.instrumentBox), pluginReady(project,graph.texture.instrumentBox),
        ]);
        configureOpen303(project,graph.acid.instrumentBox,graph.acid.audioUnitBox);
        const profile = new ProjectProfile(UUID.generate(),project,{
          ...ProjectMeta.init("Red Desert Relay - Fault Pressure"),
          description:"Original 100 BPM industrial acid with live FM bursts and native openDAW overdrive.",tags:["Obliq","acid","industrial"]
        },Option.None);
        await Promise.all(manifest.samples.map(item => env.sampleManager.getAudioData(UUID.parse(item.uuid))));
        const bundle = await ProjectBundle.encode(profile,() => {});
        const reopened = (await ProjectBundle.decode({...env,sampleManager:archiveSamples},bundle)).project;
        try {
          const boxes = reopened.boxGraph.boxes();
          if (boxes.some(box => box instanceof AudioRegionBox)) throw new Error("Audio region in instrument-only project");
          const files = boxes.filter(box => box instanceof AudioFileBox).map(box => UUID.toString(box.address.uuid)).sort();
          if (files.join() !== manifest.samples.map(item => item.uuid).sort().join()) throw new Error("Unexpected embedded audio");
          const bounce = async (key: string) => {
            const mix = await OfflineEngineRenderer.renderSection(reopened,Option.None,{
              type:"song",label:"Fault Pressure",key,start:0,end:duration,tail:false,passes:1,
            },new DefaultObservableValue(0),AbortSignal.timeout(25000),rate);
            if (mix.numberOfFrames !== Math.round(seconds*rate) || mix.frames.length !== 2) throw new Error("Invalid DAW bounce");
            await send(key+".wav",WavFile.encodeFloats(mix));
          };
          await bounce("bursts-"+index);
          await send("bursts-"+index+".odb",bundle);
          if (graph.bursts) {
            const fold = reopened.boxGraph.findBox(graph.bursts.fold.address.uuid).unwrap() as FoldDeviceBox;
            const shaper = reopened.boxGraph.findBox(graph.bursts.overdrive.address.uuid).unwrap() as WaveshaperDeviceBox;
            reopened.editing.modify(() => { fold.enabled.setValue(false); shaper.enabled.setValue(false); });
            await bounce("bursts-clean-"+index);
          }
        } finally { reopened.terminate(); }
      } finally { stock.project.terminate(); }
    }
    return {bpm,seconds,takes:tries.length,embeddedAudio:"Fischer 808 kit",referenceLoaded:false};
  } finally { await context.close(); }
}

run().then(result => Object.assign(window,{result}),error => {
  Object.assign(window,{failure:error.stack ?? String(error)});
  console.error(error);
});
