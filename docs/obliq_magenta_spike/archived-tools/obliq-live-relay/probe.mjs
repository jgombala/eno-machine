import { readFile, writeFile } from "node:fs/promises";
import { createEngine } from "../../packages/oblique-web/src/room/engine-wasm.js";
import { CONTROL_IDS } from "../../packages/oblique-web/src/room/room-config.js";
const path = new URL("../../packages/oblique-web/src/room/generated/", import.meta.url);
const [core, synth] = await Promise.all(["oblique-engine.wasm","open303.wasm"].map(async (name) => WebAssembly.compile(await readFile(new URL(name,path)))));
const frames = 8 * 48000;
for (const [name, grit, motion] of [["base",.62,0],["no-grit",0,0],["moving",.62,.09],["grit-max",1,0]]) {
  const engine = createEngine(core,synth);
  engine.room_reset_relay(0x52445231,48000);
  engine.room_enable_open303();
  engine.room_set_parameter(CONTROL_IDS["voice.grit"], grit);
  engine.room_feedback(.5,.5,.5,motion);
  const raw = new Float32Array(frames*2);
  for (let frame = 0; frame < frames; frame+=128) {
    const cursor = engine.room_render(128);
    raw.set(new Float32Array(engine.memory.buffer,cursor,256),frame*2);
  }
  await writeFile(new URL(name+".f32", import.meta.url), new Uint8Array(raw.buffer));
}
