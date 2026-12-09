import { DefaultObservableValue, Option, UUID } from "@opendaw/lib-std";
import { Interpolation, WavFile } from "@opendaw/lib-dsp";
import { AudioBusFactory, InstrumentFactories, InterpolationFieldAdapter } from "@opendaw/studio-adapters";
import { AudioFileBox, AudioRegionBox, AuxSendBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox } from "@opendaw/studio-boxes";
import type { AudioUnitBox, DattorroReverbDeviceBox, DelayDeviceBox, FoldDeviceBox, RevampDeviceBox, WaveshaperDeviceBox, WclapInstrumentBox, WclapParameterBox } from "@opendaw/studio-boxes";
import { AudioSendRouting, AudioUnitType, Colors, IconSymbol } from "@opendaw/studio-enums";
import { EffectFactories, GlobalSampleLoaderManager, OfflineEngineRenderer, ProjectBundle, ProjectMeta, ProjectProfile, SampleStorage, WclapStates } from "@opendaw/studio-core";
import type { Project } from "@opendaw/studio-core";
import { appendScore, createRackEnvironment, createStockRack } from "./rack";
import type { Note } from "./rack";

const rate = 48000;
const bpm = 120;
const measures = 8;
const barTicks = 3840;
const duration = barTicks * measures;
const base = import.meta.env.BASE_URL;
const fx = EffectFactories.AudioNamed;

type Step = [step: number, pitch: number, length: number, velocity: number, slide?: boolean];

// Original writing. Each row has independently chosen pitches, gates, accents, and slides.
const phrases: Step[][] = [
  [[1,37,.9,114],[3,37,.6,79],[6,37,1.1,102],[7,44,.72,112,true],[11,37,.85,93],[14,35,.78,102]],
  [[1,37,.85,119],[4,37,.6,87],[6,37,1.1,93],[7,38,.8,108,true],[10,37,.7,80],[13,35,1.1,101],[14,37,.7,115,true]],
  [[0,37,.8,119],[3,37,.73,90],[5,37,.75,101],[7,44,.63,110],[10,37,1.15,102],[11,49,.75,115,true],[14,37,1,90]],
  [[1,37,.9,113],[4,37,.67,84],[6,37,1.1,105],[7,35,.81,101,true],[10,37,.7,87],[12,44,.64,118]],
  [[1,37,.95,119],[3,37,.62,89],[6,37,1.1,111],[7,44,.8,115,true],[10,37,.58,88],[12,38,.62,103],[15,37,.75,109]],
  [[0,37,.7,115],[2,37,.6,92],[5,35,.7,108],[7,37,.62,105],[10,37,1.1,103],[11,44,.75,119,true],[14,38,1.1,109],[15,37,.7,120,true]],
  [[1,37,.78,115],[3,37,.65,80],[6,37,1.1,113],[7,44,.65,109,true],[10,37,.78,81],[13,37,.65,101],[15,35,.55,101]],
  [[0,37,.85,118],[2,37,.73,87],[4,37,1.1,110],[5,38,.8,115,true],[8,37,.63,88],[11,35,1.1,107],[12,37,.68,120,true]],
];

function perform(bar: number): Note[] {
  const stepFrames = 6000;
  const note = (role: number, step: number, pitch: number, length: number, velocity: number, slide = false): Note => ({
    role, frame: Math.round(step * stepFrames), gate: Math.round(length * stepFrames), note: pitch, velocity, slide,
  });
  const phrase = phrases[bar].map(([step, pitch, length, velocity, slide]) => {
    const pull = step % 2 ? .035 : 0;
    return note(2, step + pull, pitch, length, velocity, slide);
  });
  const drums = [0, 4, 8, 12].map(step => note(3, step, 36, .5, step === 0 ? 117 : 109));
  if (bar !== 0) drums.push(note(5, 4.055, 39, .6, 70), note(5, 12.035, 39, .6, 78));
  for (const step of (bar < 2 ? [2, 10, 14] : [2, 6, 10, 14])) {
    if (!(bar === 3 && step === 14)) drums.push(note(6, step + .028, 46, .6, step === 10 ? 82 : 71));
  }
  for (const step of (bar < 2 ? [3, 7, 11, 15] : [1, 3, 5, 7, 9, 11, 13, 15])) {
    if (bar === 3 && step > 12 || bar === 7 && step > 13) continue;
    drums.push(note(4, step + .10, 42, .25, step % 4 === 3 ? 63 : 42));
  }
  return [...phrase, ...drums].sort((a, b) => a.frame - b.frame);
}

