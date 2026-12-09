import { DefaultObservableValue, Option, UUID, ValueMapping } from "@opendaw/lib-std";
import { AnimationFrame } from "@opendaw/lib-dom";
import { Interpolation, WavFile } from "@opendaw/lib-dsp";
import { AudioBusFactory, InstrumentFactories, InterpolationFieldAdapter, ProjectSkeleton } from "@opendaw/studio-adapters";
import { AudioFileBox, AudioRegionBox, AuxSendBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox } from "@opendaw/studio-boxes";
import type { AudioUnitBox, CorrodeDeviceBox, DattorroReverbDeviceBox, DelayDeviceBox, FoldDeviceBox,
  RevampDeviceBox, TidalDeviceBox, WaveshaperDeviceBox } from "@opendaw/studio-boxes";
import { AudioSendRouting, AudioUnitType, Colors, IconSymbol } from "@opendaw/studio-enums";
import { AudioWorklets, EffectFactories, GlobalSampleLoaderManager, GlobalSoundfontLoaderManager, OfflineEngineRenderer,
  Project, ProjectBundle, ProjectMeta, ProjectProfile, SampleService, SoundfontService, Workers } from "@opendaw/studio-core";
import { WasmEngine } from "@opendaw/studio-core-wasm";
import workersUrl from "@opendaw/studio-core/workers-main.js?worker&url";
import processorUrl from "@opendaw/studio-core-wasm/wasm-processor.js?url";
import offlineWorkerUrl from "@opendaw/studio-core-wasm/wasm-offline-worker.js?worker&url";

const sampleRate = 48_000;
const bpm = 95;
const beats = 24;
const secondsPerBeat = 60 / bpm;
const seconds = beats * secondsPerBeat;
const duration = beats * 960;
const ticks = (beat: number) => Math.round(960 * beat);
const fx = EffectFactories.AudioNamed;
type Point = readonly [beat: number, value: number];
type Mix = { pressure: number; bow: number; drones: number; hall: number; wash: number; feedback: number; drive: number; introCut?: number; midCut?: number; tail?: number };
const mixes: Mix[] = [
  { pressure:-7, bow:-14, drones:-15, hall:-7, wash:-12, feedback:.78, drive:15 },
  { pressure:-8, bow:-17, drones:-17, hall:-4.5, wash:-11, feedback:.87, drive:17 },
  { pressure:-8, bow:-17, drones:-19, hall:-3, wash:-8, feedback:.90, drive:18 },
  { pressure:3, bow:-18, drones:-19, hall:-4, wash:-9, feedback:.90, drive:17, introCut:6, midCut:4, tail:2 },
  { pressure:4, bow:-16, drones:-17, hall:-4.5, wash:-10, feedback:.875, drive:18, introCut:7, midCut:6, tail:2 },
  { pressure:4, bow:-18, drones:-19, hall:-2.5, wash:-9, feedback:.91, drive:18, introCut:7, midCut:5, tail:3 },
];

function region(project: Project, track: Parameters<Project["api"]["createNoteRegion"]>[0]["trackBox"], name: string) {
  const owner = project.api.createNoteRegion({trackBox:track,position:0,duration,name});
  return (beat: number, gate: number, pitch: number, velocity: number, cent = 0) =>
    project.api.createNoteEvent({owner,position:ticks(beat),duration:ticks(gate),pitch,velocity,cent});
}

function automation(project: Project, unit: AudioUnitBox, label: string, points: readonly Point[],
  field: Parameters<Project["api"]["createAutomationTrack"]>[1] = unit.volume, mapping = ValueMapping.DefaultDecibel) {
  const { api, boxGraph } = project;
  const track = api.createAutomationTrack(unit,field);
  const collection = ValueEventCollectionBox.create(boxGraph,UUID.generate());
  ValueRegionBox.create(boxGraph,UUID.generate(),box => {
    box.position.setValue(0);
    box.duration.setValue(duration);
    box.loopDuration.setValue(duration);
    box.label.setValue(label);
    box.events.refer(collection.owners);
    box.regions.refer(track.regions);
  });
  points.forEach(([beat,value],index) => ValueEventBox.create(boxGraph,UUID.generate(),box => {
    box.position.setValue(ticks(beat));
    box.index.setValue(index);
    box.value.setValue(mapping.x(value));
    InterpolationFieldAdapter.write(box.interpolation,Interpolation.Linear);
    box.events.refer(collection.events);
  }));
}

