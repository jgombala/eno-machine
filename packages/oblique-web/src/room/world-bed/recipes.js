// World bed recipes. A new world's sound is one of these objects: no new DSP.
//
// Shape of a recipe (all levels linear, times in seconds):
//   key      { root: MIDI note, scale: semitones }  default key; Drift's key wins when the room passes one
//   start    starting signal values
//   reverb   { size, decay, damp }
//   noise[]  filtered noise layers: { name, color: "brown"|"white", filter: { type, freq, q }, gain, lfo: [[hz, depth]], send }
//   drone    { notes: semitones above root, octaveDown, levels, beat: [min, max] Hz, gain, send, wobble: [hz, cents] }
//   events[] sparse sounds: { name, wave: "sine"|"triangle"|"saw"|"noise", pitch: "scale"|[lo, hi] Hz, glide: [lo, hi],
//            dur: [lo, hi] | { base, perHz }, att, shape: "pluck"|"swell", vol: [lo, hi], level, every: [lo, hi],
//            rate, burst: [lo, hi], gap: [lo, hi], gapScale, send, pan: "sweep", quantize: true (snap to Drift's 16ths) }
// Any gain / freq / q / level / rate can be a number, a follow { signal, from, to, curve, ease }, or a list of follows
// that multiply. Signals: depth, speed, density, light (all 0..1).

// Port of Abyssal Garden's audio.js (MIT, (c) 2026 Maksymilian Dendura, https://github.com/Noniv/abyssal-garden).
// Same layers and numbers; depth = metres below the surface / 30, speed = swim speed / 26 m/s (the fast swim).
export const abyss = {
  name: "Abyss",
  level: 1.0,
  key: { root: 62, scale: [0, 2, 4, 7, 9] }, // D major pentatonic, as in the original
  start: { depth: 0.3 },
  reverb: { size: 1.4, decay: 5, damp: 0.15, wet: 0.7 },
  noise: [
    { name: "rumble", filter: { type: "lowpass", freq: 150, q: 0.7 }, gain: 0.34, lfo: [[0.07, 0.32], [0.113, 0.24]] },
    { name: "surface wash", filter: { type: "bandpass", freq: 265, q: 0.5 }, // 420 Hz on noise played at 0.63x
      gain: { signal: "depth", from: 0.8 * 0.25, to: 0.25 * 0.25, curve: 2, ease: "out" }, lfo: [[0.09, 0.3], [0.151, 0.25]] },
    { name: "water rush", filter: { type: "bandpass", freq: { signal: "speed", from: 140, to: 370 }, q: 0.9 },
      gain: { signal: "speed", from: 0, to: 0.5, curve: 1.2 } },
  ],
  drone: { notes: [0, 7, 14, 21, 28], octaveDown: 2, levels: [0.022, 0.019, 0.016, 0.013, 0.010], beat: [0.03, 0.11], send: 1.5 },
  events: [
    { name: "bubbles", wave: "sine", pitch: [380, 1300], glide: [1.4, 2.2], dur: { base: 0.05, perHz: 40 }, att: 0.006,
      vol: [0.03, 0.08], level: 1, every: [0.5, 5], first: 1.5, burst: [1, 6], gap: [0.07, 0.2], send: 0.12 },
    { name: "chimes", wave: "sine", pitch: "scale", octave: 0, octaves: 2, dur: 5, att: 0.03, vol: [0.02, 0.04], level: 1,
      every: [2.5, 9], first: 5, send: 1.2, quantize: true },
    { name: "whale", wave: "triangle", pitch: [170, 380], glide: [0.6, 1.7], dur: [1.6, 3.2], att: 1, vol: [0.08, 0.08],
      level: { signal: "depth", from: 0.6, to: 1.2 }, every: [20, 50], first: 12, burst: [2, 3], gap: [0.8, 0.8],
      gapScale: "dur", send: 2 },
  ],
};

