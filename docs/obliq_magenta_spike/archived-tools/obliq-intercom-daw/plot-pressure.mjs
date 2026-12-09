import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const src = pathToFileURL(resolve("packages/oblique-web/src/listening-lab") + "/");
const rate = 48000;
const length = 14.4;
let grid;
globalThis.self = { postMessage(result) { grid = result; } };
const inline = code => "data:text/javascript," + encodeURIComponent(code);
await import(inline(readFileSync(new URL("spectrum-worker.js", src), "utf8").replace(
  "./frequency-scale.js", inline(readFileSync(new URL("frequency-scale.js", src), "utf8"))
)));
for (const filename of process.argv.slice(2)) {
  const stereo = execFileSync("ffmpeg", [
    "-nostdin", "-v", "error", "-i", filename, "-t", String(length), "-ac", "2", "-ar", String(rate), "-f", "f32le", "pipe:1",
  ], { maxBuffer: 10e6 });
  const samples = new Float32Array(stereo.buffer, stereo.byteOffset, stereo.byteLength / Float32Array.BYTES_PER_ELEMENT);
  const channels = [new Float32Array(samples.length / 2), new Float32Array(samples.length / 2)];
  for (let i = 0; i < channels[0].length; i++) {
    channels[0][i] = samples[2 * i];
    channels[1][i] = samples[2 * i + 1];
  }
  self.onmessage({data: {token:0,channels,rate,length,maxFrequency:16000,mode:"mel"}});
  console.log(JSON.stringify({width:grid.width,height:grid.height,pixels:Buffer.from(grid.pixels).toString("base64")}));
}
