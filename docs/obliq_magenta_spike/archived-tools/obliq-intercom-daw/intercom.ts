import { DefaultObservableValue, Option, UUID } from "@opendaw/lib-std";
import { Interpolation, WavFile } from "@opendaw/lib-dsp";
import { InstrumentFactories, InterpolationFieldAdapter } from "@opendaw/studio-adapters";
import { AudioFileBox, AudioRegionBox, ValueEventBox, ValueEventCollectionBox, ValueRegionBox } from "@opendaw/studio-boxes";
import type { DelayDeviceBox, DattorroReverbDeviceBox, RevampDeviceBox, WaveshaperDeviceBox, WclapInstrumentBox, WclapParameterBox } from "@opendaw/studio-boxes";
import { EffectFactories, GlobalSampleLoaderManager, OfflineEngineRenderer, ProjectBundle, ProjectMeta, ProjectProfile, SampleStorage, WclapStates } from "@opendaw/studio-core";
import type { Project } from "@opendaw/studio-core";
import { appendScore, createRackEnvironment, createStockRack } from "./rack";
import type { Note } from "./rack";

const rate = 48000;
const bars = 4;
const duration = 3840 * bars;
const bpm = 120;
const base = import.meta.env.BASE_URL;
const fx = EffectFactories.AudioNamed;
type Rack = ReturnType<typeof createStockRack>;
type Trial = { webclap?: boolean; shift?: number; cutoff?: number; resonance?: number; square?: boolean; drive?: number;
  bass?: number; hats?: number; echo?: number; bed?: number; tight?: boolean; groove?: boolean; kit?: number };
const recipes: Trial[] = [
  {},
  { shift:2, cutoff:.36, resonance:.67, drive:14, bass:-4, hats:4, echo:14, bed:-22, tight:true },
  { shift:2, cutoff:.47, resonance:.70, drive:20, bass:-5, hats:3, echo:17, bed:-20, tight:true },
  { shift:2, cutoff:.55, resonance:.66, drive:24, bass:-7, hats:1, echo:20, bed:-18, tight:true },
  { shift:2, cutoff:.42, resonance:.74, square:true, drive:17, bass:-5, hats:4, echo:15, bed:-20, tight:true },
  { shift:0, cutoff:.40, resonance:.63, drive:14, bass:-7, hats:2, echo:20, bed:-18, groove:true },
  { shift:2, cutoff:.49, resonance:.74, drive:19, bass:-5, hats:4, echo:17, bed:-19, tight:true, groove:true },
  { shift:2, cutoff:.59, resonance:.81, square:true, drive:20, bass:-6, hats:2, echo:18, bed:-20, groove:true, kit:1 },
  { webclap:true, shift:0, cutoff:.38, resonance:.62, drive:13, bass:-5, hats:2, echo:15, bed:-20, tight:true },
  { webclap:true, shift:2, cutoff:.46, resonance:.73, drive:19, bass:-6, hats:4, echo:16, bed:-18, groove:true },
  { webclap:true, shift:2, cutoff:.50, resonance:.83, square:true, drive:22, bass:-6, hats:2, echo:20, bed:-19, groove:true, kit:1 },
  { webclap:true, shift:2, cutoff:.60, resonance:.74, square:true, drive:18, bass:-5, hats:4, echo:18, bed:-17, tight:true, groove:true },
];

async function capture(name: string, body: ArrayBuffer) {
  const response = await fetch("/capture/" + name, { method: "POST", body });
  if (!response.ok) throw new Error(`Capture failed for ${name}`);
}

async function readScore() {
  const response = await fetch(base + "score.wasm");
  if (!response.ok) throw new Error("Missing Obliq note generator");
  const module = await WebAssembly.compile(await response.arrayBuffer());
  const empty = Object.fromEntries(WebAssembly.Module.imports(module).map(({ name }) => [name, () => 0]));
  const engine = new WebAssembly.Instance(module, { open303: empty }).exports as unknown as {
    memory: WebAssembly.Memory; room_score(profile: number, seed: number, bar: number, mood: number): number
  };
  return Array.from({ length: bars }, (_, bar) => {
    const pointer = engine.room_score(1, 0x52445231, bar, 0);
    const count = new Uint32Array(engine.memory.buffer, pointer, 1)[0];
    const notes = new Uint32Array(engine.memory.buffer, pointer + 4, count * 5);
    return Array.from({ length: count }, (_, index): Note => {
      const [frame, gate, note, velocity, tag] = notes.subarray(index * 5, index * 5 + 5);
      return { frame, gate, note, velocity, role: tag & 255, slide: !!(tag & 256) };
    });
  });
}

