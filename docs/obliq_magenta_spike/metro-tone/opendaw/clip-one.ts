import { DefaultObservableValue, Option, UUID, ValueMapping } from "@opendaw/lib-std";
import { AudioData, Interpolation, WavFile } from "@opendaw/lib-dsp";
import { AudioBusFactory, InstrumentFactories, InterpolationFieldAdapter, ProjectSkeleton } from "@opendaw/studio-adapters";
import { AudioFileBox, AuxSendBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox } from "@opendaw/studio-boxes";
import type { AudioUnitBox, DattorroReverbDeviceBox, DelayDeviceBox, RevampDeviceBox, WaveshaperDeviceBox } from "@opendaw/studio-boxes";
import { AudioSendRouting, AudioUnitType, Colors, IconSymbol } from "@opendaw/studio-enums";
import { EffectFactories, GlobalSampleLoaderManager, OfflineEngineRenderer, Project } from "@opendaw/studio-core";
import { OPENDAW_SDK_VERSION } from "@opendaw/studio-sdk";
import { createRackEnvironment } from "./rack";

const rate = 48000;
const seconds = 8;
const bpm = 120;
const ticks = (second: number) => Math.round(second * 1920);
const duration = ticks(seconds);
const acidId = "cece79f6-0431-4634-aa67-08f4e98ba809";
const acidSample = { name: "Relay dry Open303 take", duration: seconds, bpm, sample_rate: rate, origin: "import" as const };
const effects = EffectFactories.AudioNamed;
const frequencyMapping = ValueMapping.exponential(20, 20000);
const turnaroundPilot = import.meta.env.VITE_OBLIQ_TURNAROUND_PILOT === "1";

function lane(project: Project, unit: AudioUnitBox, field: Parameters<Project["api"]["createAutomationTrack"]>[1],
  label: string, points: ReadonlyArray<readonly [number, number]>, mapping: { x(value: number): number }) {
  const { api, boxGraph } = project;
  const track = api.createAutomationTrack(unit, field);
  const collection = ValueEventCollectionBox.create(boxGraph, UUID.generate());
  ValueRegionBox.create(boxGraph, UUID.generate(), region => {
    region.position.setValue(0);
    region.duration.setValue(duration);
    region.loopDuration.setValue(duration);
    region.label.setValue(label);
    region.events.refer(collection.owners);
    region.regions.refer(track.regions);
  });
  return points.map(([second, value], index) => ValueEventBox.create(boxGraph, UUID.generate(), event => {
    event.position.setValue(ticks(second));
    event.index.setValue(index);
    event.value.setValue(mapping.x(value));
    InterpolationFieldAdapter.write(event.interpolation, Interpolation.Linear);
    event.events.refer(collection.events);
  }));
}

function eq(project: Project, unit: AudioUnitBox, low: number, high?: number) {
  const filter = project.api.insertEffect(unit.audioEffects, effects.Revamp) as RevampDeviceBox;
  filter.highPass.enabled.setValue(true);
  filter.highPass.frequency.setValue(low);
  if (high !== undefined) {
    filter.lowPass.enabled.setValue(true);
    filter.lowPass.frequency.setValue(high);
  }
  return filter;
}

function saturate(project: Project, unit: AudioUnitBox, input: number, output: number, wet: number) {
  const drive = project.api.insertEffect(unit.audioEffects, effects.Waveshaper) as WaveshaperDeviceBox;
  drive.equation.setValue("tanh");
  drive.inputGain.setValue(input);
  drive.outputGain.setValue(output);
  drive.mix.setValue(wet);
}

