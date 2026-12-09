import { CONTROL_IDS } from "./room-config.js";
import { createEngine } from "./engine-wasm.js";

const engineURL = new URL("./generated/oblique-engine.wasm", import.meta.url);
const openDawURL = new URL("./generated/opendaw/rack.js", import.meta.url);
const glassChamberURL = new URL("./generated/glass-chamber/rack.js", import.meta.url);
const open303URL = new URL("./generated/open303.wasm", import.meta.url);
const workletURL = new URL("./audio-worklet.js", import.meta.url);
const textureURL = new URL("./texture-worklet.js", import.meta.url);

const textureParameters = new Set(["texture.level", "texture.motion", "texture.delay"]);

async function loadGlassChamber() {
  try {
    return await import(glassChamberURL.href);
  } catch (error) {
    throw new Error("Glass Chamber could not load. Build the room audio and reload the page.", {cause: error});
  }
}

export async function loadGlassChamberPattern() {
  return (await loadGlassChamber()).getGlassChamberPattern();
}

async function loadOpen303() {
  try {
    const response = await fetch(open303URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await WebAssembly.compile(await response.arrayBuffer());
  } catch (error) {
    console.warn("Open303 is unavailable. Using the native acid voice:", error.message);
    return undefined;
  }
}

function readBarFrom(engine, profile, seed) {
  return (bar, mood) => {
    const pointer = engine.room_score(profile, seed, bar, mood);
    const count = new Uint32Array(engine.memory.buffer, pointer, 1)[0];
    const events = new Uint32Array(engine.memory.buffer, pointer + 4, count * 5);
    return Array.from({ length: count }, (_, index) => {
      const slot = index * 5;
      const [frame, gate, note, velocity, tag] = events.subarray(slot, slot + 5);
      return { frame, gate, note, velocity, role: tag & 255, slide: Boolean(tag & 256) };
    });
  };
}

export function createRoomAudio({
  seed = 0x4d4f5353,
  profile = 0,
  bpm = 96,
  renderer = "native",
  texturePitch = 1,
  onTelemetry = () => {},
  onCue = () => {},
  onParameter = () => {},
  onRenderer = () => {},
  onError = () => {},
} = {}) {
  let context;
  let worklet;
  let texture;
  let openDaw;
  let startup;
  let disposed = false;
  let animation;
  let textureStarted = false;
  let pendingKit;
  const readings = [];
  const parameters = new Map();
  const patternEdits = new Map();
  const trackMutes = new Map();

  function present(now) {
    if (disposed || context?.state !== "running") return;
    const output = context.getOutputTimestamp?.();
    const contextTime = output?.performanceTime
      ? output.contextTime + (now - output.performanceTime) / 1000
      : context.currentTime - (context.baseLatency || 0);
    const audibleFrame = contextTime * context.sampleRate;
    let latest;

    while (readings.length && readings[0].contextFrame <= audibleFrame) {
      const message = readings.shift();
      if (message.type === "cue") onCue(message);
      else if (message.type === "parameter") onParameter(message);
      else latest = message;
    }
    if (latest) onTelemetry(latest);
    if (!disposed && context?.state === "running") animation = requestAnimationFrame(present);
  }

  function receive({ data }) {
    if (disposed) return;
    if (data.state === "scheduled") {
      if (data.type === "cue") onCue(data);
      else if (data.type === "parameter") onParameter(data);
      return;
    }
    if (data.type === "telemetry" || data.type === "cue" || data.type === "parameter") {
      readings.push(data);
      if (readings.length > 120) {
        const oldReading = readings.findIndex((message) => message.type === "telemetry");
        if (oldReading !== -1) readings.splice(oldReading, 1);
      }
    }
  }

  function release() {
    cancelAnimationFrame(animation);
    readings.length = 0;
    textureStarted = false;
    pendingKit = undefined;
    openDaw?.dispose();
    openDaw = undefined;
    for (const node of [worklet, texture]) {
      if (!node) continue;
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
    }
    worklet = undefined;
    texture = undefined;
    if (context && context.state !== "closed") void context.close().catch(() => {});
    context = undefined;
  }

  function sendParameter(parameter, value) {
    if (textureParameters.has(parameter)) {
      texture?.port.postMessage({ type: "parameter", parameter, value });
      return;
    }
    const id = CONTROL_IDS[parameter];
    if (openDaw) {
      const frame = openDaw.setParameter(id, value);
      if (id === CONTROL_IDS["drums.kit"] && Number.isFinite(frame)) {
        pendingKit = { type: "parameter", id, frame, sampleRate: context.sampleRate };
        onParameter({ ...pendingKit, state: "scheduled" });
      }
    } else {
      worklet?.port.postMessage({ type: "parameter", id, value });
    }
  }

  function startTexture(contextFrame) {
    texture.port.postMessage({ type: "start", contextFrame });
    textureStarted = true;
  }

  async function initialize() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) throw new Error("This browser does not support Web Audio.");
    const next = new Audio({ latencyHint: "interactive", sampleRate: 48000 });
    context = next;
    try {
      await next.resume();
      if (disposed) return;
      if (!next.audioWorklet) throw new Error("Open the room on localhost or HTTPS to play audio.");

      if (renderer === "glass-chamber") {
        const { createGlassChamberAudio } = await loadGlassChamber();
        if (disposed) return;
        const adapter = await createGlassChamberAudio({
          context: next, destination: next.destination, onTelemetry, onCue,
        });
        if (disposed) { adapter.dispose(); return; }
        openDaw = adapter;
        for (const [parameter, value] of parameters) sendParameter(parameter, value);
        for (const edit of patternEdits.values()) adapter.setPatternStep(...edit);
        for (const [lane, muted] of trackMutes) adapter.setTrackMute(lane, muted);
        onRenderer("glass-chamber");
        return;
      }

      const [response, open303Module] = await Promise.all([
        fetch(engineURL),
        renderer === "open303" ? loadOpen303() : undefined,
        next.audioWorklet.addModule(workletURL),
        next.audioWorklet.addModule(textureURL),
      ]);
      if (!response.ok) throw new Error("Build the room engine with npm run build:room in oblique-web.");
      const module = await WebAssembly.compile(await response.arrayBuffer());
      if (disposed) return;

      texture = new AudioWorkletNode(next, "obliq-texture", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { bpm, pitch: texturePitch },
      });
      texture.onprocessorerror = () => {
        if (!disposed) {
          release();
          onError(new Error("The texture processor stopped. Enter the room to try again."));
        }
      };

      if (renderer === "opendaw" && globalThis.crossOriginIsolated) {
        try {
          const { createOpenDawAudio } = await import(openDawURL.href);
          const exports = createEngine(module);
          const adapter = await createOpenDawAudio({
            context: next, destination: texture, bpm, profile, seed: seed >>> 0,
            readBar: readBarFrom(exports, profile, seed >>> 0),
            onTelemetry: (data) => {
              if (disposed) return;
              if (pendingKit && data.frame >= pendingKit.frame) {
                onParameter({ ...pendingKit, state: "applied" });
                pendingKit = undefined;
              }
              onTelemetry(data);
            },
            onCue: (data) => { if (!disposed) onCue(data); },
          });
          if (disposed) { adapter.dispose(); return; }
          openDaw = adapter;
        } catch (error) {
          if (!disposed) console.warn("Using the native room renderer:", error.message);
        }
      }
      if (disposed) return;

      if (!openDaw) {
        worklet = new AudioWorkletNode(next, "obliq-room", {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          processorOptions: { seed: seed >>> 0, module, profile, open303Module },
        });
        worklet.port.onmessage = receive;
        worklet.onprocessorerror = () => {
          if (!disposed) {
            release();
            onError(new Error("The room audio engine stopped. Enter the room to try again."));
          }
        };
        worklet.connect(texture);
      }
      for (const [parameter, value] of parameters) sendParameter(parameter, value);
      if (!openDaw) startTexture(Math.round(next.currentTime * next.sampleRate));
      texture.connect(next.destination);
      onRenderer(openDaw ? "opendaw" : open303Module ? "open303" : "native");
    } catch (error) {
      if (context === next) release();
      else if (next.state !== "closed") await next.close().catch(() => {});
      if (!disposed) throw error;
    }
  }

  return {
    async start() {
      if (disposed) return;
      if (!worklet && !openDaw) {
        startup ??= initialize().finally(() => { startup = undefined; });
        await startup;
      }
      if (disposed || !context || (!openDaw && !worklet)) return;
      if (context.state !== "running") await context.resume();
      if (disposed) return;
      if (openDaw) {
        try {
          const anchor = await openDaw.start();
          if (!disposed && texture && !textureStarted) {
            const contextFrame = anchor ? anchor.contextFrame - anchor.frame
              : Math.round(context.currentTime * context.sampleRate);
            startTexture(Math.max(0, contextFrame));
          }
        } catch (error) {
          release();
          throw error;
        }
      } else {
        cancelAnimationFrame(animation);
        animation = requestAnimationFrame(present);
      }
    },
    async pause() {
      cancelAnimationFrame(animation);
      await openDaw?.pause();
      if (context?.state === "running") await context.suspend();
    },
    setMood(mood) {
      if (disposed || !Number.isInteger(mood) || mood < 0 || mood > 2) return;
      if (openDaw) openDaw.setMood(mood);
      else worklet?.port.postMessage({ type: "mood", mood });
    },
    setParameter(parameter, value) {
      if (disposed || !Number.isFinite(value) || value < 0 || value > 1) return;
      if (!textureParameters.has(parameter) && !Object.hasOwn(CONTROL_IDS, parameter)) return;
      parameters.set(parameter, value);
      sendParameter(parameter, value);
    },
    setFeedback(reading) {
      if (disposed || context?.state !== "running") return;
      texture?.port.postMessage({ type: "feedback", motion: reading.motion });
      if (openDaw) openDaw.setFeedback(reading);
      else worklet?.port.postMessage({ type: "feedback", reading });
    },
    setPatternStep(lane, bar, step, enabled) {
      if (disposed || renderer !== "glass-chamber") return;
      const edit = [lane, bar, step, enabled];
      openDaw?.setPatternStep(...edit);
      patternEdits.set(`${lane}:${bar}:${step}`, edit);
    },
    setTrackMute(lane, muted) {
      if (disposed || renderer !== "glass-chamber") return;
      openDaw?.setTrackMute(lane, muted);
      trackMutes.set(lane, muted);
    },
    dispose() {
      disposed = true;
      release();
    },
  };
}