function filter(project: Project, unit: AudioUnitBox, low: number, high: number) {
  const eq = project.api.insertEffect(unit.audioEffects,fx.Revamp) as RevampDeviceBox;
  eq.highPass.enabled.setValue(true);
  eq.highPass.frequency.setValue(low);
  eq.lowPass.enabled.setValue(true);
  eq.lowPass.frequency.setValue(high);
  return eq;
}

function saturate(project: Project, unit: AudioUnitBox, curve: string, drive: number, trim: number, mix: number) {
  const shaper = project.api.insertEffect(unit.audioEffects,fx.Waveshaper) as WaveshaperDeviceBox;
  shaper.equation.setValue(curve);
  shaper.inputGain.setValue(drive);
  shaper.outputGain.setValue(trim);
  shaper.mix.setValue(mix);
  return shaper;
}

function plate(project: Project, unit: AudioUnitBox, preDelay: number, decay: number, damping: number) {
  const verb = project.api.insertEffect(unit.audioEffects,fx.DattorroReverb) as DattorroReverbDeviceBox;
  verb.preDelay.setValue(preDelay);
  verb.bandwidth.setValue(.67);
  verb.decay.setValue(decay);
  verb.damping.setValue(damping);
  verb.inputDiffusion1.setValue(.76);
  verb.inputDiffusion2.setValue(.70);
  verb.decayDiffusion1.setValue(.71);
  verb.decayDiffusion2.setValue(.53);
  verb.excursionRate.setValue(.34);
  verb.excursionDepth.setValue(.61);
  verb.dry.setValue(-72);
  verb.wet.setValue(0);
  return verb;
}

