import { UUID, ValueMapping } from "@opendaw/lib-std";
import { Interpolation } from "@opendaw/lib-dsp";
import { InstrumentFactories, InterpolationFieldAdapter } from "@opendaw/studio-adapters";
import { AudioFileBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox } from "@opendaw/studio-boxes";
import type { AudioUnitBox, CorrodeDeviceBox, DattorroReverbDeviceBox, DelayDeviceBox, RevampDeviceBox, StereoToolDeviceBox, WaveshaperDeviceBox } from "@opendaw/studio-boxes";
import { EffectFactories } from "@opendaw/studio-core";
import type { Project } from "@opendaw/studio-core";

export const bpm = 100;
export const rate = 48000;
export const seconds = 14.4;
export const gritSampleId = UUID.parse("5e2bb5be-4f5f-4d50-8f08-3e26259c9b06");
export const gritSample = { name: "Mechanical air", bpm: 0, duration: 1.75, sample_rate: rate, origin: "openDAW" } as const;
const ticks = (time: number) => Math.round(time * bpm * 960 / 60);
export const duration = ticks(seconds);
const fx = EffectFactories.AudioNamed;
type LaneField = Parameters<Project["api"]["createAutomationTrack"]>[1];

function automate(project: Project, unit: AudioUnitBox, label: string, points: readonly (readonly [number, number])[],
  field: LaneField = unit.volume, mapping = ValueMapping.DefaultDecibel) {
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
  points.forEach(([time, value], index) => ValueEventBox.create(boxGraph, UUID.generate(), event => {
    event.position.setValue(ticks(time));
    event.index.setValue(index);
    event.value.setValue(mapping.x(value));
    InterpolationFieldAdapter.write(event.interpolation, Interpolation.Linear);
    event.events.refer(sequence.events);
  }));
}

function band(project: Project, unit: AudioUnitBox, highPassHz: number, lowPassHz: number) {
  const eq = project.api.insertEffect(unit.audioEffects, fx.Revamp) as RevampDeviceBox;
  eq.highPass.enabled.setValue(true);
  eq.highPass.frequency.setValue(highPassHz);
  eq.lowPass.enabled.setValue(true);
  eq.lowPass.frequency.setValue(lowPassHz);
  return eq;
}

function saturation(project: Project, unit: AudioUnitBox, curve: "tanh" | "asymmetric" | "hardclip", inputDb: number, outputDb: number) {
  const effect = project.api.insertEffect(unit.audioEffects, fx.Waveshaper) as WaveshaperDeviceBox;
  effect.equation.setValue(curve);
  effect.inputGain.setValue(inputDb);
  effect.outputGain.setValue(outputDb);
  effect.mix.setValue(1);
  return effect;
}

function room(project: Project, unit: AudioUnitBox, decay: number, width: number, wetDb: number) {
  const effect = project.api.insertEffect(unit.audioEffects, fx.DattorroReverb) as DattorroReverbDeviceBox;
  effect.preDelay.setValue(6);
  effect.decay.setValue(decay);
  effect.bandwidth.setValue(width);
  effect.dry.setValue(0);
  effect.wet.setValue(wetDb);
}

const guitarBars = [
  [0, 3, 7, 10, 13], [0, 5, 8, 11, 14], [0, 3, 6, 10, 13],
  [0, 3, 7, 9, 12], [1, 4, 8, 11, 14], [0, 3, 6, 8, 13],
];