function lane(project: Project, unit: AudioUnitBox, field: Parameters<Project["api"]["createAutomationTrack"]>[1],
              label: string, points: ReadonlyArray<readonly [position: number, level: number]>) {
  const { api, boxGraph } = project;
  const track = api.createAutomationTrack(unit, field);
  const sequence = ValueEventCollectionBox.create(boxGraph, UUID.generate());
  ValueRegionBox.create(boxGraph, UUID.generate(), region => {
    region.position.setValue(0);
    region.duration.setValue(duration);
    region.loopDuration.setValue(duration);
    region.label.setValue(label);
    region.events.refer(sequence.owners);
    region.regions.refer(track.regions);
  });
  points.forEach(([position, value], index) => ValueEventBox.create(boxGraph, UUID.generate(), event => {
    event.position.setValue(Math.min(duration - 1, Math.round(position * barTicks)));
    event.index.setValue(index);
    event.value.setValue(value);
    InterpolationFieldAdapter.write(event.interpolation, Interpolation.Linear);
    event.events.refer(sequence.events);
  }));
}

function configureFx(project: Project, acid: AudioUnitBox) {
  const { api, boxGraph } = project;
  function returnBus(name: string, db: number) {
    const bus = AudioBusFactory.create(project.skeleton, name, IconSymbol.Effects, AudioUnitType.Aux,
      Colors.green, project.primaryAudioBusBox);
    const unit = bus.output.targetVertex.unwrap().box as AudioUnitBox;
    unit.volume.setValue(db);
    return { bus, unit };
  }
  function send(unit: AudioUnitBox, bus: ReturnType<typeof returnBus>["bus"], db: number) {
    return AuxSendBox.create(boxGraph, UUID.generate(), effect => {
      effect.audioUnit.refer(unit.auxSends);
      effect.targetBus.refer(bus.input);
      effect.routing.setValue(AudioSendRouting.Post);
      effect.sendGain.setValue(db);
      effect.sendPan.setValue(0);
    });
  }
  function filter(unit: AudioUnitBox, low: number, high: number) {
    const device = api.insertEffect(unit.audioEffects, fx.Revamp) as RevampDeviceBox;
    device.highPass.enabled.setValue(true);
    device.highPass.frequency.setValue(low);
    device.lowPass.enabled.setValue(true);
    device.lowPass.frequency.setValue(high);
    return device;
  }
  acid.volume.setValue(-8);
  filter(acid, 57, 6900);

  const metal = api.createInstrument(InstrumentFactories.Vaporisateur, { name: "Gated metal texture" });
  const synth = metal.instrumentBox;
  metal.audioUnitBox.volume.setValue(-21);
  synth.attack.setValue(.008);
  synth.release.setValue(.055);
  synth.sustain.setValue(.55);
  synth.cutoff.setValue(2260);
  synth.resonance.setValue(.37);
  synth.unisonCount.setValue(1);
  const [driver, upper] = synth.oscillators.fields();
  driver.waveform.setValue(1);
  driver.volume.setValue(-11);
  upper.waveform.setValue(2);
  upper.octave.setValue(2);
  upper.volume.setValue(-9);
  filter(metal.audioUnitBox, 225, 5100);
  const texture = api.createNoteRegion({ trackBox: metal.trackBox, position: 0, duration, name: "Short offbeat bursts" });
  for (const [bar, steps] of [[0,[10]],[1,[2,10]],[2,[2,7,10,13]],[3,[2,7,10]],[4,[1,6,10,14]],[5,[2,5,10,14]],[6,[2,7,10,13]],[7,[2,6,10]]] as const) {
    steps.forEach((step, index) => api.createNoteEvent({ owner: texture, position: bar * barTicks + step * 240 + 19,
      duration: index % 2 ? 175 : 340, pitch: index % 2 ? 51 : 49, velocity: index % 2 ? .61 : .82 }));
  }

  const dirt = returnBus("Parallel acid overdrive", -4);
  send(acid, dirt.bus, -1.5);
  send(metal.audioUnitBox, dirt.bus, 0);
  filter(dirt.unit, 143, 4850);
  const fold = api.insertEffect(dirt.unit.audioEffects, fx.Fold) as FoldDeviceBox;
  fold.drive.setValue(.29);
  const shape = api.insertEffect(dirt.unit.audioEffects, fx.Waveshaper) as WaveshaperDeviceBox;
  shape.equation.setValue("asymmetric");
  shape.inputGain.setValue(22);
  shape.outputGain.setValue(-9);
  shape.mix.setValue(1);
  filter(dirt.unit, 193, 5500);

  const repeats = returnBus("Stereo echo and dark room", -8);
  send(acid, repeats.bus, -10);
  send(dirt.unit, repeats.bus, -8);
  send(metal.audioUnitBox, repeats.bus, -13);
  filter(repeats.unit, 300, 5200);
  const echo = api.insertEffect(repeats.unit.audioEffects, fx.Delay) as DelayDeviceBox;
  echo.delayMusical.setValue(0);
  echo.delayMillis.setValue(187.5);
  echo.preSyncTimeLeft.setValue(0);
  echo.preSyncTimeRight.setValue(0);
  echo.preMillisTimeLeft.setValue(4);
  echo.preMillisTimeRight.setValue(125);
  echo.feedback.setValue(.36);
  echo.cross.setValue(.24);
  echo.dry.setValue(-72);
  echo.wet.setValue(0);
  const space = api.insertEffect(repeats.unit.audioEffects, fx.DattorroReverb) as DattorroReverbDeviceBox;
  space.preDelay.setValue(17);
  space.bandwidth.setValue(.48);
  space.decay.setValue(.37);
  space.dry.setValue(0);
  space.wet.setValue(-11);
  return dirt.unit.address.uuid;
}

