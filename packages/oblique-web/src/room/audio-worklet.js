import { createEngine } from "./engine-wasm.js";
import { CONTROL_IDS } from "./room-config.js";

const BLOCK_FRAMES = 128;
const roomControls = new Set(Object.values(CONTROL_IDS));

function unit(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

class ObliqRoomProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions: { module, seed, profile, open303Module } }) {
    super();
    this.engine = createEngine(module, open303Module);
    if (profile === 1) this.engine.room_reset_relay(seed, sampleRate);
    else this.engine.room_reset(seed, sampleRate);
    if (open303Module) this.engine.room_enable_open303();
    this.nextTelemetryFrame = 0;
    this.telemetryInterval = Math.round(sampleRate / 60);
    this.cue = undefined;
    this.kit = undefined;
    this.output = undefined;
    this.reading = undefined;

    this.port.onmessage = ({ data }) => {
      if (data.type === "mood" && Number.isInteger(data.mood) && data.mood >= 0 && data.mood <= 2) {
        const frame = this.engine.room_set_mood(data.mood);
        this.cue = { mood: data.mood, frame };
        this.port.postMessage({ type: "cue", state: "scheduled", ...this.cue, sampleRate });
      } else if (data.type === "parameter" && roomControls.has(data.id)) {
        const frame = this.engine.room_set_parameter(data.id, data.value);
        if (data.id === CONTROL_IDS["drums.kit"] && frame > 0) {
          this.kit = { id: data.id, value: data.value, frame };
          this.port.postMessage({ type: "parameter", state: "scheduled", ...this.kit, sampleRate });
        }
      } else if (data.type === "feedback" && data.reading) {
        const { red, blue, luma, motion } = data.reading;
        this.engine.room_feedback(unit(red), unit(blue), unit(luma), unit(motion));
      }
    };
  }

  process(_inputs, outputs) {
    const [left, right] = outputs[0];
    if (!left || !right) return true;

    const startingFrame = this.engine.room_frame();
    for (let offset = 0; offset < left.length; offset += BLOCK_FRAMES) {
      const frames = Math.min(BLOCK_FRAMES, left.length - offset);
      const pointer = this.engine.room_render(frames);
      const memory = this.engine.memory.buffer;
      if (this.output?.buffer !== memory || this.output.byteOffset !== pointer) {
        this.output = new Float32Array(memory, pointer, BLOCK_FRAMES * 2);
      }
      for (let frame = 0; frame < frames; frame += 1) {
        left[offset + frame] = this.output[frame * 2];
        right[offset + frame] = this.output[frame * 2 + 1];
      }
    }

    const frame = this.engine.room_frame();
    if (this.cue && frame > this.cue.frame) {
      this.port.postMessage({
        type: "cue", state: "applied", ...this.cue, sampleRate,
        contextFrame: currentFrame + Math.max(0, this.cue.frame - startingFrame),
      });
      this.cue = undefined;
    }

    if (this.kit && frame > this.kit.frame) {
      this.port.postMessage({
        type: "parameter", state: "applied", ...this.kit, sampleRate,
        contextFrame: currentFrame + Math.max(0, this.kit.frame - startingFrame),
      });
      this.kit = undefined;
    }

    if (frame >= this.nextTelemetryFrame) {
      const pointer = this.engine.room_telemetry();
      const memory = this.engine.memory.buffer;
      if (this.reading?.buffer !== memory || this.reading.byteOffset !== pointer) {
        this.reading = new Float32Array(memory, pointer, 10);
      }
      const [lfo, envelope, warmth, fog, phase, mood, section, resonance, space, wavetableScan] = this.reading;
      this.port.postMessage({
        type: "telemetry", frame, contextFrame: currentFrame + left.length, sampleRate,
        lfo, envelope, warmth, fog, phase, mood, section, resonance, space, wavetableScan,
      });
      this.nextTelemetryFrame += this.telemetryInterval *
        (Math.floor((frame - this.nextTelemetryFrame) / this.telemetryInterval) + 1);
    }
    return true;
  }
}

registerProcessor("obliq-room", ObliqRoomProcessor);