export function buildScore(project: Project, breakGrit = false) {
  const { api } = project;
  api.setBpm(bpm);
  project.timelineBox.loopArea.enabled.setValue(false);

  function cueRegion(track: Parameters<typeof api.createNoteRegion>[0]["trackBox"], name: string) {
    const owner = api.createNoteRegion({ trackBox: track, position: 0, duration, name });
    return (at: number, gate: number, pitch: number, velocity: number, cent = 0) => api.createNoteEvent({
      owner, position: ticks(at), duration: ticks(gate), pitch, velocity, cent,
    });
  }

  const pressure = api.createInstrument(InstrumentFactories.Vaporisateur, { name: "40 Hz pressure" });
  pressure.instrumentBox.attack.setValue(.019);
  pressure.instrumentBox.release.setValue(.068);
  pressure.instrumentBox.sustain.setValue(1);
  pressure.instrumentBox.cutoff.setValue(165);
  pressure.instrumentBox.resonance.setValue(.1);
  pressure.instrumentBox.unisonCount.setValue(1);
  const [sine, second] = pressure.instrumentBox.oscillators.fields();
  sine.waveform.setValue(0);
  sine.volume.setValue(-10);
  second.volume.setValue(-72);
  const sub = cueRegion(pressure.trackBox, "Continuous pressure and a half-second release");
  const subPitch = 69 + 12 * Math.log2(40 / 440);
  const key = Math.round(subPitch);
  sub(0, 14.34, key, .90, (subPitch - key) * 100);
  const pulse = Array.from({ length: 24 }, (_, beat) => [beat * .6 + .24, beat % 2 === 0 ? -8.2 : -10.4] as const);
  automate(project, pressure.audioUnitBox, "Slow pulse", [
    [0, -8], ...pulse.filter(([at]) => at < 8.98), [8.98, breakGrit ? -10 : -8],
    [9.08, breakGrit ? -25 : -33], [9.57, breakGrit ? -25 : -33], [9.65, -8],
    ...pulse.filter(([at]) => at > 9.65),
  ]);

  const impact = api.createInstrument(InstrumentFactories.OpenDrumKick, { name: "Short low impact" });
  impact.audioUnitBox.volume.setValue(-22);
  impact.instrumentBox.tune.setValue(51);
  impact.instrumentBox.pitch.setValue(19);
  impact.instrumentBox.sweep.setValue(.024);
  impact.instrumentBox.decay.setValue(.134);
  impact.instrumentBox.click.setValue(.15);
  impact.instrumentBox.tone.setValue(1700);
  impact.instrumentBox.rumble.setValue(0);
  const kick = cueRegion(impact.trackBox, "Under the starts and returns");
  for (const at of [0, .588, 1.2, 1.808, 2.4, 3.6, 4.792, 6, 6.613, 7.2, 8.394, 9.637, 10.8, 12, 12.609, 13.201]) {
    kick(at, .09, 36, at === 9.637 ? 1 : .75);
  }

  const guitar = api.createInstrument(InstrumentFactories.Guitar, { name: "Muted electric string" });
  guitar.audioUnitBox.volume.setValue(-16);
  const strings = guitar.instrumentBox;
  strings.mode.setValue(1); // Keys mode sends each MIDI note to the string model.
  strings.body.setValue(7); // Electric Bridge
  strings.pick.setValue(3); // Plectrum
  strings.spot.setValue(.17);
  strings.damping.setValue(.78);
  strings.pluck.setValue(.81);
  strings.pluckVariation.setValue(.07);
  strings.dampingVariation.setValue(.06);
  strings.spread.setValue(0);
  strings.volume.setValue(-3);
  const chug = cueRegion(guitar.trackBox, "One pitch played as percussion");
  guitarBars.forEach((steps, bar) => steps.forEach((step, index) => {
    const at = (bar * 16 + step) * .15 + [0, .008, -.008, .013, -.004][index];
    if (at >= 8.84 && at < 9.68) return;
    const accent = index === 0 || index === 3;
    chug(at, accent ? .153 : .078, 40, accent ? .94 : .63, index % 2 ? -3 : 2);
  }));
  // The broken attack is a held scrape on the same string, followed by a gap.
  chug(9.015, .39, 40, 1, -6);
  const tight = band(project, guitar.audioUnitBox, 210, 6100);
  tight.highShelf.enabled.setValue(true);
  tight.highShelf.frequency.setValue(1450);
  tight.highShelf.gain.setValue(9);
  const drive = saturation(project, guitar.audioUnitBox, "asymmetric", 25, -7);
  const amp = saturation(project, guitar.audioUnitBox, "hardclip", 18, -11);
  const scrape = api.insertEffect(guitar.audioUnitBox.audioEffects, fx.Corrode) as CorrodeDeviceBox;
  scrape.mode.setValue(0); // Centered, filtered delay modulation
  scrape.frequency.setValue(2100);
  scrape.width.setValue(2.1);
  scrape.amount.setValue(28);
  const cabinet = band(project, guitar.audioUnitBox, 170, 8100);
  cabinet.lowShelf.enabled.setValue(true);
  cabinet.lowShelf.frequency.setValue(850);
  cabinet.lowShelf.gain.setValue(-10);
  cabinet.midBell.enabled.setValue(true);
  cabinet.midBell.frequency.setValue(1410);
  cabinet.midBell.gain.setValue(-3);
  cabinet.highShelf.enabled.setValue(true);
  cabinet.highShelf.frequency.setValue(3100);
  cabinet.highShelf.gain.setValue(4);
  const focus = api.insertEffect(guitar.audioUnitBox.audioEffects, fx.StereoTool) as StereoToolDeviceBox;
  focus.stereo.setValue(0);
  room(project, guitar.audioUnitBox, .21, .40, -24);
  automate(project, guitar.audioUnitBox, "Pick attack opens into drive", [
    [0, 25], [2.4, 21], [4.8, 26], [7.2, 24], [8.67, 21], [8.92, 19],
    [9.025, 29], [9.23, 31], [9.54, 23], [9.72, 24], [12, 26], [14.39, 21],
  ], drive.inputGain, ValueMapping.linear(0, 40));
  automate(project, guitar.audioUnitBox, "Stop, draw, return", breakGrit ? [
    [0, -16], [8.70, -16], [8.88, -58], [8.996, -58], [9.027, -23],
    [9.06, -26], [9.17, -34], [9.42, -39], [9.63, -28], [9.76, -16], [14.39, -16],
  ] : [
    [0, -16], [8.70, -16], [8.88, -58], [8.996, -58], [9.027, -16],
    [9.18, -14], [9.49, -18], [9.63, -21], [9.76, -16], [14.39, -16],
  ]);

  const bed = api.createInstrument(InstrumentFactories.Korpus, { name: "Bowed wire into a plate" });
  const wire = bed.instrumentBox;
  wire.exciter.setValue(2); // Bow
  wire.objectA.setValue(5); // Piano Wire
  wire.objectB.setValue(4); // Plate
  wire.dampingA.setValue(.25);
  wire.dampingB.setValue(.39);
  wire.position.setValue(.31);
  wire.intensity.setValue(.73);
  wire.vibrato.setValue(.025);
  wire.air.setValue(.23);
  wire.widthA.setValue(.86);
  wire.widthB.setValue(.73);
  wire.levelA.setValue(.69);
  wire.levelB.setValue(.54);
  wire.routing.setValue(1);
  wire.couple.setValue(.54);
  wire.tuneB.setValue(-3.7);
  wire.volume.setValue(-5);
  const bow = cueRegion(bed.trackBox, "Texture that crosses the gap");
  bow(.042, 14.20, 43, .88, -24);
  band(project, bed.audioUnitBox, 240, 1540);
  saturation(project, bed.audioUnitBox, "tanh", 15, -9);
  const worn = api.insertEffect(bed.audioUnitBox.audioEffects, fx.Corrode) as CorrodeDeviceBox;
  worn.mode.setValue(1); // Wide Noise
  worn.frequency.setValue(670);
  worn.width.setValue(1.6);
  worn.amount.setValue(24);
  const echo = api.insertEffect(bed.audioUnitBox.audioEffects, fx.Delay) as DelayDeviceBox;
  echo.delayMusical.setValue(0);
  echo.delayMillis.setValue(44);
  echo.preSyncTimeLeft.setValue(0);
  echo.preSyncTimeRight.setValue(0);
  echo.preMillisTimeLeft.setValue(7);
  echo.preMillisTimeRight.setValue(24);
  echo.feedback.setValue(.26);
  echo.cross.setValue(.14);
  echo.dry.setValue(-5);
  echo.wet.setValue(-4);
  room(project, bed.audioUnitBox, .48, .44, -9);
  band(project, bed.audioUnitBox, 245, 1700);
  automate(project, bed.audioUnitBox, "The surface stays under the break", [
    [0, -30], [2.4, -27], [4.8, -27], [7.15, -24], [8.5, -17], [8.9, -18],
    [9.09, breakGrit ? -19 : -16], [9.53, breakGrit ? -20 : -17], [9.9, -23], [14.39, -30],
  ]);

  const drums = api.createInstrument(InstrumentFactories.OpenDrumHat, { name: "Metal teeth" });
  const metal = drums.instrumentBox;
  metal.color.setValue(.52);
  metal.hold.setValue(.008);
  metal.decay.setValue(.071);
  metal.spread.setValue(.16);
  metal.ring.setValue(.36);
  drums.audioUnitBox.volume.setValue(-12);
  const snap = cueRegion(drums.trackBox, "Sixteenths with missing teeth");
  for (let bar = 0; bar < 6; bar++) {
    for (const [step, velocity] of [[1, .36], [3, .75], [4, .91], [6, .51], [9, .62], [11, .87], [13, .5], [15, .73]]) {
      const at = (bar * 16 + step) * .15 + (step % 2 ? .016 : -.005);
      if (at >= 8.82 && at < 9.6) continue;
      snap(at, .046, 42, Math.min(1, velocity * (bar % 2 ? .94 : 1)));
    }
  }
  band(project, drums.audioUnitBox, 1650, 11700);
  room(project, drums.audioUnitBox, .14, .47, -17);

  if (!breakGrit) return { guitarStages: [drive, amp] };

  const grit = api.createInstrument(InstrumentFactories.Tape, { name: "Driven noise across the break" });
  const audioFileBox = AudioFileBox.create(project.boxGraph, gritSampleId, box => box.fileName.setValue(gritSample.name));
  api.createNotStretchedRegion({ boxGraph: project.boxGraph, targetTrack: grit.trackBox, audioFileBox,
    sample: gritSample, position: ticks(8.24), duration: gritSample.duration, name: "Filtered noise tail" });
  band(project, grit.audioUnitBox, 2800, 11000);
  saturation(project, grit.audioUnitBox, "asymmetric", 19, -8);
  band(project, grit.audioUnitBox, 3000, 10200);
  room(project, grit.audioUnitBox, .29, .53, -15);
  automate(project, grit.audioUnitBox, "Grit under the pause", [
    [0, -72], [8.29, -72], [8.52, -36], [8.90, -32], [9.025, -27], [9.25, -31],
    [9.52, -32], [9.63, -36], [9.82, -52], [10, -72], [14.39, -72],
  ]);

  return { guitarStages: [drive, amp], gritMute: grit.audioUnitBox.mute };
}