async function run() {
  const context = new AudioContext({ sampleRate: rate });
  let project: Project | undefined;
  try {
    await context.resume();
    const response = await fetch(import.meta.env.BASE_URL + "input.wav");
    if (!response.ok) throw new Error("Missing the original dry Open303 take");
    const decoded = await context.decodeAudioData(await response.arrayBuffer());
    if (decoded.length !== rate * seconds) throw new Error("Expected an eight-second Open303 take");
    const audio = AudioData.create(rate, decoded.length, decoded.numberOfChannels);
    audio.frames.forEach((destination, channel) => destination.set(decoded.getChannelData(channel)));
    const { env, manifest } = await createRackEnvironment(context);
    const samples = new GlobalSampleLoaderManager({
      fetch: async uuid => {
        const key = UUID.toString(uuid);
        if (key === acidId) return [audio, acidSample];
        const pad = manifest.samples.find(sample => sample.uuid === key);
        if (!pad) throw new Error("Unexpected audio source " + key);
        const sample = await fetch(import.meta.env.BASE_URL + "fischer/" + pad.file);
        if (!sample.ok) throw new Error("Missing sample " + pad.file);
        const data = WavFile.decodeFloats(await sample.arrayBuffer());
        return [data, { name: pad.name, duration: pad.duration, bpm, sample_rate: data.sampleRate, origin: "import" }];
      },
    });
    const session = Project.fromSkeleton({ ...env, sampleManager: samples }, ProjectSkeleton.empty({
      createDefaultUser: true, createOutputMaximizer: false,
    }));
    project = session;
    const { api, boxGraph } = session;
    const { bandBus, breakEvents } = session.editing.modify(() => {
      api.setBpm(bpm);
      session.timelineBox.loopArea.enabled.setValue(false);
      const dryBand = AudioBusFactory.create(session.skeleton, "Music and space", IconSymbol.AudioBus, AudioUnitType.Bus, Colors.blue);
      const band = dryBand.output.targetVertex.unwrap().box as AudioUnitBox;
      const ambience = AudioBusFactory.create(session.skeleton, "Dark echo and plate", IconSymbol.Effects, AudioUnitType.Aux, Colors.green, dryBand);
      const space = ambience.output.targetVertex.unwrap().box as AudioUnitBox;
      const delay = api.insertEffect(space.audioEffects, effects.Delay) as DelayDeviceBox;
      // Millisecond choices at 120 BPM. The two echo taps fall at 3 and 5 sixteenths.
      delay.delayMusical.setValue(0);
      delay.delayMillis.setValue(250);
      delay.preSyncTimeLeft.setValue(0);
      delay.preSyncTimeRight.setValue(0);
      delay.preMillisTimeLeft.setValue(187.5);
      delay.preMillisTimeRight.setValue(312.5);
      delay.cross.setValue(.34);
      delay.feedback.setValue(.22);
      delay.dry.setValue(-7);
      delay.wet.setValue(-5);
      const plate = api.insertEffect(space.audioEffects, effects.DattorroReverb) as DattorroReverbDeviceBox;
      plate.preDelay.setValue(19);
      plate.bandwidth.setValue(.66);
      plate.decay.setValue(.58);
      plate.damping.setValue(.57);
      plate.dry.setValue(-2);
      plate.wet.setValue(-7);
      eq(session, space, 260, 4500);

      const acid = api.createInstrument(InstrumentFactories.Tape, { name: "Open303 lead" });
      acid.audioUnitBox.volume.setValue(-9);
      acid.audioUnitBox.output.refer(dryBand.input);
      const acidFile = AudioFileBox.create(boxGraph, UUID.parse(acidId), box => {
        box.fileName.setValue(acidSample.name);
        box.endInSeconds.setValue(seconds);
      });
      api.createNotStretchedRegion({ boxGraph, targetTrack: acid.trackBox, audioFileBox: acidFile,
        sample: { ...acidSample, uuid: acidId }, position: 0, name: acidSample.name });
      const sweep = eq(session, acid.audioUnitBox, 100, 1050);
      sweep.lowPass.order.setValue(1);
      sweep.lowPass.q.setValue(1.12);
      lane(session, acid.audioUnitBox, sweep.lowPass.frequency, "Acid filter sweep", [
        [0, 1050], [1.25, 1660], [2.4, 3700], [3.3, 1850], [4.22, 3200],
        [4.8, 1150], [5.85, 4000], [6.55, 2350], [7.4, 3000], [7.99, 1050],
      ], frequencyMapping);
      saturate(session, acid.audioUnitBox, 14, -11, .66);

      const pad = api.createInstrument(InstrumentFactories.Vaporisateur, { name: "Held F minor pad" });
      pad.audioUnitBox.volume.setValue(-19);
      pad.audioUnitBox.output.refer(dryBand.input);
      const synth = pad.instrumentBox;
      synth.cutoff.setValue(1270);
      synth.resonance.setValue(.18);
      synth.attack.setValue(.22);
      synth.decay.setValue(.8);
      synth.sustain.setValue(.77);
      synth.release.setValue(.41);
      synth.unisonCount.setValue(3);
      synth.unisonDetune.setValue(8);
      synth.unisonStereo.setValue(.58);
      const [saw, triangle] = synth.oscillators.fields();
      saw.volume.setValue(-12);
      triangle.waveform.setValue(1);
      triangle.volume.setValue(-18);
      triangle.octave.setValue(1);
      triangle.tune.setValue(-4);
      eq(session, pad.audioUnitBox, 150, 3450);
      const chord = api.createNoteRegion({ trackBox: pad.trackBox, position: 0, duration, name: "Held F, A-flat and C" });
      [53, 56, 60].forEach(pitch => api.createNoteEvent({ owner: chord, position: 0, duration, pitch, velocity: .66 }));

      function drumTrack(label: string, ids: string[]) {
        const drums = api.createInstrument(InstrumentFactories.Playfield, { name: label });
        for (const slug of ids) {
          const sample = manifest.samples.find(pad => pad.id === slug);
          if (!sample) throw new Error("Missing Fischer pad " + slug);
          const file = AudioFileBox.create(boxGraph, UUID.parse(sample.uuid), box => box.fileName.setValue(sample.name));
          const { cellBox, instrumentBox } = api.createPlayfieldPad(drums.instrumentBox, sample.note, InstrumentFactories.Nano, file).result();
          instrumentBox.label.setValue(sample.name);
          instrumentBox.rootKey.setValue(sample.note);
          instrumentBox.oneShot.setValue(true);
          instrumentBox.fixedPitch.setValue(true);
          cellBox.gain.setValue(sample.gainDb);
        }
        return drums;
      }
      const kick = drumTrack("Fischer 808 round kick", ["kick"]);
      kick.audioUnitBox.volume.setValue(-9);
      const kickEq = eq(session, kick.audioUnitBox, 30, 3600);
      kickEq.lowBell.enabled.setValue(true);
      kickEq.lowBell.frequency.setValue(137);
      kickEq.lowBell.gain.setValue(2.1);
      kickEq.lowBell.q.setValue(.85);
      saturate(session, kick.audioUnitBox, 4, -3, .27);
      const kickPattern = api.createNoteRegion({ trackBox: kick.trackBox, position: 0, duration, name: "Four on the floor" });
      for (let beat = 0; beat < 16; beat++) api.createNoteEvent({
        owner: kickPattern, position: beat * 960, duration: 240, pitch: 36, velocity: beat % 4 === 0 ? .94 : .88,
      });

      const hats = drumTrack("Tucked Fischer hats", ["closed-hat", "open-hat"]);
      hats.audioUnitBox.output.refer(dryBand.input);
      hats.audioUnitBox.volume.setValue(-13);
      eq(session, hats.audioUnitBox, 3000, 11300);
      const hatPattern = api.createNoteRegion({ trackBox: hats.trackBox, position: 0, duration, name: "Swung hats and turnaround" });
      for (let beat = 0; beat < 16; beat++) {
        api.createNoteEvent({ owner: hatPattern, position: beat * 960 + 480, duration: 120, pitch: 46, velocity: .58 });
        api.createNoteEvent({ owner: hatPattern, position: beat * 960 + 266, duration: 100, pitch: 42, velocity: beat % 2 ? .37 : .48 });
        if (beat % 2 === 1 || beat === 9) api.createNoteEvent({
          owner: hatPattern, position: beat * 960 + 747, duration: 90, pitch: 42, velocity: beat === 9 ? .56 : .42,
        });
      }
      for (const [unit, gain] of [[acid.audioUnitBox, -9], [hats.audioUnitBox, -13], [pad.audioUnitBox, -22]] as const) {
        AuxSendBox.create(boxGraph, UUID.generate(), send => {
          send.audioUnit.refer(unit.auxSends);
          send.targetBus.refer(ambience.input);
          send.routing.setValue(AudioSendRouting.Post);
          send.sendGain.setValue(gain);
          send.sendPan.setValue(.5);
        });
      }
      const breakEvents = lane(session, band, band.volume, "Kick-only breaks", [
        [0, 0], [4.38, 0], [4.4, -96], [4.8, -96], [4.83, 0], [7.48, 0], [7.5, -96], [7.999, -96],
      ], ValueMapping.DefaultDecibel);
      saturate(session, session.primaryAudioUnitBox, 11, -10, .65);
      return { bandBus: band, breakEvents };
    }).unwrap();

    const render = () => OfflineEngineRenderer.renderSection(session, Option.None, {
      type: "song", key: "clip-one", label: "Clip 1 acid house", start: 0, end: duration, tail: false, passes: 1,
    }, new DefaultObservableValue(0), AbortSignal.timeout(20000), rate);
    async function capture(name: string, data: ArrayBuffer) {
      const result = await fetch("/capture/" + name, { method: "POST", body: data });
      if (!result.ok) throw new Error("Capture failed for " + name);
    }
    const mix = await render();
    if (mix.numberOfFrames !== rate * seconds || mix.frames.length !== 2) throw new Error("Unexpected bounce format");
    await capture("clip-one-raw.wav", WavFile.encodeFloats(mix));
    session.editing.modify(() => bandBus.mute.setValue(true));
    const kickOnly = await render();
    await capture("clip-one-kick.wav", WavFile.encodeFloats(kickOnly));
    if (turnaroundPilot) {
      const filterEvents = session.editing.modify(() => {
        bandBus.mute.setValue(false);
        // Open the first mute for the control. Keep the last-beat cut in every take.
        for (const event of breakEvents.slice(2, 4)) event.value.setValue(ValueMapping.DefaultDecibel.x(0));
        const filter = api.insertEffect(bandBus.audioEffects, effects.Revamp) as RevampDeviceBox;
        filter.highPass.enabled.setValue(false);
        filter.lowPass.enabled.setValue(true);
        filter.lowPass.frequency.setValue(20000);
        return lane(session, bandBus, filter.lowPass.frequency, "Filtered turnaround", [
          [0, 20000], [4.38, 20000], [4.4, 20000], [4.8, 20000], [4.83, 20000], [7.999, 20000],
        ], frequencyMapping);
      }).unwrap();
      for (const cutoff of [20000, 1100, 1700, 2500, 3300, 4100, 5000]) {
        session.editing.modify(() => {
          for (const event of filterEvents.slice(2, 4)) event.value.setValue(frequencyMapping.x(cutoff));
        });
        await capture(`turnaround-${cutoff}.wav`, WavFile.encodeFloats(await render()));
      }
    }
    return { sdk: OPENDAW_SDK_VERSION, bpm, frames: mix.numberOfFrames, breakWindows: [[4.4, 4.8], [7.5, 8]] };
  } finally {
    project?.terminate();
    await context.close();
  }
}

run().then(result => Object.assign(window, { result }), error => {
  Object.assign(window, { failure: error.stack ?? String(error) });
  console.error(error);
});