function build(project: Project, mix: Mix) {
  const {api,boxGraph} = project;
  api.setBpm(bpm);
  project.timelineBox.loopArea.enabled.setValue(false);
  function aux(name: string, db: number) {
    const bus = AudioBusFactory.create(project.skeleton,name,IconSymbol.Effects,AudioUnitType.Aux,Colors.green,project.primaryAudioBusBox);
    const unit = bus.output.targetVertex.unwrap().box as AudioUnitBox;
    unit.volume.setValue(db);
    return {bus,unit};
  }
  function send(source: AudioUnitBox, dest: ReturnType<typeof aux>, gain: number) {
    AuxSendBox.create(boxGraph,UUID.generate(),send => {
      send.audioUnit.refer(source.auxSends);
      send.targetBus.refer(dest.bus.input);
      send.routing.setValue(AudioSendRouting.Post);
      send.sendGain.setValue(gain);
      send.sendPan.setValue(0);
    });
  }

  const room = aux("Long dark plate",mix.hall);
  filter(project,room.unit,158,7300);
  plate(project,room.unit,26,mix.feedback,.28);
  const plateColor = filter(project,room.unit,176,6300);
  if (mix.midCut) {
    plateColor.midBell.enabled.setValue(true);
    plateColor.midBell.frequency.setValue(1390);
    plateColor.midBell.q.setValue(.71);
    plateColor.midBell.gain.setValue(-mix.midCut);
  }

  const wash = aux("Overdriven stereo reflections",mix.wash);
  filter(project,wash.unit,270,6200);
  const reflection = api.insertEffect(wash.unit.audioEffects,fx.Delay) as DelayDeviceBox;
  reflection.delayMusical.setValue(0);
  reflection.delayMillis.setValue(342);
  reflection.preSyncTimeLeft.setValue(0);
  reflection.preSyncTimeRight.setValue(0);
  reflection.preMillisTimeLeft.setValue(28);
  reflection.preMillisTimeRight.setValue(118);
  reflection.feedback.setValue(.49);
  reflection.cross.setValue(.38);
  reflection.lfoSpeed.setValue(.29);
  reflection.lfoDepth.setValue(.16);
  reflection.dry.setValue(-12);
  reflection.wet.setValue(-3);
  plate(project,wash.unit,13,mix.feedback-.045,.15);
  const returnDrive = saturate(project,wash.unit,"asymmetric",mix.drive+6,-10,.84);
  const washColor = filter(project,wash.unit,278,7250);
  if (mix.midCut) {
    washColor.midBell.enabled.setValue(true);
    washColor.midBell.frequency.setValue(1550);
    washColor.midBell.q.setValue(.82);
    washColor.midBell.gain.setValue(-mix.midCut*.66);
  }
  if (mix.introCut) {
    for (const [bus,level] of [[room,mix.hall],[wash,mix.wash]] as const) {
      automation(project,bus.unit,"The room opens as the center falls away",[
        [0,level-mix.introCut],[2.35,level-mix.introCut],[3.32,level-2.5],[4.4,level],
        [9.19,level],[10.4,level-2],[12.2,level-2],[13.4,level],[16.9,level+1],
        [18.3,level-1.5],[20.5,level],[23.42,level+(mix.tail??0)],[23.965,-65],
      ]);
    }
  }

  const pressure = api.createInstrument(InstrumentFactories.Vaporisateur,{name:"Centered sub pressure"});
  const subVoice = pressure.instrumentBox;
  subVoice.attack.setValue(.041);
  subVoice.release.setValue(.115);
  subVoice.sustain.setValue(1);
  subVoice.cutoff.setValue(116);
  subVoice.resonance.setValue(.03);
  subVoice.unisonCount.setValue(1);
  const [fundamental,upper] = subVoice.oscillators.fields();
  fundamental.waveform.setValue(0);
  fundamental.volume.setValue(mix.introCut ? 0 : -2);
  upper.waveform.setValue(0);
  upper.octave.setValue(1);
  upper.volume.setValue(-30);
  pressure.audioUnitBox.volume.setValue(mix.pressure);
  filter(project,pressure.audioUnitBox,29,119);
  const sub = region(project,pressure.trackBox,"Long holds and open spaces");
  sub(0,3.18,29,.94);
  sub(10.4,1.95,29,.91);
  sub(14.11,.78,29,.87);
  sub(18.27,1.54,29,.94);
  sub(20.21,.96,29,.79);
  automation(project,pressure.audioUnitBox,"Pressure swells",[
    [0,mix.pressure-2],[1.3,mix.pressure],[2.62,mix.pressure-.6],[3.19,mix.pressure-3],
    [10.4,mix.pressure-1],[11.7,mix.pressure],[14.1,mix.pressure-3],[18.3,mix.pressure-.5],[21.2,mix.pressure-3],[23.9,mix.pressure-4],
  ]);

  const knock = api.createInstrument(InstrumentFactories.OpenDrumKick,{name:"Sub impact"});
  knock.audioUnitBox.volume.setValue(-21);
  knock.instrumentBox.tune.setValue(50);
  knock.instrumentBox.sweep.setValue(.047);
  knock.instrumentBox.pitch.setValue(11);
  knock.instrumentBox.decay.setValue(.24);
  knock.instrumentBox.click.setValue(.05);
  knock.instrumentBox.tone.setValue(980);
  knock.instrumentBox.rumble.setValue(.06);
  filter(project,knock.audioUnitBox,35,740);
  const thud = region(project,knock.trackBox,"Occasional off-grid impacts");
  for (const [beat,vel] of [[0,.93],[2.02,.55],[10.41,.87],[14.13,.72],[18.29,.89],[20.21,.62]]) thud(beat,.16,36,vel);

  const bow = api.createInstrument(InstrumentFactories.Korpus,{name:"Bowed bronze resonator"});
  const bronze = bow.instrumentBox;
  bronze.exciter.setValue(2);
  bronze.objectA.setValue(5);
  bronze.objectB.setValue(4);
  bronze.dampingA.setValue(.18);
  bronze.dampingB.setValue(.34);
  bronze.position.setValue(.31);
  bronze.intensity.setValue(.72);
  bronze.vibrato.setValue(.054);
  bronze.air.setValue(.26);
  bronze.widthA.setValue(.89);
  bronze.widthB.setValue(.82);
  bronze.levelA.setValue(.73);
  bronze.levelB.setValue(.61);
  bronze.routing.setValue(1);
  bronze.couple.setValue(.64);
  bronze.tuneB.setValue(-6.3);
  bronze.volume.setValue(-6);
  bow.audioUnitBox.volume.setValue(mix.bow);
  const rub = region(project,bow.trackBox,"Bowed swells");
  rub(.12,4.55,52,.80,-13);
  rub(4.72,4.89,55,.90,7);
  rub(9.62,3.85,52,.78,-14);
  rub(13.6,3.89,55,.87,-9);
  rub(17.95,1.98,52,.89,-16);
  filter(project,bow.audioUnitBox,176,6350);
  const bowDrive = saturate(project,bow.audioUnitBox,"asymmetric",mix.drive+3,-9,.82);
  const grit = api.insertEffect(bow.audioUnitBox.audioEffects,fx.Corrode) as CorrodeDeviceBox;
  grit.mode.setValue(1);
  grit.frequency.setValue(990);
  grit.width.setValue(1.45);
  grit.amount.setValue(23);
  automation(project,bow.audioUnitBox,"Friction rises before the space opens",[
    [0,mix.bow-2],[3.2,mix.bow+1],[5.1,mix.bow-1],[8.1,mix.bow+2],[10.4,mix.bow-2],
    [13.96,mix.bow+1],[17.2,mix.bow+2],[20.2,mix.bow-3],[23.9,mix.bow-9],
  ]);
  send(bow.audioUnitBox,room,-1);
  send(bow.audioUnitBox,wash,-3.5);

  const spread = [
    {name:"Lower drifting oscillator",pan:-.68,base:53,cent:-11,wave:2,delta:4},
    {name:"Upper drifting oscillator",pan:.68,base:60,cent:13,wave:1,delta:-3},
  ];
  const droneDrives: WaveshaperDeviceBox[] = [];
  for (const side of spread) {
    const tone = api.createInstrument(InstrumentFactories.Vaporisateur,{name:side.name});
    const v = tone.instrumentBox;
    const [main,beating] = v.oscillators.fields();
    main.waveform.setValue(side.wave);
    main.volume.setValue(-7);
    beating.waveform.setValue(1);
    beating.volume.setValue(-20);
    beating.octave.setValue(1);
    beating.tune.setValue(side.cent/100);
    v.attack.setValue(.45);
    v.release.setValue(.52);
    v.sustain.setValue(.69);
    v.cutoff.setValue(970);
    v.resonance.setValue(.22);
    v.unisonCount.setValue(2);
    v.unisonDetune.setValue(.12);
    v.unisonStereo.setValue(.33);
    tone.audioUnitBox.panning.setValue(side.pan);
    tone.audioUnitBox.volume.setValue(mix.drones);
    const hold = region(project,tone.trackBox,"Overlapping held pitches");
    hold(.43,3.1,side.base,.67,side.cent);
    hold(3.5,5.7,side.base+side.delta,.77,side.cent);
    hold(9.1,4.7,side.base,.69,side.cent);
    hold(13.32,6.48,side.base+side.delta,.78,side.cent);
    filter(project,tone.audioUnitBox,177,4200);
    const shake = api.insertEffect(tone.audioUnitBox.audioEffects,fx.Tidal) as TidalDeviceBox;
    shake.rate.setValue(side.pan > 0 ? 1.26 : .92);
    shake.depth.setValue(.46);
    shake.offset.setValue(.15);
    shake.channelOffset.setValue(.41);
    droneDrives.push(saturate(project,tone.audioUnitBox,"tanh",mix.drive-1,-8,.86));
    const smooth = filter(project,tone.audioUnitBox,181,6100);
    smooth.midBell.enabled.setValue(true);
    smooth.midBell.frequency.setValue(370);
    smooth.midBell.gain.setValue(-2);
    automation(project,tone.audioUnitBox,"Stereo drone opens during the bass gap",[
      [0,mix.drones-8],[2.4,mix.drones-4],[3.7,mix.drones+1],[5.6,mix.drones+3],[7.8,mix.drones+1],
      [10.4,mix.drones-3],[13.4,mix.drones],[16.8,mix.drones+2],[19.5,mix.drones-1],[21.2,mix.drones-7],[23.9,mix.drones-15],
    ]);
    send(tone.audioUnitBox,room,-1);
    send(tone.audioUnitBox,wash,-3);
  }

  const splinter = api.createInstrument(InstrumentFactories.OpenDrumPerc,{name:"Sparse electrical strike"});
  const edge = splinter.instrumentBox;
  edge.tune.setValue(568);
  edge.ratio.setValue(2.73);
  edge.index.setValue(.77);
  edge.bite.setValue(.033);
  edge.pitch.setValue(9);
  edge.sweep.setValue(.018);
  edge.decay.setValue(.24);
  edge.curve.setValue(.24);
  edge.noise.setValue(.22);
  edge.drive.setValue(9);
  splinter.audioUnitBox.volume.setValue(-28);
  const tick = region(project,splinter.trackBox,"Impacts into the long return");
  for (const [beat,pitch,velocity] of [[1.04,63,.68],[2.58,61,.52],[4.86,66,.62],[7.28,61,.63],
    [9.35,62,.84],[11.82,63,.52],[13.22,66,.58],[15.32,58,.87],[17.71,63,.64],[19.76,61,.71]]) tick(beat,.16,pitch,velocity);
  filter(project,splinter.audioUnitBox,458,7300);
  const fold = api.insertEffect(splinter.audioUnitBox.audioEffects,fx.Fold) as FoldDeviceBox;
  fold.drive.setValue(13);
  fold.overSampling.setValue(2);
  fold.volume.setValue(-5);
  send(splinter.audioUnitBox,room,0);
  send(splinter.audioUnitBox,wash,-1);
  return { wet:[room.unit.address.uuid,wash.unit.address.uuid], stages:[bowDrive,returnDrive,...droneDrives,fold].map(box => box.address.uuid) };
}

