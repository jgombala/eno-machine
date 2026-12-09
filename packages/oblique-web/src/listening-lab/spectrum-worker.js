import { hzToMel, melToHz, minimumHz } from "./frequency-scale.js";

const fftSize = 4096;
const windowSize = 2048;
const width = 320;
const height = 180;
const half = fftSize / 2;

const positions = new Uint16Array(fftSize);
for (let index = 1, reverse = 0; index < fftSize; index += 1) {
  let bit = half;
  while (reverse & bit) { reverse ^= bit; bit >>= 1; }
  reverse ^= bit;
  positions[index] = reverse;
}

const weights = Float64Array.from({ length: windowSize }, (_, i) =>
  0.5 - 0.5 * Math.cos(2 * Math.PI * i / (windowSize - 1)));
const gain = 2 / weights.reduce((sum, value) => sum + value, 0);
const melPowerGain = 2 / (fftSize * weights.reduce((sum, value) => sum + value ** 2, 0));
const cosine = Float64Array.from({ length: half }, (_, i) => Math.cos(-2 * Math.PI * i / fftSize));
const sine = Float64Array.from({ length: half }, (_, i) => Math.sin(-2 * Math.PI * i / fftSize));

function transform(real, imaginary, input, center) {
  real.fill(0);
  imaginary.fill(0);
  for (let i = 0; i < windowSize; i += 1) {
    real[positions[i]] = (input[center + i - windowSize / 2] ?? 0) * weights[i];
  }
  for (let size = 2; size <= fftSize; size *= 2) {
    const butterfly = size / 2;
    const stride = fftSize / size;
    for (let block = 0; block < fftSize; block += size) {
      for (let i = 0; i < butterfly; i += 1) {
        const a = block + i;
        const b = a + butterfly;
        const twiddle = i * stride;
        const r = real[b] * cosine[twiddle] - imaginary[b] * sine[twiddle];
        const m = real[b] * sine[twiddle] + imaginary[b] * cosine[twiddle];
        real[b] = real[a] - r;
        imaginary[b] = imaginary[a] - m;
        real[a] += r;
        imaginary[a] += m;
      }
    }
  }
}

function melFilters(rate, maxFrequency) {
  const low = hzToMel(minimumHz);
  const step = (hzToMel(maxFrequency) - low) / height;
  const binPerHz = fftSize / rate;
  return Array.from({ length: height }, (_, row) => {
    const center = low + (height - row - .5) * step;
    const left = melToHz(center - step) * binPerHz;
    const middle = melToHz(center) * binPerHz;
    const right = melToHz(center + step) * binPerHz;
    const start = Math.max(0, Math.ceil(left));
    const end = Math.min(half, Math.floor(right));
    const weights = Float64Array.from({ length: Math.max(0, end - start + 1) }, (_, offset) => {
      const bin = start + offset;
      return bin <= middle ? (bin - left) / (middle - left) : (right - bin) / (right - middle);
    });
    return { start, weights };
  });
}

function fftRowPower(power, start, end) {
  const center = (start + end) / 2;
  const index = Math.floor(center);
  let peak = power[index] + (power[index + 1] - power[index]) * (center - index);
  for (let i = Math.ceil(start); i <= end; i += 1) peak = Math.max(peak, power[i]);
  return peak;
}

function spectrum(channels, rate, length, maxFrequency, mode) {
  const output = new Uint8ClampedArray(width * height);
  const real = new Float64Array(fftSize);
  const imaginary = new Float64Array(fftSize);
  const power = new Float64Array(half + 1);
  const bin = (position) => minimumHz * (maxFrequency / minimumHz) ** position * fftSize / rate;
  const filters = mode === "mel" ? melFilters(rate, maxFrequency) : [];
  const powerGain = (mode === "mel" ? melPowerGain : gain ** 2) / channels.length;
  for (let x = 0; x < width; x += 1) {
    power.fill(0);
    const center = Math.round((x + 0.5) * length * rate / width);
    for (const channel of channels) {
      transform(real, imaginary, channel, center);
      for (let i = 0; i <= half; i += 1) power[i] += real[i] ** 2 + imaginary[i] ** 2;
    }
    for (let y = 0; y < height; y += 1) {
      const filter = filters[y];
      const rowPower = filter
        ? filter.weights.reduce((sum, weight, offset) => sum + weight * power[filter.start + offset], 0)
        : fftRowPower(power, bin(1 - (y + 1) / height), bin(1 - y / height));
      const db = 10 * Math.log10(Math.max(1e-14, rowPower * powerGain));
      output[y * width + x] = 255 * (db + 84) / 66;
    }
  }
  return output;
}

self.onmessage = ({ data }) => {
  const { token, channels, rate, length, maxFrequency, mode } = data;
  const pixels = spectrum(channels, rate, length, maxFrequency, mode);
  self.postMessage({ token, pixels, width, height }, [pixels.buffer]);
};