async function armPlugin(project: Project, plugin: WclapInstrumentBox, acid: AudioUnitBox) {
  const uuid = UUID.toString(plugin.address.uuid);
  project.startAudioWorklet();
  let subscription: { terminate(): void } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Open303 WebCLAP setup timed out")), 14000);
      subscription = project.engine.subscribeWclapStatus(uuid, status => {
        if (status.state === "ready") resolve();
        if (status.state === "failed") reject(new Error(status.message));
      });
    });
    const fields = new Map(plugin.parameters.pointerHub.incoming().map(({ box }) => {
      const control = box as WclapParameterBox;
      return [control.label.getValue(), control.value];
    }));
    if (fields.size !== 6 || !fields.has("Cutoff")) throw new Error("Missing automatable Open303 controls");
    project.editing.modify(() => {
      fields.get("Resonance")!.setValue(.77);
      fields.get("Waveform")!.setValue(.15);
      fields.get("Envelope")!.setValue(.62);
      fields.get("Decay")!.setValue(.18);
      fields.get("Accent")!.setValue(.84);
      lane(project, acid, fields.get("Cutoff")!, "Acid cutoff", [
        [0,.30],[.8,.36],[1.35,.41],[2.5,.51],[3.43,.58],[3.78,.29],
        [4,.36],[4.64,.50],[5.47,.61],[6.08,.46],[6.78,.59],[7.5,.48],[7.95,.34],
      ]);
    });
    return [...fields.keys()];
  } finally {
    clearTimeout(timer);
    subscription?.terminate();
  }
}