// Desert: depth = altitude above the dunes (higher = more wind), density = rocks / ruins nearby.
export const desert = {
  name: "Desert",
  level: 1.6,
  key: { root: 57, scale: [0, 1, 4, 5, 7, 8, 10] }, // A phrygian dominant
  start: { depth: 0.2 },
  reverb: { size: 2.2, decay: 7, damp: 0.6 },
  noise: [
    { name: "low wind", filter: { type: "bandpass", freq: { signal: "depth", from: 180, to: 420 }, q: 0.6 },
      gain: { signal: "depth", from: 0.22, to: 0.5 }, lfo: [[0.05, 0.45], [0.083, 0.3]] },
    { name: "wind whistle", color: "white", filter: { type: "bandpass", freq: { signal: "speed", from: 900, to: 2400 }, q: 9 },
      gain: [{ signal: "speed", from: 0.02, to: 0.28, curve: 1.5 }, { signal: "depth", from: 0.6, to: 1.4 }], lfo: [[0.21, 0.6]], send: 0.4 },
    { name: "sand hiss", color: "white", filter: { type: "highpass", freq: 4200, q: 0.7 },
      gain: { signal: "speed", from: 0.004, to: 0.02 }, lfo: [[0.13, 0.7]] },
  ],
  drone: { notes: [0, 7, 12, 17], octaveDown: 2, levels: [0.03, 0.02, 0.012, 0.008], beat: [0.02, 0.06], send: 2,
    gain: { signal: "light", from: 0.7, to: 1.1 } },
  events: [
    { name: "singing dune", wave: "saw", pitch: [70, 110], glide: [0.97, 1.03], dur: [5, 9], shape: "swell", vol: [0.012, 0.02],
      level: { signal: "density", from: 0.6, to: 1.4 }, every: [18, 40], first: 6, send: 2.5 },
    { name: "wind bells", wave: "sine", pitch: "scale", octave: 1, octaves: 1, dur: 3.5, att: 0.004, vol: [0.012, 0.03],
      level: { signal: "depth", from: 0.5, to: 1.2 }, rate: { signal: "speed", from: 0.7, to: 2 },
      every: [3, 11], first: 3, burst: [1, 3], gap: [0.12, 0.3], send: 1.4, quantize: true },
    { name: "insects", wave: "noise", pitch: [3800, 5200], dur: [0.02, 0.03], att: 0.002, vol: [0.15, 0.3], q: 12,
      level: { signal: "light", from: 1.3, to: 0.2 }, every: [6, 16], burst: [4, 9], gap: [0.04, 0.07], send: 0.2 },
  ],
};

