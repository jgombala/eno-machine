import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";


globalThis.self = {
  postMessage({ token, pixels }) {
    writeFileSync(new URL(`${token}.raw`, import.meta.url), pixels);
  }
};

const dataUrl = (code) => "data:text/javascript;base64," + Buffer.from(code).toString("base64");
const directory = "packages/oblique-web/src/listening-lab";
const scaleUrl = dataUrl(readFileSync(resolve(directory, "frequency-scale.js")));
const worker = readFileSync(resolve(directory, "spectrum-worker.js"), "utf8");
await import(dataUrl(worker.replace("./frequency-scale.js", scaleUrl)));

const sources = ["reset-reference", "reset-industrial"];
const rate = 48_000;
for (const file of sources) {
  const input = resolve("_docs/obliq_magenta_spike/telemetry-reset", `${file}.wav`);
  for (const [suffix, start, length] of [["full", 0, 14.4], ["break", 7.8, 2.8]]) {
    const pcm = execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-ss", String(start),
      "-i", input, "-t", String(length), "-ac", "2", "-ar", String(rate), "-f", "f32le", "pipe:1"],
    { maxBuffer: 10e6 });
    const data = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
    const channels = [new Float32Array(data.length / 2), new Float32Array(data.length / 2)];
    for (let frame = 0; frame < channels[0].length; frame++) {
      channels[0][frame] = data[2 * frame];
      channels[1][frame] = data[2 * frame + 1];
    }
    for (const mode of ["mel", "log"]) {
      self.onmessage({ data: { token: `${file}-${suffix}-${mode}`, channels, rate,
        length, maxFrequency: 16_000, mode } });
    }
  }
}