async function capture(name: string, body: ArrayBuffer) {
  const response = await fetch("/capture/" + name, { method: "POST", body });
  if (!response.ok) throw new Error("Capture rejected for " + name);
}

async function run() {
  const context = new AudioContext({ sampleRate: rate });
  try {
    await context.resume();
    const { env, manifest } = await createRackEnvironment(context);
    const recorded = new GlobalSampleLoaderManager({ fetch: async uuid => {
      const [audio, , meta] = await SampleStorage.get().load(uuid);
      return [audio, meta];
    }});
    const stock = createStockRack(env, manifest, bpm);
    const { project } = stock;
    try {
      const setup = project.editing.modify(() => {
        const acid = project.api.createInstrument(InstrumentFactories.Wclap, { name: "Open303 acid" });
        WclapStates.select(acid.instrumentBox, new URL(base + "webclap/open303.wclap.tar.gz", location.origin).href, "so.obliq.open303");
        const rack = { ...stock, acid } as unknown as typeof stock;
        stock.acid.audioUnitBox.volume.setValue(-72);
        stock.drums.audioUnitBox.volume.setValue(-13);
        for (const { sample, cellBox } of stock.pads) {
          if (sample.control === 7) cellBox.gain.setValue(sample.gainDb + 2);
        }
        for (let bar = 0; bar < measures; bar++) appendScore(rack, bpm, bar, perform(bar), 0);
        const dirt = configureFx(project, acid.audioUnitBox);
        return { acid, dirt };
      }).unwrap();
      const controls = await armPlugin(project, setup.acid.instrumentBox, setup.acid.audioUnitBox);
      const profile = new ProjectProfile(UUID.generate(), project, {
        ...ProjectMeta.init("Red Desert Relay – Heat Sink"),
        description: "Original 120 BPM acid set with Open303 WebCLAP and Fischer 808 in openDAW.",
        tags: ["Obliq", "Red Desert", "acid"],
      }, Option.None);
      await Promise.all(manifest.samples.map(sample => env.sampleManager.getAudioData(UUID.parse(sample.uuid))));
      const bundle = await ProjectBundle.encode(profile, () => {});
      const render = async (filename: string, disable?: UUID.Bytes) => {
        const reopened = (await ProjectBundle.decode({ ...env, sampleManager: recorded }, bundle)).project;
        try {
          const boxes = reopened.boxGraph.boxes();
          if (boxes.some(box => box instanceof AudioRegionBox)) throw new Error("Unexpected playback regions");
          const sampleIds = boxes.filter(box => box instanceof AudioFileBox).map(box => UUID.toString(box.address.uuid)).sort();
          const expected = manifest.samples.map(sample => sample.uuid).sort();
          if (sampleIds.join() !== expected.join()) throw new Error("Unexpected audio assets");
          if (disable) {
            const channel = reopened.boxGraph.findBox(disable).unwrap() as AudioUnitBox;
            reopened.editing.modify(() => channel.volume.setValue(-72));
          }
          const mix = await OfflineEngineRenderer.renderSection(reopened, Option.None,
            { type: "song", label: "Original acid audition", key: filename, start: 0, end: duration,
              tail: false, passes: 1 }, new DefaultObservableValue(0), AbortSignal.timeout(22000), rate);
          if (mix.numberOfFrames !== 768000 || mix.frames.length !== 2) throw new Error("Invalid stereo project bounce");
          await capture(filename, WavFile.encodeFloats(mix));
        } finally { reopened.terminate(); }
      };
      await render("original.wav");
      await render("original-no-drive.wav", setup.dirt);
      await render("original-no-acid.wav", setup.acid.audioUnitBox.address.uuid);
      await capture("original.odb", bundle);
      return { project: "Heat Sink", controls, beats: 32, bpm, sampleRate: rate, embeddedAudio: "Fischer drum one-shots only" };
    } finally { project.terminate(); }
  } finally { await context.close(); }
}

run().then(result => Object.assign(window, { result }), error => {
  Object.assign(window, { failure: error.stack ?? String(error) });
  console.error(error);
});
