import { DefaultObservableValue, Option, UUID, ValueMapping } from "@opendaw/lib-std";
import { Interpolation, WavFile } from "@opendaw/lib-dsp";
import { AudioBusFactory, InstrumentFactories, InterpolationFieldAdapter, ProjectSkeleton } from "@opendaw/studio-adapters";
import { AudioFileBox, AuxSendBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox, WclapDeviceBox } from "@opendaw/studio-boxes";
import type { AudioUnitBox, CrusherDeviceBox, DattorroReverbDeviceBox, DelayDeviceBox, FoldDeviceBox, RevampDeviceBox, StereoToolDeviceBox, WaveshaperDeviceBox, WclapParameterBox } from "@opendaw/studio-boxes";
import { AudioSendRouting, AudioUnitType, Colors, IconSymbol } from "@opendaw/studio-enums";
import { EffectFactories, GlobalSampleLoaderManager, OfflineEngineRenderer, Project, WclapStates } from "@opendaw/studio-core";
import { OPENDAW_SDK_VERSION } from "@opendaw/studio-sdk";
import { createRackEnvironment } from "./rack";

const rate = 48000;
const bpm = 100;
const seconds = 14.4;
const ticks = (time: number) => Math.round(time * 1600);
const duration = ticks(seconds);
const fx = EffectFactories.AudioNamed;
const base = import.meta.env.BASE_URL;
const assets = [
  { id: "3f55618e-13e8-41be-bb3a-423a242d9601", file: "tick.wav", name: "Synthesized metal tick", note: 42, length: .13 },
  { id: "3f55618e-13e8-41be-bb3a-423a242d9602", file: "strike.wav", name: "Synthesized ring strike", note: 46, length: .17 },
];
const breakTextureAsset = { id: "3f55618e-13e8-41be-bb3a-423a242d9603", file: "break-texture.wav",
  name: "Filtered distorted break texture", note: 43, length: .66 };
type Candidate = {
  id: string; pulseDb: number; dropoutDb: number; harmonicsDb: number; resonanceDb: number;
  tickDb: number; widthDb: number; widthRiseDb: number; tickShelfDb: number; rattleUpperDb: number;
  tickAccentDb?: number[]; roundPeaks?: boolean; unpitchedBreak?: boolean; perInstrumentFx?: boolean;
  motorDrive?: {
    device: "asymmetric" | "fold" | "crunch" | "openrb";
    inputDb?: number; outputDb?: number; returnDb: number; breakReturnDb?: number;
    resonantInput?: { levelDb: number; cutoffOffset: number; shared?: boolean; echoMs?: number };
  };
};
type DriveBench = { id: string; driveBenchDb: number };
const webclapIds = { crunch: "uk.co.signalsmith.basics.crunch", openrb: "studio.opendaw.openrb.distortion" };

type VoiceFx = {
  inputBand: [highPassHz: number, lowPassHz: number];
  foldDb?: number;
  shape: [curve: "asymmetric" | "tanh", inputDb: number, outputDb: number, wet: number];
  crush?: [bits: number, amount: number, wet: number];
  echo: [ms: number, rightOffsetMs: number, feedback: number, wetDb: number];
  reverb: [preDelayMs: number, decay: number, bandwidth: number, wetDb: number];
  lowPassHz: number;
};

const voiceEffects = {
  motor: { inputBand: [136, 1200], shape: ["tanh", 16, -13, .84], echo: [37, 7, .16, -13],
    reverb: [5, .21, .37, -18], lowPassHz: 2900 },
  acid: { inputBand: [170, 2100], foldDb: 6, shape: ["asymmetric", 11, -13, .92], echo: [58, 11, .17, -9],
    reverb: [8, .28, .36, -14], lowPassHz: 2500 },
  replies: { inputBand: [330, 2050], shape: ["tanh", 12, -7, .81], echo: [27, 8, .24, -8],
    reverb: [3, .36, .31, -12], lowPassHz: 2600 },
  metals: { inputBand: [1100, 6500], shape: ["tanh", 8, -5, .65], crush: [10, .18, .13], echo: [19, 7, .13, -14],
    reverb: [4, .22, .4, -16], lowPassHz: 7500 },
  break: { inputBand: [300, 3950], shape: ["asymmetric", 15, -13, .82], echo: [49, 21, .24, -7],
    reverb: [1, .38, .44, -8], lowPassHz: 4750 },
  halo: { inputBand: [220, 2250], shape: ["tanh", 7, -6, .60], echo: [101, 17, .26, -12],
    reverb: [19, .48, .31, -10], lowPassHz: 2900 },
} satisfies Record<string, VoiceFx>;

