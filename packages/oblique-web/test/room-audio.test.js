import assert from "node:assert/strict";
import test from "node:test";
import { createRoomAudio } from "../src/room/audio.js";

test("the player preserves one engine and context across pause, resume and morph", async (t) => {
  const instances = [];
  const messages = [];
  let worklet;
  let texture;
  let animation;

  class FakeContext {
    constructor({ sampleRate }) {
      this.sampleRate = sampleRate;
      this.state = "suspended";
      this.destination = {};
      this.currentTime = 1;
      this.audioWorklet = { addModule: async () => {} };
      instances.push(this);
    }
    async resume() { this.state = "running"; }
    async suspend() { this.state = "suspended"; }
    async close() { this.state = "closed"; }
  }

  class FakeWorklet {
    constructor(context, name, { processorOptions }) {
      assert.equal(context, instances[0]);
      this.name = name;
      if (name === "obliq-room") {
        assert.equal(processorOptions.seed, 8);
        worklet = this;
      } else {
        assert.equal(name, "obliq-texture");
        assert.equal(processorOptions.bpm, 96);
        texture = this;
      }
      this.port = {
        postMessage: (message) => messages.push([name, message]),
        close: () => { this.port.closed = true; },
      };
    }
    connect(destination) {
      assert.equal(destination, this.name === "obliq-room" ? texture : instances[0].destination);
    }
    disconnect() { this.disconnected = true; }
  }

  const globals = {
    AudioContext: FakeContext, AudioWorkletNode: FakeWorklet,
    requestAnimationFrame: (callback) => { animation = callback; return 1; },
    cancelAnimationFrame: () => { animation = undefined; },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    arrayBuffer: async () => Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0).buffer,
  }));

  const reading = [];
  const player = createRoomAudio({ seed: 8, onTelemetry: (message) => reading.push(message) });
  player.setParameter("voice.cutoff", 0.72);
  player.setParameter("bad", 0.25);
  await Promise.all([player.start(), player.start()]);
  assert.equal(instances.length, 1);
  assert.equal(instances[0].sampleRate, 48000);
  await player.pause();
  assert.equal(instances[0].state, "suspended");

  player.setMood(2);
  await player.start();
  player.setParameter("texture.motion", 0.82);
  player.setFeedback({ motion: 0.15 });
  assert.equal(instances.length, 1);
  assert.equal(instances[0].state, "running");
  assert.deepEqual(messages, [
    ["obliq-room", { type: "parameter", id: 0, value: 0.72 }],
    ["obliq-texture", { type: "start", contextFrame: 48000 }],
    ["obliq-room", { type: "mood", mood: 2 }],
    ["obliq-texture", { type: "parameter", parameter: "texture.motion", value: 0.82 }],
    ["obliq-texture", { type: "feedback", motion: 0.15 }],
    ["obliq-room", { type: "feedback", reading: { motion: 0.15 } }],
  ]);

  worklet.port.onmessage({ data: { type: "telemetry", contextFrame: 48001 } });
  animation(0);
  assert.equal(reading.length, 0);
  instances[0].currentTime = 1.01;
  animation(0);
  assert.equal(reading.length, 1);

  player.dispose();
  assert.equal(worklet.disconnected, true);
  assert.equal(worklet.port.closed, true);
  assert.equal(texture.port.closed, true);
  assert.equal(instances[0].state, "closed");
});
