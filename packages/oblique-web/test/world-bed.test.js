import assert from "node:assert/strict";
import test from "node:test";
import { WorldBed } from "../src/room/world-bed/world-bed.js";
import { RECIPES } from "../src/room/world-bed/recipes.js";

const RATE = 48000;
function render(recipe, signals, seconds = 6, seed = 7) {
  const bed = new WorldBed({ recipe, sampleRate: RATE, seed });
  bed.setSignals(signals);
  const left = new Float32Array(RATE * seconds), right = new Float32Array(left.length);
  bed.render(left, right);
  return { left, right };
}
const rms = (a, from = 0) => Math.sqrt(a.subarray(from).reduce((s, x) => s + x * x, 0) / (a.length - from));
const only = (recipe, name) => ({ ...recipe, noise: recipe.noise.filter((n) => n.name === name), drone: undefined, events: [] });

test("every recipe renders finite, bounded, non-silent audio", () => {
  for (const [id, recipe] of Object.entries(RECIPES)) {
    const { left, right } = render(recipe, { depth: 0.5, speed: 0.5, density: 0.5, light: 0.5 }, 20);
    for (const channel of [left, right]) {
      assert.ok(channel.every(Number.isFinite), `${id} has non-finite samples`);
      assert.ok(channel.every((x) => Math.abs(x) <= 1), `${id} clips`);
      assert.ok(rms(channel) > 0.01, `${id} is near silent`);
    }
  }
});

test("the same seed and signals give the same bed on every guest", () => {
  const a = render(RECIPES.abyss, { depth: 0.4, speed: 0.2 }, 3, 11);
  const b = render(RECIPES.abyss, { depth: 0.4, speed: 0.2 }, 3, 11);
  assert.deepEqual(a.left, b.left);
});

test("abyss follows the camera like Abyssal Garden: wash fades with depth, rush grows with speed", () => {
  const wash = (depth) => rms(render(only(RECIPES.abyss, "surface wash"), { depth }).left, RATE * 3);
  const rush = (speed) => rms(render(only(RECIPES.abyss, "water rush"), { speed }).left, RATE * 3);
  assert.ok(wash(0) > wash(1) * 2, "surface wash should be louder near the surface");
  assert.equal(rush(0), 0);
  assert.ok(rush(1) > 0.02);
});

test("quantized events land on Drift's 16th-note grid", () => {
  const bed = new WorldBed({ recipe: RECIPES.abyss, sampleRate: RATE, seed: 3, bpm: 96 });
  const chimes = bed.events.find((e) => e.spec.name === "chimes");
  const left = new Float32Array(128), right = new Float32Array(128);
  for (let f = 0; f < RATE * 30; f += 128) bed.render(left, right);
  assert.equal(chimes.next % bed.stepFrames < 1 || bed.stepFrames - (chimes.next % bed.stepFrames) < 1, true);
});
