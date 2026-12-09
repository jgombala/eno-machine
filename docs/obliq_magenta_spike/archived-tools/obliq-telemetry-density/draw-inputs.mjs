import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve("packages/oblique-web/src/listening-lab");
const sources = process.argv.slice(2);
const reference = resolve("_docs/obliq_magenta_spike/telemetry-reset/reset-reference.wav");
const vol = { value: undefined };
globalThis.self = { postMessage({ pixels }) { vol.value = pixels; } };
const url = (code) => "data:text/javascript;base64," + Buffer.from(code).toString("base64");
const scale = url(readFileSync(resolve(root, "frequency-scale.js")));
await import(url(readFileSync(resolve(root, "spectrum-worker.js"), "utf8").replace("./frequency-scale.js", scale)));

function render(file, start, length, mode = "mel") {
  const rate = 48000;
  const wave = execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-ss", String(start), "-i", file,
    "-t", String(length), "-ac", "2", "-ar", String(rate), "-f", "f32le", "pipe:1"], { maxBuffer: 10e6 });
  const samples = new Float32Array(wave.buffer, wave.byteOffset, wave.length / 4);
  const channels = [new Float32Array(samples.length / 2), new Float32Array(samples.length / 2)];
  for (let frame = 0; frame < channels[0].length; frame++) {
    channels[0][frame] = samples[2 * frame];
    channels[1][frame] = samples[2 * frame + 1];
  }
  self.onmessage({ data: { token: 0, channels, rate, length, maxFrequency: 16000, mode } });
  return vol.value;
}

function compare(referencePixels, candidatePixels) {
  let identical = 0;
  let exactAboveFloor = 0;
  let withinOneDb = 0;
  let withinThreeDb = 0;
  let active = 0;
  let absDbTotal = 0;
  let intersection = 0;
  let union = 0;
  const bins = Array.from({ length: 4 }, () => ({ count: 0, target: 0, actual: 0 }));
  for (let i = 0; i < referencePixels.length; i++) {
    const a = referencePixels[i], b = candidatePixels[i];
    if (a === b) identical++;
    if (a || b) {
      active++;
      const db = Math.abs(a - b) * 66 / 255;
      if (a === b) exactAboveFloor++;
      if (db <= 1) withinOneDb++;
      if (db <= 3) withinThreeDb++;
      absDbTotal += db;
    }
    const band = bins[Math.min(3, Math.floor(i / (320 * 45)))];
    band.count++;
    band.target += Number(a >= 62);
    band.actual += Number(b >= 62);
    if (a >= 62 || b >= 62) union++;
    if (a >= 62 && b >= 62) intersection++;
  }
  const pct = (a,b) => +(100*a/b).toFixed(3);
  return { exact: pct(identical, referencePixels.length), exactAboveFloor: pct(exactAboveFloor, active),
    withinOneDb: pct(withinOneDb, active), withinThreeDb: pct(withinThreeDb, active),
    meanAbsoluteErrorDb: +(absDbTotal / active).toFixed(3), activeIntersectionOverUnion: pct(intersection, union),
    density: bins.map(band => [pct(band.target, band.count), pct(band.actual, band.count)]) };
}

const grids = [["full", 0, 14.4, "mel"], ["break", 7.8, 2.8, "mel"], ["lead", 1.71, 4.93, "mel"], ["log", 0, 14.4, "full"]];

const targets = grids.map(([name, start, length, mode]) => {
  const pixels = render(reference, start, length, mode);
  writeFileSync(new URL(`reset-reference-${name}-${mode}.raw`, import.meta.url), pixels);
  return pixels;
});

for (const file of sources) {
  const scores = Object.fromEntries(grids.map(([name, start, length, mode], index) =>
    (() => {
      const pixels = render(file, start, length, mode);
      writeFileSync(new URL(`reset-industrial-${name}-${mode}.raw`, import.meta.url), pixels);
      return [name, compare(targets[index], pixels)];
    })()));
  console.log(JSON.stringify({ file, ...scores }));
}
