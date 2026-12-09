import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createEngine } from "../src/room/engine-wasm.js";

const generated = new URL("../src/room/generated/", import.meta.url);
const output = new URL("../../../.cache/relay-listening/", import.meta.url);
const compile = async (file) => WebAssembly.compile(await readFile(new URL(file, generated)));
const [core, synth] = await Promise.all([compile("oblique-engine.wasm"), compile("open303.wasm")]);
const rate = 48000;
const preRoll = 2 * rate;
const frames = 8 * rate;
const block = 128;

function render(kit) {
  const engine = createEngine(core, synth);
  engine.room_reset_relay(0x52445231, rate);
  engine.room_enable_open303();
  engine.room_set_parameter(11, 0);
  engine.room_set_parameter(8, kit);
  const bytes = Buffer.alloc(44 + frames * 4);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 4, 28);
  bytes.writeUInt16LE(4, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(frames * 4, 40);

  for (let frame = 0; frame < preRoll + frames; frame += block) {
    const pointer = engine.room_render(block);
    if (frame < preRoll) continue;
    const samples = new Float32Array(engine.memory.buffer, pointer, block * 2);
    const offset = 44 + (frame - preRoll) * 4;
    for (let index = 0; index < samples.length; index += 1) {
      const sample = Math.max(-1, Math.min(1, samples[index]));
      bytes.writeInt16LE(Math.round(sample * 32767), offset + index * 2);
    }
  }
  return bytes;
}

await mkdir(output, { recursive: true });
await writeFile(new URL("kick-a.wav", output), render(0));
await writeFile(new URL("kick-b.wav", output), render(0.5));
