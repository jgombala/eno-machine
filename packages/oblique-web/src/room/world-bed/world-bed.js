// World bed: a seeded ambient layer that Drift plays under the music, shaped by what the camera is doing.
//
// A bed is pure data (a recipe, see recipes.js) run by this one small synth. Nothing here touches Web Audio,
// so the same code runs in an AudioWorklet (world-bed-worklet.js) and offline in Node (scripts/render-world-bed.mjs).
//
// Inputs are four bounded world signals, each 0..1, smoothed here:
//   depth   how far down / up the camera is (the recipe decides which way is "more")
//   speed   how fast the camera moves
//   density how much is around the camera (kelp, buildings, traffic)
//   light   how bright the frame is (Lumen's luma reading)
// and Drift's clock (bpm) and key (root MIDI note + scale), so pitched events sit in the music's key and
// quantized events land on Drift's 16th-note grid. Every random choice comes from draw(seed, counter), so two guests
// with the same seed and the same signals hear the same bed.
//
// The abyss recipe is a port of Abyssal Garden's audio.js (MIT, (c) 2026 Maksymilian Dendura,
// https://github.com/Noniv/abyssal-garden); see recipes.js.

const TAU = 2 * Math.PI;
const CONTROL = 64; // frames between filter / envelope-target updates
export const SIGNALS = ["depth", "speed", "density", "light"];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const unit = (v, fallback = 0) => (Number.isFinite(v) ? clamp(v, 0, 1) : fallback);
const lerp = (a, b, t) => a + (b - a) * t;
const midiHz = (n) => 440 * 2 ** ((n - 69) / 12);