// Neon city at night in the rain: depth = height up the towers (higher = less street, more wind),
// density = traffic and crowds, light = how lit the street is (more neon buzz).
export const neonCity = {
  name: "Neon city",
  level: 2.4,
  key: { root: 61, scale: [0, 3, 5, 7, 10] }, // C# minor pentatonic
  start: { depth: 0.1, density: 0.6, light: 0.7 },
  reverb: { size: 1.1, decay: 3.2, damp: 0.25 },
  noise: [
    { name: "rain", color: "white", filter: { type: "bandpass", freq: 5200, q: 0.4 }, gain: 0.035, lfo: [[0.04, 0.2]] },
    { name: "street rumble", filter: { type: "lowpass", freq: 110, q: 0.8 },
      gain: [{ signal: "density", from: 0.12, to: 0.4 }, { signal: "depth", from: 1, to: 0.3 }], lfo: [[0.11, 0.2]] },
    { name: "high wind", filter: { type: "bandpass", freq: 600, q: 0.7 }, gain: { signal: "depth", from: 0, to: 0.3, curve: 2 },
      lfo: [[0.06, 0.4]] },
    { name: "rush", filter: { type: "bandpass", freq: { signal: "speed", from: 300, to: 900 }, q: 0.8 },
      gain: { signal: "speed", from: 0, to: 0.35, curve: 1.3 } },
  ],
  drone: { notes: [-12 + 0, -12 + 12, 7, 15], octaveDown: 0, levels: [0.012, 0.008, 0.006, 0.004], beat: [0.4, 1.2],
    gain: { signal: "light", from: 0.3, to: 1.2 }, send: 0.6 }, // transformer hum tuned to the key
  events: [
    { name: "passing car", wave: "noise", pitch: [700, 1400], glide: [0.45, 0.6], dur: [1.6, 3], shape: "swell", q: 1.2,
      vol: [0.08, 0.16], level: { signal: "depth", from: 1, to: 0.25 }, rate: { signal: "density", from: 0.3, to: 2.5 },
      every: [2, 7], first: 1, pan: "sweep", send: 0.3 },
    { name: "crossing chirp", wave: "sine", pitch: "scale", octave: 1, octaves: 1, dur: 0.18, att: 0.003, vol: [0.02, 0.03],
      level: { signal: "depth", from: 1, to: 0.2 }, every: [8, 20], burst: [3, 6], gap: [0.25, 0.25], send: 0.5, quantize: true },
    { name: "sign flicker", wave: "saw", pitch: "scale", octave: -1, octaves: 1, dur: [0.06, 0.2], att: 0.002, vol: [0.006, 0.012],
      level: { signal: "light", from: 0.2, to: 1.3 }, every: [3, 9], burst: [2, 5], gap: [0.05, 0.12], send: 0.4 },
    { name: "distant chime", wave: "sine", pitch: "scale", octave: 0, octaves: 2, dur: 4, att: 0.02, vol: [0.012, 0.025],
      level: { signal: "depth", from: 0.5, to: 1.4 }, every: [5, 14], first: 4, send: 1.6, quantize: true },
  ],
};

// A planet where gravity is broken: sounds run backwards (swells that cut off), bubbles fall instead of rising,
// the drone's pitch floats. depth = how far the camera has drifted from the ground (more = stranger).
export const brokenGravity = {
  name: "Broken gravity",
  key: { root: 58, scale: [0, 2, 4, 6, 8, 10] }, // whole-tone: no gravity in the harmony either
  start: { depth: 0.4 },
  reverb: { size: 2.6, decay: 9, damp: 0.2 },
  noise: [
    { name: "pressure", filter: { type: "lowpass", freq: { signal: "depth", from: 90, to: 60 }, q: 1.5 }, gain: 0.3,
      lfo: [[0.031, 0.5], [0.047, 0.3]] },
    { name: "drift air", filter: { type: "bandpass", freq: { signal: "speed", from: 500, to: 1600 }, q: 2.5 },
      gain: { signal: "speed", from: 0.02, to: 0.25 }, lfo: [[0.17, 0.5]], send: 0.8 },
  ],
  drone: { notes: [0, 6, 10, 16], octaveDown: 2, levels: [0.024, 0.016, 0.012, 0.008], beat: [0.05, 0.2], send: 2.5,
    wobble: [0.03, 35], gain: { signal: "depth", from: 0.7, to: 1.2 } },
  events: [
    { name: "falling bubbles", wave: "sine", pitch: [600, 1800], glide: [0.35, 0.6], dur: { base: 0.08, perHz: 60 },
      att: 0.006, vol: [0.02, 0.05], level: 1, rate: { signal: "depth", from: 0.6, to: 2 }, every: [1, 6], burst: [1, 5],
      gap: [0.09, 0.25], send: 0.6 },
    { name: "reversed bells", wave: "sine", pitch: "scale", octave: 0, octaves: 2, dur: [2, 4], shape: "swell",
      vol: [0.02, 0.035], level: 1, every: [3, 9], first: 2, send: 1.5, quantize: true },
    { name: "rising call", wave: "triangle", pitch: [120, 240], glide: [1.8, 3.2], dur: [3, 5], att: 2, vol: [0.05, 0.07],
      level: { signal: "depth", from: 0.5, to: 1.3 }, every: [15, 35], first: 8, burst: [1, 2], gap: [1, 1], gapScale: "dur", send: 2.2 },
  ],
};

export const RECIPES = { abyss, desert, "neon-city": neonCity, "broken-gravity": brokenGravity };
