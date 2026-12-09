import { readFile, writeFile } from "node:fs/promises";
import { createEngine } from "../../packages/oblique-web/src/room/engine-wasm.js";
import { CONTROL_IDS, ROOM_CONFIGS } from "../../packages/oblique-web/src/room/room-config.js";
const root = new URL("../../packages/oblique-web/src/room/generated/", import.meta.url);
const [core, voice] = await Promise.all(["oblique-engine.wasm","open303.wasm"].map(async name => WebAssembly.compile(await readFile(new URL(name, root)))));
const room = ROOM_CONFIGS["/rooms/red-desert-relay"];
const presets = {
  baseline: {},
  reducedKick: {"voice.grit":.86,"voice.drive":.64,"voice.lowMids":.90,"drums.kick":.40,"voice.cutoff":.43},
  pushedHat: {"voice.grit":.86,"voice.drive":.64,"voice.lowMids":.90,"drums.kick":.36,"drums.hats":.83,"voice.cutoff":.43},
  firmAcid: {"voice.grit":.86,"voice.drive":.72,"voice.lowMids":.79,"drums.kick":.39,"drums.hats":.78,"voice.cutoff":.48,"voice.resonance":.60,"voice.echo":.61},
  longerMid: {"voice.grit":.81,"voice.drive":.65,"voice.lowMids":.93,"drums.kick":.36,"drums.hats":.85,"voice.cutoff":.42,"voice.decay":.50,"voice.echo":.72},
  deepAcid: {"voice.grit":.83,"voice.drive":.63,"voice.lowMids":.91,"drums.kick":.35,"drums.hats":.81,"voice.cutoff":.43,"voice.resonance":.65,"voice.echo":.75},
  grit: {"voice.grit":.83, "voice.drive":.70},
  balance: {"voice.grit":.83, "voice.drive":.70,"voice.lowMids":.88, "drums.kick":.51},
  opens: {"voice.grit":.77, "voice.drive":.64,"voice.lowMids":.81,"drums.kick":.55,"voice.cutoff":.45,"voice.resonance":.58,"voice.echo":.58},
};
for (const [name, settings] of Object.entries(presets)) {
  const engine = createEngine(core, voice);
  engine.room_reset_relay(room.seed,48000);
  engine.room_enable_open303();
  for (const {id, initial} of room.controls.flatMap(group => group.knobs)) {
    if (id in CONTROL_IDS && id !== "drums.kit") engine.room_set_parameter(CONTROL_IDS[id], settings[id] ?? initial / 100);
  }
  engine.room_feedback(.53,.41,.45,.025);
  const samples = new Float32Array(384000*2);
  for(let offset=0; offset<384000; offset+=128){
    const address=engine.room_render(128);
    samples.set(new Float32Array(engine.memory.buffer,address,256),offset*2);
  }
  await writeFile(new URL(name+".f32",import.meta.url), new Uint8Array(samples.buffer));
}
