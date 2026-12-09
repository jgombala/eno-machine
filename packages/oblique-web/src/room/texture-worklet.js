const TAU = 2 * Math.PI;

// Two bars of space and syncopated strikes, independent of the other rack voices.
const STRIKES = [
  0, 0, 0, .86, 0, 0, 0, 0, 0, 0, .63, 0, 0, 0, .42, 0,
  0, 0, .71, 0, 0, 0, 0, .48, 0, 0, 0, .80, 0, 0, 0, 0,
];

function bounded(value, low, high, fallback) {
  return Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
}

function strikeSample(rate) {
  const sample = new Float32Array(Math.ceil(.36 * rate));
  let random = 0x74657874;
  let noiseLowPass = 0;
  const noiseFilter = 1 - Math.exp(-TAU * 1250 / rate);
  for (let index = 0; index < sample.length; index += 1) {
    const time = index / rate;
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    const noise = random / 0x80000000 - 1;
    noiseLowPass += (noise - noiseLowPass) * noiseFilter;
    const ring = .29 * Math.sin(TAU * 613 * time) * Math.exp(-time / .095)
      + .22 * Math.sin(TAU * 1009 * time + .2) * Math.exp(-time / .126)
      + .14 * Math.sin(TAU * 1553 * time + .9) * Math.exp(-time / .072)
      + .13 * Math.sin(TAU * 2237 * time) * Math.exp(-time / .046)
      + .07 * Math.sin(TAU * 3421 * time + .5) * Math.exp(-time / .026);
    const attack = .16 * (noise - noiseLowPass) * Math.exp(-time / .011);
    const fade = Math.min(1, (sample.length - index - 1) / (.035 * rate));
    sample[index] = (ring + attack) * (1 - Math.exp(-time / .0018)) * fade;
  }
  return sample;
}

class ObliqTextureProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions = {} }) {
    super();
    const bpm = bounded(processorOptions.bpm, 40, 200, 120);
    this.pitch = bounded(processorOptions.pitch, .5, 1.5, 1);
    this.stepFrames = sampleRate * 60 / bpm / 4;
    this.sample = strikeSample(sampleRate);
    this.delayLeft = Math.max(1, Math.round(1.5 * this.stepFrames));
    this.delayRight = Math.max(1, Math.round(2.5 * this.stepFrames));
    this.delay = new Float32Array(this.delayRight + 1);
    this.delayIndex = 0;
    this.startFrame = null;
    this.lastStep = -1;
    this.voicePosition = this.sample.length;
    this.velocity = 0;
    this.gate = 1;
    this.controlRate = 1 - Math.exp(-1 / (.024 * sampleRate));
    this.motionRate = 1 - Math.exp(-1 / (.045 * sampleRate));
    this.gateRate = 1 - Math.exp(-1 / (.007 * sampleRate));
    this.level = this.targetLevel = .28;
    this.motionAmount = this.targetMotionAmount = .55;
    this.delaySend = this.targetDelaySend = .22;
    this.motion = this.targetMotion = 0;
    this.port.onmessage = ({ data }) => this.receive(data);
  }

  receive(data) {
    if (data?.type === "start" && Number.isSafeInteger(data.contextFrame) && data.contextFrame >= 0) {
      this.startFrame = data.contextFrame;
      this.lastStep = -1;
      this.voicePosition = this.sample.length;
      this.gate = 1;
      this.delay.fill(0);
      this.delayIndex = 0;
    } else if (data?.type === "feedback" && Number.isFinite(data.motion)) {
      this.targetMotion = bounded(data.motion * 6, 0, 1, 0);
    } else if (data?.type === "parameter" && Number.isFinite(data.value)) {
      const value = bounded(data.value, 0, 1, 0);
      switch (data.parameter) {
        case "texture.level":
          this.targetLevel = value;
          if (this.startFrame === null) this.level = value;
          break;
        case "texture.motion":
          this.targetMotionAmount = value;
          if (this.startFrame === null) this.motionAmount = value;
          break;
        case "texture.delay":
          this.targetDelaySend = value;
          if (this.startFrame === null) this.delaySend = value;
          break;
      }
    }
  }

  strike(step, frameInStep) {
    this.lastStep = step;
    const velocity = STRIKES[step % STRIKES.length];
    if (velocity > 0) {
      this.velocity = velocity;
      this.voicePosition = frameInStep * this.pitch;
    }
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const inputLeft = input?.[0];
    const inputRight = input?.[1] ?? inputLeft;
    const [left, right] = outputs[0];
    if (!left) return true;

    for (let index = 0; index < left.length; index += 1) {
      const dryLeft = inputLeft?.[index] ?? 0;
      const dryRight = inputRight?.[index] ?? 0;
      const frame = this.startFrame === null ? -1 : currentFrame + index - this.startFrame;
      if (frame < 0) {
        left[index] = dryLeft;
        if (right) right[index] = dryRight;
        continue;
      }

      this.level += (this.targetLevel - this.level) * this.controlRate;
      this.motionAmount += (this.targetMotionAmount - this.motionAmount) * this.controlRate;
      this.delaySend += (this.targetDelaySend - this.delaySend) * this.controlRate;
      this.motion += (this.targetMotion - this.motion) * this.motionRate;

      const step = Math.floor(frame / this.stepFrames);
      const frameInStep = frame - step * this.stepFrames;
      if (step !== this.lastStep) this.strike(step, frameInStep);
      const closed = frameInStep > this.stepFrames * .40;
      const gateTarget = closed ? 1 - this.motion * this.motionAmount : 1;
      this.gate += (gateTarget - this.gate) * this.gateRate;

      let tone = 0;
      const sampleIndex = Math.floor(this.voicePosition);
      if (sampleIndex + 1 < this.sample.length) {
        const level = this.sample[sampleIndex];
        const sample = level + (this.sample[sampleIndex + 1] - level) * (this.voicePosition - sampleIndex);
        tone = sample * this.velocity * this.gate;
        this.voicePosition += this.pitch;
      }

      const length = this.delay.length;
      const echoLeft = this.delay[(this.delayIndex + length - this.delayLeft) % length];
      const echoRight = this.delay[(this.delayIndex + length - this.delayRight) % length];
      this.delay[this.delayIndex] = tone;
      this.delayIndex = (this.delayIndex + 1) % length;

      const level = this.level < 1e-5 ? 0 : this.level;
      const textureLeft = (tone * .86 + echoLeft * this.delaySend * .64) * level;
      const textureRight = (tone * .72 + echoRight * this.delaySend * .76) * level;
      left[index] = textureLeft === 0 ? dryLeft : dryLeft + textureLeft;
      if (right) right[index] = textureRight === 0 ? dryRight : dryRight + textureRight;
    }
    return true;
  }
}

registerProcessor("obliq-texture", ObliqTextureProcessor);