function addVoiceEffects(project: Project, unit: AudioUnitBox, patch: VoiceFx) {
  const { api } = project;
  const add = (factory: Parameters<typeof api.insertEffect>[1]) => api.insertEffect(unit.audioEffects, factory);
  const input = add(fx.Revamp) as RevampDeviceBox;
  input.highPass.enabled.setValue(true);
  input.highPass.frequency.setValue(patch.inputBand[0]);
  input.lowPass.enabled.setValue(true);
  input.lowPass.frequency.setValue(patch.inputBand[1]);
  if (patch.foldDb !== undefined) {
    const fold = add(fx.Fold) as FoldDeviceBox;
    fold.drive.setValue(patch.foldDb);
    fold.overSampling.setValue(2);
    fold.volume.setValue(-4);
  }
  const shape = add(fx.Waveshaper) as WaveshaperDeviceBox;
  shape.equation.setValue(patch.shape[0]);
  shape.inputGain.setValue(patch.shape[1]);
  shape.outputGain.setValue(patch.shape[2]);
  shape.mix.setValue(patch.shape[3]);
  if (patch.crush) {
    const crush = add(fx.Crusher) as CrusherDeviceBox;
    crush.bits.setValue(patch.crush[0]);
    crush.crush.setValue(patch.crush[1]);
    crush.mix.setValue(patch.crush[2]);
  }
  const output = add(fx.Revamp) as RevampDeviceBox;
  output.highPass.enabled.setValue(true);
  output.highPass.frequency.setValue(patch.inputBand[0] * .6);
  output.lowPass.enabled.setValue(true);
  output.lowPass.frequency.setValue(patch.lowPassHz);
  const echo = add(fx.Delay) as DelayDeviceBox;
  echo.delayMusical.setValue(0);
  echo.delayMillis.setValue(patch.echo[0]);
  echo.preSyncTimeLeft.setValue(0);
  echo.preSyncTimeRight.setValue(0);
  echo.preMillisTimeLeft.setValue(0);
  echo.preMillisTimeRight.setValue(patch.echo[1]);
  echo.cross.setValue(.19);
  echo.feedback.setValue(patch.echo[2]);
  echo.dry.setValue(0);
  echo.wet.setValue(patch.echo[3]);
  const room = add(fx.DattorroReverb) as DattorroReverbDeviceBox;
  room.preDelay.setValue(patch.reverb[0]);
  room.decay.setValue(patch.reverb[1]);
  room.bandwidth.setValue(patch.reverb[2]);
  room.dry.setValue(0);
  room.wet.setValue(patch.reverb[3]);
}

function automationLane(project: Project, unit: AudioUnitBox, label: string, points: readonly (readonly [number, number])[],
  field: Parameters<Project["api"]["createAutomationTrack"]>[1] = unit.volume, mapping = ValueMapping.DefaultDecibel) {
  const { api, boxGraph } = project;
  const track = api.createAutomationTrack(unit, field);
  const events = ValueEventCollectionBox.create(boxGraph, UUID.generate());
  ValueRegionBox.create(boxGraph, UUID.generate(), region => {
    region.position.setValue(0);
    region.duration.setValue(duration);
    region.loopDuration.setValue(duration);
    region.label.setValue(label);
    region.events.refer(events.owners);
    region.regions.refer(track.regions);
  });
  points.forEach(([at, value], index) => ValueEventBox.create(boxGraph, UUID.generate(), event => {
    event.position.setValue(ticks(at));
    event.index.setValue(index);
    event.value.setValue(mapping.x(value));
    InterpolationFieldAdapter.write(event.interpolation, Interpolation.Linear);
    event.events.refer(events.events);
  }));
}