// Same mixing idea as Drift's score.rs draw(): one decision, one key, so adding an event type does not shift others.
export function draw(seed, counter, key) {
  let h = (seed ^ Math.imul(counter + 1, 0x9e3779b1) ^ Math.imul(key + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// A `follow` maps one signal onto a value: { signal, from, to, curve }. Plain numbers pass through.
function follow(spec, signals) {
  if (typeof spec === "number") return spec;
  const x = unit(signals[spec.signal]), c = spec.curve ?? 1;
  const t = spec.ease === "out" ? 1 - (1 - x) ** c : x ** c;
  return lerp(spec.from, spec.to, t);
}
// Several follows multiply (a gain can depend on depth and on speed).
function value(spec, signals) {
  if (Array.isArray(spec)) return spec.reduce((v, s) => v * follow(s, signals), 1);
  return follow(spec, signals);
}

class Biquad {
  constructor(type) { this.type = type; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(1000, 0.7, 48000); }
  set(freq, q, rate) {
    const w = TAU * clamp(freq, 10, rate * 0.45) / rate, cos = Math.cos(w), alpha = Math.sin(w) / (2 * Math.max(q, 0.05));
    let b0, b1, b2;
    if (this.type === "lowpass") { b1 = 1 - cos; b0 = b2 = b1 / 2; }
    else if (this.type === "highpass") { b1 = -(1 + cos); b0 = b2 = (1 + cos) / 2; }
    else { b0 = alpha; b1 = 0; b2 = -alpha; } // bandpass, 0 dB peak
    const a0 = 1 + alpha;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * cos / a0; this.a2 = (1 - alpha) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

// Small feedback delay network: stands in for the original's 5 s convolution reverb, at a fraction of the cost.
class Reverb {
  constructor(rate, { size = 1, decay = 4, damp = 0.35, wet = 0.35 } = {}) {
    const lengths = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116].map((n) => Math.round(n * size * rate / 44100));
    this.lines = lengths.map((n) => ({ buf: new Float32Array(n), i: 0, lp: 0 }));
    this.gains = lengths.map((n) => 10 ** (-3 * n / rate / decay));
    this.damp = damp;
    this.wet = wet;
    this.o = new Float64Array(this.lines.length);
  }
  run(inL, inR, out) {
    const L = this.lines, n = L.length, o = this.o;
    let sum = 0;
    for (let k = 0; k < n; k++) {
      const l = L[k];
      o[k] = l.buf[l.i];
      l.lp += (o[k] - l.lp) * (1 - this.damp); // damping inside the loop: highs die faster
      sum += l.lp;
    }
    const mix = (2 / n) * sum; // Householder mix of the damped taps keeps the loop lossless before the gains
    for (let k = 0; k < n; k++) {
      const l = L[k];
      l.buf[l.i] = (l.lp - mix) * this.gains[k] + (k & 1 ? inR : inL);
      if (++l.i === l.buf.length) l.i = 0;
    }
    out[0] = (o[0] + o[2] + o[4] + o[6]) * this.wet;
    out[1] = (o[1] + o[3] + o[5] + o[7]) * this.wet;
  }
}

export class WorldBed {
  constructor({ recipe, sampleRate = 48000, seed = 1, bpm = 96, root, scale } = {}) {
    if (!recipe) throw new Error("WorldBed needs a recipe.");
    this.recipe = recipe;
    this.rate = sampleRate;
    this.seed = seed >>> 0;
    this.stepFrames = sampleRate * 60 / clamp(bpm, 40, 200) / 4;
    this.root = root ?? recipe.key?.root ?? 62;
    this.scale = scale ?? recipe.key?.scale ?? [0, 2, 4, 7, 9];
    this.frame = 0;
    this.counter = 0;
    this.level = this.targetLevel = recipe.level ?? 0.8;
    this.signals = Object.fromEntries(SIGNALS.map((s) => [s, recipe.start?.[s] ?? 0]));
    this.targets = { ...this.signals };
    this.smooth = 1 - Math.exp(-CONTROL / (0.35 * sampleRate));
    this.rand = () => draw(this.seed, this.counter++, 7);
    let noiseSeed = this.seed || 1;
    this.white = () => { noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0; return noiseSeed / 2147483648 - 1; };
    this.reverb = new Reverb(sampleRate, recipe.reverb);
    this.rv = [0, 0];

    this.noise = (recipe.noise ?? []).map((n, i) => ({
      spec: n, filters: [new Biquad(n.filter.type), new Biquad(n.filter.type)],
      brown: [0, 0], g: 0, lfoPhase: (n.lfo ?? []).map((_, k) => draw(this.seed, i, 50 + k)),
    }));
    const d = recipe.drone;
    this.drone = d ? (d.notes ?? []).flatMap((semi, i) => {
      const f = midiHz(this.root + semi - 12 * (d.octaveDown ?? 1));
      return [0, 1].map((k) => ({ f: f + (k ? lerp(d.beat?.[0] ?? 0.03, d.beat?.[1] ?? 0.11, draw(this.seed, i, 90)) : 0),
        level: (d.levels?.[i] ?? 0.02), phase: draw(this.seed, i, 91 + k), pan: (i % 2 ? 0.25 : -0.25) * (k ? -1 : 1) }));
    }) : [];
    this.droneGain = 0;
    this.voices = [];
    this.events = (recipe.events ?? []).map((e, i) => ({ spec: e, key: 200 + i, next: this.frameAfter(e.first ?? e.every[0]) }));
  }

  // seconds → absolute frame, optionally snapped forward to Drift's 16th grid
  frameAfter(seconds, quantize) {
    let f = this.frame + Math.round(seconds * this.rate);
    if (quantize) f = Math.ceil(f / this.stepFrames) * this.stepFrames;
    return Math.round(f);
  }

  setSignal(name, v) { if (name in this.targets) this.targets[name] = unit(v); }
  setSignals(obj) { for (const s of SIGNALS) if (s in obj) this.setSignal(s, obj[s]); }
  setLevel(v) { this.targetLevel = unit(v, this.targetLevel); }

  spawn(ev) {
    const e = ev.spec, s = this.signals, r = this.rand;
    const n = Math.max(1, Math.floor(lerp(e.burst?.[0] ?? 1, (e.burst?.[1] ?? 1) + 0.999, r() * r())));
    let t = 0;
    for (let k = 0; k < n; k++) {
      let f0;
      if (e.pitch === "scale") {
        const deg = this.scale[Math.floor(r() * this.scale.length)];
        const oct = Math.floor(r() * (e.octaves ?? 2));
        f0 = midiHz(this.root + (e.octave ?? 0) * 12 + deg + 12 * oct);
      } else f0 = lerp(e.pitch[0], e.pitch[1], r());
      const glide = e.glide ? lerp(e.glide[0], e.glide[1], r()) : 1;
      const dur = Array.isArray(e.dur) ? lerp(e.dur[0], e.dur[1], r()) : typeof e.dur === "object" ? e.dur.base + e.dur.perHz / f0 : e.dur;
      const vol = value(e.level, s) * lerp(e.vol?.[0] ?? 1, e.vol?.[1] ?? 1, r());
      const start = this.frame + Math.round(t * this.rate);
      const pan = e.pan === "sweep" ? (r() < 0.5 ? -1 : 1) : lerp(-0.7, 0.7, r());
      this.voices.push({
        wave: e.wave ?? "sine", start, len: Math.max(1, Math.round(dur * this.rate)), att: e.att ?? 0.02,
        shape: e.shape ?? "pluck", f0, f1: f0 * glide, vol, pan, sweep: e.pan === "sweep",
        send: e.send ?? 0.5, phase: 0, filter: e.wave === "noise" ? new Biquad("bandpass") : null, q: e.q ?? 4,
      });
      t += lerp(e.gap?.[0] ?? 0.07, e.gap?.[1] ?? 0.2, r()) * (e.gapScale === "dur" ? dur : 1);
    }
    if (this.voices.length > 24) this.voices.splice(0, this.voices.length - 24);
    const rateScale = e.rate ? value(e.rate, s) : 1; // >1 = more often
    const wait = lerp(e.every[0], e.every[1], r()) / Math.max(rateScale, 0.05);
    ev.next = this.frameAfter(t + wait, e.quantize);
  }

  control() {
    const s = this.signals, a = this.smooth;
    for (const k of SIGNALS) s[k] += (this.targets[k] - s[k]) * a;
    this.level += (this.targetLevel - this.level) * a;
    for (const n of this.noise) {
      const f = n.spec.filter;
      n.filters[0].set(value(f.freq, s), value(f.q ?? 0.7, s), this.rate);
      n.filters[1].b0 = n.filters[0].b0; n.filters[1].b1 = n.filters[0].b1; n.filters[1].b2 = n.filters[0].b2;
      n.filters[1].a1 = n.filters[0].a1; n.filters[1].a2 = n.filters[0].a2;
      // slow LFOs swell the layer: each is [hz, depth as a share of the layer's level]
      let swell = 1;
      (n.spec.lfo ?? []).forEach(([hz, depth], k) => {
        n.lfoPhase[k] = (n.lfoPhase[k] + hz * CONTROL / this.rate) % 1;
        swell += depth * Math.sin(TAU * n.lfoPhase[k]);
      });
      n.gTarget = Math.max(0, value(n.spec.gain, s) * swell);
    }
    if (this.recipe.drone) this.droneTarget = value(this.recipe.drone.gain ?? 1, s);
    for (const ev of this.events) if (this.frame >= ev.next) this.spawn(ev);
  }

  // Renders `frames` stereo frames, adding into left/right.
  render(left, right, frames = left.length) {
    const rate = this.rate, out = this.rv, voices = this.voices;
    const ramp = 1 - Math.exp(-1 / (0.05 * rate));
    const droneVib = this.recipe.drone?.wobble; // [hz, cents] slow pitch drift for unstable worlds
    for (let i = 0; i < frames; i++) {
      if (this.frame % CONTROL === 0) this.control();
      let L = 0, R = 0, wetL = 0, wetR = 0;
      for (const n of this.noise) {
        n.g += (n.gTarget - n.g) * ramp;
        if (n.g < 1e-5) continue;
        const color = n.spec.color ?? "brown";
        const send = n.spec.send ?? 0;
        for (let c = 0; c < 2; c++) {
          let x = this.white();
          if (color === "brown") { n.brown[c] = (n.brown[c] + 0.02 * x) / 1.02; x = n.brown[c] * 3.5; }
          const y = n.filters[c].run(x) * n.g;
          if (c) { R += y; wetR += y * send; } else { L += y; wetL += y * send; }
        }
      }
      if (this.drone.length) {
        this.droneGain += ((this.droneTarget ?? 1) - this.droneGain) * ramp;
        const vib = droneVib ? 2 ** (Math.sin(TAU * droneVib[0] * this.frame / rate) * droneVib[1] / 1200) : 1;
        let dL = 0, dR = 0;
        for (const o of this.drone) {
          o.phase = (o.phase + o.f * vib / rate) % 1;
          const v = Math.sin(TAU * o.phase) * o.level;
          dL += v * (0.5 - o.pan * 0.5); dR += v * (0.5 + o.pan * 0.5);
        }
        dL *= this.droneGain; dR *= this.droneGain;
        L += dL; R += dR;
        const send = this.recipe.drone.send ?? 1.5;
        wetL += dL * send; wetR += dR * send;
      }
      for (let k = voices.length - 1; k >= 0; k--) {
        const v = voices[k], age = this.frame - v.start;
        if (age < 0) continue;
        if (age >= v.len) { voices.splice(k, 1); continue; }
        const p = age / v.len, t = age / rate;
        const f = v.f0 * (v.f1 / v.f0) ** p;
        let env;
        if (v.shape === "swell") env = p < 0.85 ? (p / 0.85) ** 2 : (1 - p) / 0.15; // reversed: grows, then cuts
        else env = t < v.att ? t / v.att : Math.exp(-(t - v.att) * 5 / Math.max(v.len / rate - v.att, 1e-3));
        let x;
        if (v.wave === "noise") {
          if (age % CONTROL === 0) v.filter.set(f, v.q, rate);
          x = v.filter.run(this.white()) * 2.2;
        } else {
          v.phase = (v.phase + f / rate) % 1;
          x = v.wave === "triangle" ? 1 - 4 * Math.abs(v.phase - 0.5) : v.wave === "saw" ? 2 * v.phase - 1 : Math.sin(TAU * v.phase);
        }
        x *= env * v.vol;
        const pan = v.sweep ? v.pan * (2 * p - 1) : v.pan;
        const xl = x * (0.5 - pan * 0.5) * 1.4, xr = x * (0.5 + pan * 0.5) * 1.4;
        L += xl; R += xr; wetL += xl * v.send; wetR += xr * v.send;
      }
      this.reverb.run(wetL, wetR, out);
      L += out[0]; R += out[1];
      // soft ceiling, like the original's limiter: the bed sits under Drift's own master
      const g = this.level;
      left[i] += Math.tanh(L * g * 1.2) / 1.2;
      right[i] += Math.tanh(R * g * 1.2) / 1.2;
      this.frame++;
    }
  }
}