async function capture(name: string, payload: ArrayBuffer) {
  const response = await fetch("/capture/"+name,{method:"POST",body:payload});
  if (!response.ok) throw new Error("Capture failed for "+name);
}

async function run() {
  const context = new AudioContext({sampleRate});
  try {
    await context.resume();
    AnimationFrame.start(window);
    await Workers.install(workersUrl);
    WasmEngine.install({processorUrl,offlineWorkerUrl,wasmUrl:import.meta.env.BASE_URL.replace(/\/$/,"")});
    if (!await WasmEngine.ensureReady(context)) throw new Error("openDAW engine did not load");
    const env = {audioContext:context,audioWorklets:new AudioWorklets(context),
      sampleService:new SampleService(context),soundfontService:new SoundfontService(),
      sampleManager:new GlobalSampleLoaderManager({fetch:async () => { throw new Error("Unexpected sample"); }}),
      soundfontManager:new GlobalSoundfontLoaderManager({fetch:async () => { throw new Error("Unexpected SoundFont"); }}),
    };
    for (const [index,preset] of mixes.entries()) {
      if (index !== 5) continue;
      const project = Project.fromSkeleton(env,ProjectSkeleton.empty({createDefaultUser:true,createOutputMaximizer:false}));
      try {
        const graph = project.editing.modify(() => build(project,preset)).unwrap();
        const profile = new ProjectProfile(UUID.generate(),project,{
          ...ProjectMeta.init("Red Desert Relay - Glass Chamber"),
          description:"Original 95 BPM industrial drone with native openDAW instruments, stereo plate and overdrive.",tags:["Obliq","industrial","drone"]
        },Option.None);
        const bundle = await ProjectBundle.encode(profile,() => {});
        const bounce = async (key: string, bypass?: "room"|"drive") => {
          const reopened = (await ProjectBundle.decode(env,bundle)).project;
          try {
            if (reopened.boxGraph.boxes().some(box => box instanceof AudioRegionBox || box instanceof AudioFileBox)) {
              throw new Error("Unexpected audio playback track or embedded audio file");
            }
            if (bypass === "room") reopened.editing.modify(() => {
              graph.wet.forEach(id => (reopened.boxGraph.findBox(id).unwrap() as AudioUnitBox).mute.setValue(true));
            });
            if (bypass === "drive") reopened.editing.modify(() => {
              graph.stages.forEach(id => (reopened.boxGraph.findBox(id).unwrap() as WaveshaperDeviceBox).enabled.setValue(false));
            });
            const mix = await OfflineEngineRenderer.renderSection(reopened,Option.None,
              {type:"song",key,label:"Glass Chamber",start:0,end:duration,tail:false,passes:1},
              new DefaultObservableValue(0),AbortSignal.timeout(25000),sampleRate);
            if (Math.abs(mix.numberOfFrames-Math.round(seconds*sampleRate))>1 || mix.frames.length!==2) {
              throw new Error("Unexpected bounce format: "+mix.numberOfFrames);
            }
            await capture(key+".wav",WavFile.encodeFloats(mix));
          } finally { reopened.terminate(); }
        };
        await capture("glass-"+index+".odb",bundle);
        await bounce("glass-"+index);
        await bounce("glass-no-room-"+index,"room");
        await bounce("glass-no-drive-"+index,"drive");
      } finally { project.terminate(); }
    }
    return {bpm,seconds,takes:mixes.length,embeddedAudioFiles:0,bypasses:["room","drive"]};
  } finally { await context.close(); }
}

run().then(result => Object.assign(window,{result}),error => {
  Object.assign(window,{failure:error.stack ?? String(error)});
  console.error(error);
});
