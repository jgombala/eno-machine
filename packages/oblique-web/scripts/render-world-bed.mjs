// Renders world bed recipes offline to WAV with a scripted camera, and prints how each layer follows the signals.
//   node scripts/render-world-bed.mjs [outDir] [seconds]
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { WorldBed } from "../src/room/world-bed/world-bed.js";
import { RECIPES } from "../src/room/world-bed/recipes.js";

const outDir = process.argv[2] ?? "world-bed-renders";
const seconds = Number(process.argv[3] ?? 60);
const RATE = 48000, BLOCK = 128;
mkdirSync(outDir, { recursive: true });

// camera script: 0-20 s slow at shallow depth, 20-40 s dive to the bottom, 40-50 s fast swim, 50-60 s stop deep
function camera(t, T) {
  const u = t / T;
  const depth = u < 1 / 3 ? 0.05 : u < 2 / 3 ? 0.05 + 0.95 * (u - 1 / 3) * 3 : 1;
  const speed = u < 1 / 3 ? 0.15 : u < 2 / 3 ? 0.35 : u < 5 / 6 ? 1 : 0;
  return { depth, speed, density: 0.2 + 0.6 * u, light: 1 - 0.7 * u };
}

function wav(left, right) {
  const n = left.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  return buf;
}

const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity).toFixed(1);
const report = {};
for (const [id, recipe] of Object.entries(RECIPES)) {
  const bed = new WorldBed({ recipe, sampleRate: RATE, seed: 0x4142, bpm: 96 });
  const frames = seconds * RATE, L = new Float32Array(frames), R = new Float32Array(frames);
  const t0 = performance.now();
  for (let f = 0; f < frames; f += BLOCK) {
    if (f % (RATE / 10) < BLOCK) bed.setSignals(camera(f / RATE, seconds)); // 10 Hz, like the original's timer
    bed.render(L.subarray(f, f + BLOCK), R.subarray(f, f + BLOCK), Math.min(BLOCK, frames - f));
  }
  const cpu = (performance.now() - t0) / 1000;
  // loudness per 10 s window, and peak
  const windows = [];
  let peak = 0;
  for (let w = 0; w < frames; w += 10 * RATE) {
    let sum = 0; const end = Math.min(frames, w + 10 * RATE);
    for (let i = w; i < end; i++) { sum += L[i] * L[i] + R[i] * R[i]; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
    windows.push(db(Math.sqrt(sum / (2 * (end - w)))));
  }
  writeFileSync(path.join(outDir, `${id}.wav`), wav(L, R));
  report[id] = { rmsPer10sDb: windows.join(" "), peakDb: db(peak), realtimeX: (seconds / cpu).toFixed(0) };
}
console.table(report);