function createAcidSource(project: Project, levelDb: number, cutoffOffset: number) {
  const { api } = project;
  const { audioUnitBox, instrumentBox, trackBox } = api.createInstrument(InstrumentFactories.Cubed, { name: "Resonant drive source" });
  audioUnitBox.volume.setValue(levelDb);
  instrumentBox.waveform.setValue(0);
  instrumentBox.cutoff.setValue(.32);
  instrumentBox.resonance.setValue(.78);
  instrumentBox.envMod.setValue(.68);
  instrumentBox.decay.setValue(.48);
  instrumentBox.accent.setValue(.82);
  const region = api.createNoteRegion({ trackBox, position: 0, duration, name: "Accented slides into motor drive" });
  // A small amount of gate overlap lets Cubed slide on the two emphasized gestures.
  const notes = [[.007, .061, 49, .86], [.184, .129, 49, .62], [.297, .23, 48, .68],
    [.589, .152, 53, .97], [.721, .222, 47, .8], [.967, .167, 48, .65]];
  const path = [[0, .47], [.083, .23], [.153, .30], [.312, .48], [.485, .35],
    [.593, .72], [.701, .62], [.832, .43], [.992, .51], [1.153, .38]];
  const points: Array<[number, number]> = [];
  for (let cell = 0; cell < 12; cell++) {
    const time = cell * 1.2;
    for (const [start, gate, pitch, velocity] of notes) api.createNoteEvent({
      owner: region, position: ticks(time + start), duration: ticks(gate),
      pitch: cell % 4 === 3 && start === .967 ? pitch - 2 : pitch, velocity,
    });
    const offset = cutoffOffset + (cell % 4 === 3 ? .055 : 0);
    for (const [at, cutoff] of path) points.push([time + at, Math.min(.95, Math.max(.1, offset + cutoff))]);
  }
  automationLane(project, audioUnitBox, "Cutoff into drive", points, instrumentBox.cutoff, ValueMapping.unipolar());
  return audioUnitBox;
}

function buildDriveBench(project: Project, candidate: DriveBench) {
  const { api } = project;
  api.setBpm(bpm);
  project.timelineBox.loopArea.enabled.setValue(false);
  const voice = createAcidSource(project, -5, 0);
  const bus = AudioBusFactory.create(project.skeleton, "Acid overdrive bench", IconSymbol.AudioBus,
    AudioUnitType.Bus, Colors.green);
  voice.output.refer(bus.input);
  const { audioEffects } = bus.output.targetVertex.unwrap().box as AudioUnitBox;
  const focus = api.insertEffect(audioEffects, fx.Revamp) as RevampDeviceBox;
  focus.highPass.enabled.setValue(true);
  focus.highPass.frequency.setValue(85);
  focus.lowPass.enabled.setValue(true);
  focus.lowPass.frequency.setValue(6500);
  const drive = api.insertEffect(audioEffects, fx.Waveshaper) as WaveshaperDeviceBox;
  drive.equation.setValue("asymmetric");
  drive.inputGain.setValue(candidate.driveBenchDb);
  drive.outputGain.setValue(-6);
  drive.mix.setValue(1);
  return drive;
}

