import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createEngine } from "../src/room/engine-wasm.js";
import { CONTROL_IDS } from "../src/room/room-config.js";

const generated = new URL("../src/room/generated/", import.meta.url);
const compile = async (file) => WebAssembly.compile(await readFile(new URL(file, generated)));
const [core, synth] = await Promise.all([compile("oblique-engine.wasm"), compile("open303.wasm")]);
const rate = 48000;
const seed = 0x52445231;
const fourBars = rate * 8;

const changeFrame = rate * 4 + 128;

function render({ motion = 0, chop = 0.75, echo = 0.7, cutoff, kick, lowMids, effect } = {}) {
  const engine = createEngine(core, synth);
  engine.room_reset_relay(seed, rate);
  engine.room_enable_open303();
  engine.room_set_parameter(9, chop);
  engine.room_set_parameter(10, echo);
  if (cutoff !== undefined) engine.room_set_parameter(0, cutoff);
  if (lowMids !== undefined) engine.room_set_parameter(11, lowMids);
  engine.room_feedback(0.5, 0.5, 0.5, motion);
  const output = new Float32Array(fourBars * 2);
  for (let frame = 0; frame < fourBars; frame += 128) {
    if (kick !== undefined && frame === rate * 4 + 128) {
      assert.equal(engine.room_set_parameter(8, kick), 6 * rate);
    }
    if (effect && frame === changeFrame) engine.room_set_parameter(CONTROL_IDS[effect], 0);
    const pointer = engine.room_render(128);
    output.set(new Float32Array(engine.memory.buffer, pointer, 256), frame * 2);
  }
  return output;
}

function difference(left, right) {
  return Math.sqrt(left.reduce((energy, sample, index) => energy + (sample - right[index]) ** 2, 0) / left.length);
}

const baseline = render();
const steady = render({ motion: 0.05, chop: 0 });
const motion = render({ motion: 0.05, chop: 1 });
const dry = render({ echo: 0 });
const cutoff = render({ cutoff: 0.86 });
const longKick = render({ kick: 0.5 });
const withoutLowMids = render({ lowMids: 0 });
const withoutDrive = render({ effect: "voice.drive" });
const withoutGrit = render({ effect: "voice.grit" });
const peak = baseline.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
const chopDifference = difference(steady, motion);
const echoDifference = difference(baseline, dry);
const cutoffDifference = difference(baseline, cutoff);
const lowMidDifference = difference(baseline, withoutLowMids);
assert.ok(peak > 0.05 && peak < 0.98, `Unexpected mix peak ${peak}`);
assert.ok(chopDifference > 0.005, "Motion depth should audibly change the same phrase");
assert.ok(echoDifference > 0.005, "Echo send should change the same phrase");
assert.ok(cutoffDifference > 0.005, "Cutoff should change the same phrase");
assert.ok(lowMidDifference > 0.005, "The low-mid layer should make an audible change on the same score");
const effectSample = 2 * changeFrame;
const afterChange = (output) => {
  assert.equal(difference(baseline.subarray(0, effectSample), output.subarray(0, effectSample)), 0);
  return difference(baseline.subarray(effectSample), output.subarray(effectSample));
};
const driveDifference = afterChange(withoutDrive);
const gritDifference = afterChange(withoutGrit);
assert.ok(driveDifference > 0.005, "Drive should change the rendered acid voice during playback");
assert.ok(gritDifference > 0.005, "Grit should change the rendered parallel return during playback");
const switchSample = 6 * rate * 2;
assert.equal(difference(baseline.subarray(0, switchSample), longKick.subarray(0, switchSample)), 0);
assert.ok(difference(baseline.subarray(switchSample), longKick.subarray(switchSample)) > 0.005,
  "Long-drop kick should change the mix after the scheduled downbeat");

const score = createEngine(core);
for (let bar = 0; bar < 4; bar += 1) {
  const pointer = score.room_score(1, seed, bar, bar % 3);
  const count = new Uint32Array(score.memory.buffer, pointer, 1)[0];
  const notes = new Uint32Array(score.memory.buffer, pointer + 4, count * 5);
  const kicks = [];
  for (let offset = 0; offset < notes.length; offset += 5) {
    if ((notes[offset + 4] & 255) === 3) kicks.push(notes[offset]);
  }
  assert.deepEqual(kicks, [0, 24000, 48000, 72000]);
}

console.log(JSON.stringify({ peak, chopDifference, echoDifference, cutoffDifference, lowMidDifference, driveDifference, gritDifference }));