function automate(rack: Rack, field: Parameters<Project["api"]["createAutomationTrack"]>[1], points: number[]) {
  const { project, acid } = rack;
  const { api, boxGraph } = project;
  const track = api.createAutomationTrack(acid.audioUnitBox, field);
  const sequence = ValueEventCollectionBox.create(boxGraph, UUID.generate());
  ValueRegionBox.create(boxGraph, UUID.generate(), region => {
    region.position.setValue(0);
    region.duration.setValue(duration);
    region.loopDuration.setValue(duration);
    region.label.setValue("Acid filter phrase");
    region.events.refer(sequence.owners);
    region.regions.refer(track.regions);
  });
  points.forEach((value, index) => ValueEventBox.create(boxGraph, UUID.generate(), event => {
    event.position.setValue(Math.round((duration - 1) * index / (points.length - 1)));
    event.index.setValue(index);
    event.value.setValue(Math.max(0, Math.min(1, value)));
    InterpolationFieldAdapter.write(event.interpolation, Interpolation.Linear);
    event.events.refer(sequence.events);
  }));
}

function configure(rack: Rack, recipe: Trial, score: Note[][], plugin?: WclapInstrumentBox) {
  const { project, acid, pads } = rack;
  const { api } = project;
  for (let bar = 0; bar < bars; bar++) {
    const notes = score[bar].map((event) => {
      if (event.role === 2) {
        return { ...event, note: event.note + (recipe.shift ?? 0) };
      }
      if (event.role === 6 && recipe.groove) return { ...event, frame: event.frame + 240, velocity: 82 };
      if (event.role === 4 && recipe.groove) return { ...event, velocity: 58 };
      return event;
    });
    appendScore(rack, bpm, bar, notes, recipe.kit ?? 0);
  }
  if (recipe.cutoff === undefined) return;

  if (!plugin) {
    const voice = acid.instrumentBox;
    voice.resonance.setValue(recipe.resonance ?? .65);
    voice.envMod.setValue(.61);
    voice.decay.setValue(.43);
    voice.accent.setValue(.79);
    voice.waveform.setValue(recipe.square ? 1 : 0);
    automate(rack, voice.cutoff, [-.05,-.015,.13,.04,-.01,.09,.17,-.06].map(value => recipe.cutoff! + value));
  }
  acid.audioUnitBox.volume.setValue(-5);
  for (const { sample, cellBox } of pads) {
    const adjustment = sample.control === 5 ? recipe.bass ?? 0 : sample.control === 7 ? recipe.hats ?? 0 : -1;
    cellBox.gain.setValue(sample.gainDb + adjustment);
  }

  const drive = api.insertEffect(acid.audioUnitBox.audioEffects, fx.Waveshaper) as WaveshaperDeviceBox;
  drive.equation.setValue("asymmetric");
  drive.inputGain.setValue(recipe.drive!);
  drive.outputGain.setValue(-recipe.drive! * .51);
  drive.mix.setValue(.78);
  const body = api.insertEffect(acid.audioUnitBox.audioEffects, fx.Revamp) as RevampDeviceBox;
  body.highPass.enabled.setValue(true);
  body.highPass.frequency.setValue(87);
  body.midBell.enabled.setValue(true);
  body.midBell.frequency.setValue(760);
  body.midBell.gain.setValue(4.7);
  body.lowPass.enabled.setValue(true);
  body.lowPass.frequency.setValue(8_300);
  const echo = api.insertEffect(acid.audioUnitBox.audioEffects, fx.Delay) as DelayDeviceBox;
  echo.delayMusical.setValue(0);
  echo.delayMillis.setValue(187.5);
  echo.preSyncTimeLeft.setValue(0);
  echo.preSyncTimeRight.setValue(0);
  echo.preMillisTimeLeft.setValue(4);
  echo.preMillisTimeRight.setValue(124);
  echo.feedback.setValue(recipe.tight ? .19 : .32);
  echo.cross.setValue(.21);
  echo.dry.setValue(0);
  echo.wet.setValue(-recipe.echo!);

  const bed = api.createInstrument(InstrumentFactories.Vaporisateur, { name: "Low-mid drive" });
  bed.audioUnitBox.volume.setValue(recipe.bed!);
  const instrument = bed.instrumentBox;
  instrument.attack.setValue(.013);
  instrument.release.setValue(.106);
  instrument.sustain.setValue(.70);
  instrument.cutoff.setValue(1450);
  instrument.resonance.setValue(.27);
  instrument.unisonCount.setValue(1);
  const [one,two] = instrument.oscillators.fields();
  one.waveform.setValue(1);
  two.waveform.setValue(2);
  one.volume.setValue(-10);
  two.volume.setValue(-18);
  two.octave.setValue(1);
  const region = api.createNoteRegion({ trackBox: bed.trackBox, position: 0, duration, name: "Held answer" });
  const ticks = (frames: number) => Math.round(frames / 25);
  for (let bar = 0; bar < bars; bar++) {
    for (const note of score[bar].filter(event => event.role === 1)) {
      api.createNoteEvent({ owner: region, position: bar*3840+ticks(note.frame), duration: ticks(note.gate),
        pitch: Math.min(61,note.note), velocity: note.velocity/127 });
    }
    for (let beat = 0; beat < 4; beat++) {
      api.createNoteEvent({ owner: region, position: bar*3840+beat*960+227,
        duration: 542, pitch: 53 + ((bar + beat) % 3 === 0 ? 7 : 0), velocity: .64 });
    }
  }
  const tone = api.insertEffect(bed.audioUnitBox.audioEffects, fx.Revamp) as RevampDeviceBox;
  tone.highPass.enabled.setValue(true);
  tone.highPass.frequency.setValue(200);
  tone.lowPass.enabled.setValue(true);
  tone.lowPass.frequency.setValue(3500);
  const room = api.insertEffect(bed.audioUnitBox.audioEffects, fx.DattorroReverb) as DattorroReverbDeviceBox;
  room.preDelay.setValue(13);
  room.bandwidth.setValue(.53);
  room.decay.setValue(.32);
  room.dry.setValue(0);
  room.wet.setValue(-14);
}