function sweep(project: Project, candidate: Candidate) {
  const { api, boxGraph } = project;
  api.setBpm(bpm);
  project.timelineBox.loopArea.enabled.setValue(false);
  const lowBus = AudioBusFactory.create(project.skeleton, "Sub and harmonics", IconSymbol.AudioBus, AudioUnitType.Bus, Colors.blue);
  const low = lowBus.output.targetVertex.unwrap().box as AudioUnitBox;
  let webclap: WclapDeviceBox | undefined;
  let sendToSharedDrive: ((unit: AudioUnitBox, gain: number, routing: AudioSendRouting) => void) | undefined;

  function sendToBus(unit: AudioUnitBox, bus: typeof lowBus, gain: number, routing: AudioSendRouting) {
    AuxSendBox.create(boxGraph, UUID.generate(), send => {
      send.audioUnit.refer(unit.auxSends);
      send.targetBus.refer(bus.input);
      send.routing.setValue(routing);
      send.sendGain.setValue(gain);
      send.sendPan.setValue(0);
    });
  }

  function restPitchedSource(unit: AudioUnitBox) {
    // Gate before the sends so the FX tails carry the rest and oscillator timing stays in place.
    const trim = api.insertEffect(unit.audioEffects, fx.StereoTool) as StereoToolDeviceBox;
    automationLane(project, unit, "Pitched voice rest", [
      [0, 0], [8.53, 0], [8.62, -35], [8.88, -60], [9.66, -60], [9.77, 0], [14.35, 0],
    ], trim.volume, ValueMapping.decibel(-72, 0, 12));
  }

  function synth(name: string, gain: number, cutoff: number, voices = 1) {
    const product = api.createInstrument(InstrumentFactories.Vaporisateur, { name });
    const { instrumentBox: instrument, audioUnitBox, trackBox } = product;
    audioUnitBox.volume.setValue(gain);
    audioUnitBox.panning.setValue(0);
    instrument.attack.setValue(.009);
    instrument.decay.setValue(.14);
    instrument.sustain.setValue(1);
    instrument.release.setValue(.09);
    instrument.resonance.setValue(.71);
    instrument.cutoff.setValue(cutoff);
    instrument.unisonCount.setValue(voices);
    instrument.unisonDetune.setValue(12);
    instrument.unisonStereo.setValue(.86);
    const [oscillator] = instrument.oscillators.fields();
    oscillator.waveform.setValue(0);
    oscillator.volume.setValue(-9);
    const region = api.createNoteRegion({ trackBox, position: 0, duration, name });
    return { ...product, region };
  }
  function note(track: ReturnType<typeof synth>, hz: number, time: number, length: number, velocity: number) {
    const key = 69 + 12 * Math.log2(hz / 440);
    const pitch = Math.round(key);
    api.createNoteEvent({ owner: track.region, position: ticks(time), duration: ticks(length), pitch,
      cent: (key - pitch) * 100, velocity });
  }

  const sub = synth("40 Hz pressure", -3, 290);
  sub.audioUnitBox.output.refer(lowBus.input);
  note(sub, 40, 0, 14.37, .92);
  note(sub, 100 / 3, 0, 14.37, .28);
  const harmonics = synth("112–120 Hz motor", candidate.harmonicsDb, 470);
  harmonics.audioUnitBox.output.refer(lowBus.input);
  note(harmonics, 340 / 3, 0, 14.36, .55);
  note(harmonics, 120, 0, 14.36, .66);
  for (let cell = 0; cell < 12; cell++) {
    const time = cell * 1.2;
    note(harmonics, 126.7, time + .009, .056, .52);
    note(harmonics, 100, time + .61, .043, .32);
  }
  if (candidate.perInstrumentFx) {
    const band = AudioBusFactory.create(project.skeleton, "Motor overtones", IconSymbol.Effects,
      AudioUnitType.Aux, Colors.green, project.primaryAudioBusBox);
    const voice = band.output.targetVertex.unwrap().box as AudioUnitBox;
    addVoiceEffects(project, voice, voiceEffects.motor);
    sendToBus(harmonics.audioUnitBox, band, -7, AudioSendRouting.Pre);
    automationLane(project, voice, "Motor overtones at the rest", [
      [0, -22], [8.58, -22], [8.88, -34], [9.61, -34], [9.8, -22],
    ]);
  }
  if (candidate.motorDrive) {
    const { device, inputDb, outputDb, returnDb, breakReturnDb = returnDb - 4, resonantInput } = candidate.motorDrive;
    const driveBus = AudioBusFactory.create(project.skeleton, "Motor distortion return", IconSymbol.Effects,
      AudioUnitType.Aux, Colors.green, resonantInput ? project.primaryAudioBusBox : lowBus);
    const wet = driveBus.output.targetVertex.unwrap().box as AudioUnitBox;
    wet.volume.setValue(returnDb);
    const sendToDrive = (unit: AudioUnitBox, gain: number, routing: AudioSendRouting) => sendToBus(unit, driveBus, gain, routing);
    if (resonantInput) {
      const focus = api.insertEffect(wet.audioEffects, fx.Revamp) as RevampDeviceBox;
      focus.highPass.enabled.setValue(true);
      focus.highPass.frequency.setValue(155);
      focus.lowPass.enabled.setValue(true);
      focus.lowPass.frequency.setValue(4750);
      const acid = createAcidSource(project, resonantInput.levelDb, resonantInput.cutoffOffset);
      if (candidate.unpitchedBreak) restPitchedSource(acid);
      if (candidate.perInstrumentFx) {
        acid.volume.setValue(-24);
        addVoiceEffects(project, acid, voiceEffects.acid);
        sendToDrive(acid, -8, AudioSendRouting.Post);
      } else {
        acid.output.refer(driveBus.input);
      }
      if (resonantInput.shared) {
        sendToSharedDrive = sendToDrive;
        sendToDrive(harmonics.audioUnitBox, -13, AudioSendRouting.Pre);
      }
    } else {
      sendToDrive(harmonics.audioUnitBox, 0, AudioSendRouting.Pre);
    }
    if (candidate.unpitchedBreak) {
      const { instrumentBox, audioUnitBox, trackBox } = api.createInstrument(InstrumentFactories.Playfield,
        { name: "Unpitched drive texture" });
      const { id, name, note, length } = breakTextureAsset;
      audioUnitBox.volume.setValue(candidate.perInstrumentFx ? -11 : -29);
      if (candidate.perInstrumentFx) {
        addVoiceEffects(project, audioUnitBox, voiceEffects.break);
        sendToDrive(audioUnitBox, -14, AudioSendRouting.Post);
      } else {
        audioUnitBox.output.refer(driveBus.input);
      }
      const file = AudioFileBox.create(boxGraph, UUID.parse(id), box => box.fileName.setValue(name));
      const pad = api.createPlayfieldPad(instrumentBox, note, InstrumentFactories.Nano, file).result().instrumentBox;
      pad.fixedPitch.setValue(true);
      pad.rootKey.setValue(note);
      pad.oneShot.setValue(true);
      const region = api.createNoteRegion({ trackBox, position: 0, duration, name });
      api.createNoteEvent({ owner: region, position: ticks(9), duration: ticks(length), pitch: note, velocity: .83 });
    }
    if (device === "fold") {
      const crusher = api.insertEffect(wet.audioEffects, fx.Fold) as FoldDeviceBox;
      crusher.drive.setValue(inputDb ?? 0);
      crusher.volume.setValue(outputDb ?? 0);
      crusher.overSampling.setValue(2);
    } else if (device === "asymmetric") {
      const shape = api.insertEffect(wet.audioEffects, fx.Waveshaper) as WaveshaperDeviceBox;
      shape.equation.setValue("asymmetric");
      shape.inputGain.setValue(inputDb ?? 0);
      shape.outputGain.setValue(outputDb ?? 0);
      shape.mix.setValue(1);
    } else {
      webclap = api.insertEffect(wet.audioEffects, fx.Wclap) as WclapDeviceBox;
      const url = new URL(base + "webclap/" + device + ".wclap.tar.gz", location.origin);
      WclapStates.select(webclap, url.href, webclapIds[device]);
    }
    if (resonantInput?.echoMs) {
      const echo = api.insertEffect(wet.audioEffects, fx.Delay) as DelayDeviceBox;
      echo.delayMusical.setValue(0);
      echo.delayMillis.setValue(resonantInput.echoMs);
      echo.preSyncTimeLeft.setValue(0);
      echo.preSyncTimeRight.setValue(0);
      echo.preMillisTimeLeft.setValue(0);
      echo.preMillisTimeRight.setValue(13);
      echo.cross.setValue(.16);
      echo.feedback.setValue(.24);
      echo.dry.setValue(0);
      echo.wet.setValue(-2);
    }
    const band = api.insertEffect(wet.audioEffects, fx.Revamp) as RevampDeviceBox;
    band.highPass.enabled.setValue(true);
    band.highPass.frequency.setValue(160);
    band.highPass.order.setValue(3);
    band.lowPass.enabled.setValue(true);
    band.lowPass.frequency.setValue(resonantInput ? 4700 : 3400);
    if (resonantInput) {
      const room = api.insertEffect(wet.audioEffects, fx.DattorroReverb) as DattorroReverbDeviceBox;
      room.preDelay.setValue(11);
      room.decay.setValue(.35);
      room.bandwidth.setValue(.55);
      room.dry.setValue(0);
      room.wet.setValue(-14);
      automationLane(project, wet, "Drive return through the bass break", [
        [0, returnDb], [7.2, returnDb], [8.85, returnDb + 1.5], [9.09, breakReturnDb],
        [9.55, breakReturnDb], [9.68, returnDb], [14.35, returnDb],
      ]);
    }
  }
  const pulsePattern = [.1, .36, .02, .32, .16, .46, .12, .63];
  const pulse = Array.from({ length: 96 }, (_, i) => [i * .15, -candidate.pulseDb * pulsePattern[i % 8]] as const);
  // Preserve the beat layer across the sub dropout.
  const drop = [[8.98, 0], [9.075, -candidate.dropoutDb], [9.57, -candidate.dropoutDb], [9.665, 0]] as const;
  automationLane(project, low, "Sub pulse and break", [
    ...pulse.filter(([time]) => time < 8.98),
    ...drop,
    ...pulse.filter(([time]) => time > 9.665),
  ]);

  const rattle = synth("Short resonant motor replies", candidate.resonanceDb, 2200);
  rattle.instrumentBox.attack.setValue(.003);
  rattle.instrumentBox.release.setValue(.037);
  const upperOscillator = rattle.instrumentBox.oscillators.fields()[1];
  upperOscillator.waveform.setValue(2);
  upperOscillator.octave.setValue(2);
  upperOscillator.volume.setValue(candidate.rattleUpperDb);
  for (let cell = 0; cell < 12; cell++) {
    const time = cell * 1.2;
    note(rattle, 820 / 3, time + .012, .066, .74);
    note(rattle, 1060 / 3, time + .614, .045, .55);
    note(rattle, cell % 3 === 2 ? 231 : 214, time + .758, .078, .42);
  }
  if (candidate.unpitchedBreak) restPitchedSource(rattle.audioUnitBox);
  if (candidate.perInstrumentFx) {
    rattle.audioUnitBox.volume.setValue(candidate.resonanceDb - 5);
    addVoiceEffects(project, rattle.audioUnitBox, voiceEffects.replies);
    sendToSharedDrive?.(rattle.audioUnitBox, -11, AudioSendRouting.Post);
  } else {
    sendToSharedDrive?.(rattle.audioUnitBox, -9, AudioSendRouting.Pre);
  }

  const metals = api.createInstrument(InstrumentFactories.Playfield, { name: "Telemetry synthesized metals" });
  metals.audioUnitBox.volume.setValue(candidate.tickDb);
  for (const asset of assets) {
    const file = AudioFileBox.create(boxGraph, UUID.parse(asset.id), box => box.fileName.setValue(asset.name));
    const { instrumentBox } = api.createPlayfieldPad(metals.instrumentBox, asset.note, InstrumentFactories.Nano, file).result();
    instrumentBox.fixedPitch.setValue(true);
    instrumentBox.rootKey.setValue(asset.note);
    instrumentBox.oneShot.setValue(true);
  }
  const metalNotes = api.createNoteRegion({ trackBox: metals.trackBox, position: 0, duration, name: "Eight-step metal phrase" });
  const attacks = [.43, .69, .57, .29, .92, .66, .62, .31];
  for (let i = 0; i < 96; i++) {
    const step = i % 8;
    const cycle = Math.floor(i / 8);
    const swing = step === 4 ? .039 : .017;
    const decoration = cycle >= 7 && (step === 2 || step === 6) ? (cycle % 3 - 1) * .09 : 0;
    const accent = 10 ** ((candidate.tickAccentDb?.[step] ?? 0) / 20);
    const at = i * .15 + swing;
    const softHit = candidate.unpitchedBreak && at >= 8.85 && at < 9.68;
    api.createNoteEvent({ owner: metalNotes, position: ticks(at), duration: ticks(.052),
      pitch: step === 4 ? 46 : 42, velocity: Math.min(1, (attacks[step] + decoration) * accent) * (softHit ? .55 : 1) });
  }
  const color = api.insertEffect(metals.audioUnitBox.audioEffects, fx.Revamp) as RevampDeviceBox;
  color.highPass.enabled.setValue(true);
  color.highPass.frequency.setValue(2200);
  color.highShelf.enabled.setValue(true);
  color.highShelf.frequency.setValue(7200);
  color.highShelf.gain.setValue(candidate.tickShelfDb);
  if (candidate.perInstrumentFx) addVoiceEffects(project, metals.audioUnitBox, voiceEffects.metals);
  sendToSharedDrive?.(metals.audioUnitBox, candidate.perInstrumentFx ? -14 : -7, AudioSendRouting.Post);

  const halo = synth("Detuned stereo resonator", candidate.widthDb, 2500, 3);
  halo.instrumentBox.attack.setValue(.2);
  halo.instrumentBox.release.setValue(.36);
  const haloOsc = halo.instrumentBox.oscillators.fields()[0];
  haloOsc.waveform.setValue(2);
  note(halo, 238, 0, 14.1, .62);
  note(halo, 705, 2.4, 11.7, .26);
  if (candidate.perInstrumentFx) {
    addVoiceEffects(project, halo.audioUnitBox, voiceEffects.halo);
  } else {
    const tail = api.insertEffect(halo.audioUnitBox.audioEffects, fx.DattorroReverb) as DattorroReverbDeviceBox;
    tail.preDelay.setValue(14);
    tail.bandwidth.setValue(.65);
    tail.decay.setValue(.48);
    tail.dry.setValue(-1);
    tail.wet.setValue(-9);
  }
  const early = candidate.widthDb;
  const late = Math.min(0, early + candidate.widthRiseDb);
  automationLane(project, halo.audioUnitBox, "Stereo texture reveal", [
    [0, early], [1.1, early - 2], [6.98, early - 5], [7.25, late - 3], [8.6, late],
    ...(candidate.unpitchedBreak ? [[8.72, late - .13], [8.9, late - 14], [9.6, late - 14], [9.8, late - 3.3]] as const
      : [[9.5, late - 1]] as const),
    [10.15, late - 6], [12.35, late - 7], [14.3, early],
  ]);
  if (candidate.roundPeaks) {
    const drive = api.insertEffect(project.primaryAudioUnitBox.audioEffects, fx.Waveshaper) as WaveshaperDeviceBox;
    drive.equation.setValue("tanh");
    drive.inputGain.setValue(10);
    drive.outputGain.setValue(-9.7);
    drive.mix.setValue(.55);
  }
  return webclap;
}

