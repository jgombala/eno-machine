class CaptureRelayProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions: { seconds } }) {
    super();
    this.samples = new Float32Array(Math.round(seconds * sampleRate) * 2);
    this.cursor = 0;
  }

  process(inputs) {
    if (!this.samples) return false;
    const [left, right] = inputs[0];
    if (!left || !right) return true;
    if (!this.cursor && !left.some(Boolean) && !right.some(Boolean)) return true;

    const { samples } = this;
    for (let i = 0; i < left.length && this.cursor < samples.length; i++) {
      samples[this.cursor++] = left[i];
      samples[this.cursor++] = right[i];
    }
    if (this.cursor < samples.length) return true;
    this.samples = null;
    this.port.postMessage({ sampleRate, samples }, [samples.buffer]);
    return false;
  }
}

registerProcessor("capture-relay", CaptureRelayProcessor);