async function armPlugin(rack: Rack, plugin: WclapInstrumentBox, recipe: Trial) {
  const { project } = rack;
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
    console.warn("openDAW loaded Open303 controls: " + [...fields.keys()].join(","));
    project.editing.modify(() => {
      fields.get("Resonance")!.setValue(recipe.resonance!);
      fields.get("Waveform")!.setValue(recipe.square ? .74 : .12);
      fields.get("Envelope")!.setValue(.54);
      fields.get("Decay")!.setValue(.21);
      fields.get("Accent")!.setValue(.78);
      automate(rack, fields.get("Cutoff")!, [-.09,-.04,.15,.07,-.03,.10,.17,-.06].map(value => recipe.cutoff! + value));
    });
  } finally {
    clearTimeout(timer);
    subscription?.terminate();
  }
}

async function run() {
  const context = new AudioContext({ sampleRate: rate });
  try {
    await context.resume();
    const { env, manifest } = await createRackEnvironment(context);
    const score = await readScore();
    const recorded = new GlobalSampleLoaderManager({ fetch: async uuid => {
      const [audio, , meta] = await SampleStorage.get().load(uuid);
      return [audio, meta];
    }});
    for (const [index, recipe] of recipes.entries()) {
      if (!recipe.webclap) continue;
      const stock = createStockRack(env, manifest, bpm);
      const instrument = stock.project.editing.modify(() => {
        const instrument = stock.project.api.createInstrument(InstrumentFactories.Wclap, { name: "Open303 WebCLAP" });
        WclapStates.select(instrument.instrumentBox, new URL(base + "webclap/open303.wclap.tar.gz", location.origin).href, "so.obliq.open303");
        return instrument;
      }).unwrap();
      const rack = { ...stock, acid: instrument } as unknown as Rack;
      let reopened: Project | undefined;
      try {
        rack.project.editing.modify(() => configure(rack, recipe, score, instrument.instrumentBox));
        await armPlugin(rack, instrument.instrumentBox, recipe);
        const profile = new ProjectProfile(UUID.generate(), rack.project, {
          ...ProjectMeta.init(`Obliq Intercom study ${index}`), description: "Cubed and Fischer 808 with generated uses of Obliq score and native effects.",
          tags: ["Obliq", "intercom", "instrument-rack"],
        }, Option.None);
        await Promise.all(manifest.samples.map(sample => env.sampleManager.getAudioData(UUID.parse(sample.uuid))));
        const bundle = await ProjectBundle.encode(profile, () => {});
        reopened = (await ProjectBundle.decode({ ...env, sampleManager: recorded }, bundle)).project;
        const boxes = reopened.boxGraph.boxes();
        if (boxes.some(box => box instanceof AudioRegionBox)) throw new Error("The study must not contain audio regions");
        if (boxes.filter(box => box instanceof AudioFileBox).length !== manifest.samples.length) throw new Error("Unverified sample present");
        const mix = await OfflineEngineRenderer.renderSection(reopened, Option.None,
          { type: "song", label: "Obliq instrument comparison", key: `study-${index}`, start: 0, end: duration,
            tail: false, passes: 1 }, new DefaultObservableValue(0), AbortSignal.timeout(22000), rate);
        if (mix.numberOfFrames !== 384000 || mix.frames.length !== 2) throw new Error("Unexpected openDAW bounce shape");
        await capture(`take-${index}.wav`, WavFile.encodeFloats(mix));
        await capture(`take-${index}.odb`, bundle);
        console.log(`Rendered actual openDAW instrumentation ${index}`);
      } finally {
        reopened?.terminate();
        rack.project.terminate();
      }
    }
    return { takes: recipes, sampleRate: rate, bpm, embeddedFischerOnly: true, bouncedInOpenDAW: true };
  } finally {
    await context.close();
  }
}
run().then(result => Object.assign(window, { result }), error => {
  Object.assign(window, { failure: error.stack ?? String(error) });
  console.error(error);
});