async function configureWebclap(project: Project, plugin: WclapDeviceBox, device: string) {
  project.startAudioWorklet();
  const uuid = UUID.toString(plugin.address.uuid);
  let subscription: { terminate(): void } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("WebCLAP load timed out: " + device)), 9500);
      subscription = project.engine.subscribeWclapStatus(uuid, status => {
        if (status.state === "ready") resolve();
        if (status.state === "failed") reject(new Error(device + ": " + status.message));
      });
    });
    const parameters = plugin.parameters.pointerHub.incoming().map(({ box }) => box as WclapParameterBox);
    const controls = device === "openrb" ? { amount: .78, shape: 9 / 32 } : { fuzz: .36 };
    project.editing.modify(() => {
      for (const [label, amount] of Object.entries(controls)) {
        const parameter = parameters.find(box => box.label.getValue().toLowerCase() === label);
        if (!parameter) throw new Error("Missing WebCLAP parameter: " + label);
        const min = parameter.min.getValue();
        parameter.value.setValue(min + amount * (parameter.max.getValue() - min));
      }
    });
    return parameters.map(box => ({ name: box.label.getValue(), value: box.value.getValue() }));
  } finally {
    clearTimeout(timer);
    subscription?.terminate();
  }
}

async function renderAll() {
  const context = new AudioContext({ sampleRate: rate });
  try {
    await context.resume();
    const { env } = await createRackEnvironment(context);
    const request = async (path: string) => {
      const result = await fetch(base + path);
      if (!result.ok) throw new Error("Cannot load " + path);
      return result;
    };
    const candidates: (Candidate | DriveBench)[] = await (await request("candidates.json")).json();
    const requestedAssets = candidates.some(candidate => !("driveBenchDb" in candidate)) ? [...assets] : [];
    if (candidates.some(candidate => "unpitchedBreak" in candidate && candidate.unpitchedBreak)) requestedAssets.push(breakTextureAsset);
    const files = new Map(await Promise.all(requestedAssets.map(async asset => {
      const data = WavFile.decodeFloats(await (await request(asset.file)).arrayBuffer());
      return [asset.id, { data, asset }] as const;
    })));
    const sampleManager = new GlobalSampleLoaderManager({ fetch: async uuid => {
      const entry = files.get(UUID.toString(uuid));
      if (!entry) throw new Error("Unknown musical asset");
      return [entry.data, { name: entry.asset.name, duration: entry.asset.length, bpm, sample_rate: rate, origin: "import" }];
    } });
    const webclapControls: Record<string, unknown> = {};
    for (const candidate of candidates) {
      let project = Project.fromSkeleton({ ...env, sampleManager }, ProjectSkeleton.empty({
        createDefaultUser: true, createOutputMaximizer: false,
      }));
      try {
        const bench = "driveBenchDb" in candidate;
        const device = project.editing.modify(() => bench ? buildDriveBench(project, candidate) : sweep(project, candidate))
          .unwrapOrUndefined();
        const plugin = device instanceof WclapDeviceBox ? device : undefined;
        if (plugin && !bench) {
          webclapControls[candidate.id] = await configureWebclap(project, plugin, candidate.motorDrive!.device);
          // Offline render attaches to its source graph. Copy the settings from the worklet graph first.
          const settingsProject = project;
          project = settingsProject.copy();
          settingsProject.terminate();
        }
        const render = () => OfflineEngineRenderer.renderSection(project, Option.None, {
          type: "song", key: candidate.id, label: "Telemetry audition", start: 0, end: duration, tail: false, passes: 1,
        }, new DefaultObservableValue(0), AbortSignal.timeout(22000), rate);
        const capture = async (name: string) => {
          const mix = await render();
          if (mix.numberOfFrames !== Math.round(seconds * rate) || mix.frames.length !== 2) throw new Error("Invalid Telemetry render format");
          const result = await fetch("/capture/" + name + ".wav", { method: "POST", body: WavFile.encodeFloats(mix) });
          if (!result.ok) throw new Error("Failed to capture " + name);
        };
        await capture(candidate.id);
        if (device) {
          const copied = project.boxGraph.findBox(device.address.uuid).unwrap() as WclapDeviceBox | WaveshaperDeviceBox;
          project.editing.modify(() => copied.enabled.setValue(false));
          await capture(candidate.id + "-bypass");
        }
      } finally {
        project.terminate();
      }
    }
    const perInstrumentFx = candidates.some(candidate => "perInstrumentFx" in candidate && candidate.perInstrumentFx);
    return { sdk: OPENDAW_SDK_VERSION, bpm, seconds, candidates, webclapControls,
      voiceEffects: perInstrumentFx ? voiceEffects : undefined };
  } finally {
    await context.close();
  }
}

renderAll().then(result => Object.assign(window, { result }), error => {
  Object.assign(window, { failure: error.stack ?? String(error) });
  console.error(error);
});
