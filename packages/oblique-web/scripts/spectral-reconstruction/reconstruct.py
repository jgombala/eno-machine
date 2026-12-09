"""Resynthesize a stereo excerpt from measured oscillator controls and spectral power."""
from dataclasses import dataclass

import numpy as np
from scipy import fft, interpolate, signal, sparse

RATE = 48_000
SIZE = 2048
FFT_SIZE = 4096
ROWS = 180
COLUMNS = 320
MIN_DB = -84
MAX_DB = -18
PIXEL_DB = (MAX_DB - MIN_DB) / 255


@dataclass(frozen=True)
class Window:
    start: float
    length: float

    def centers(self):
        # Match Math.round in the Listening Lab worker.
        centers = self.start + (np.arange(COLUMNS) + .5) * self.length / COLUMNS
        return np.floor(centers * RATE + .5).astype(int)


class WindowedFFT:
    def __init__(self, length, centers, window, weights=None):
        self.length = length
        self.centers = centers
        self.window = window
        self.padded_length = length + SIZE
        self.indices = centers[:, None] + np.arange(SIZE)
        self.weights = np.ones(len(centers), np.float32) if weights is None else weights
        normalization = np.zeros(self.padded_length, dtype=np.float32)
        for center, weight in zip(centers, self.weights):
            normalization[center:center + SIZE] += window**2 * weight
        self.normalization = np.maximum(normalization[SIZE//2:SIZE//2 + length], 1e-10)

    def forward(self, audio):
        padded = np.pad(audio.T, ((0, 0), (SIZE//2, SIZE//2)))
        return fft.rfft(padded[:, self.indices] * self.window, n=FFT_SIZE, axis=-1, workers=4)

    def inverse(self, spectrum):
        frames = fft.irfft(spectrum, n=FFT_SIZE, axis=-1, workers=4)[:, :, :SIZE] * self.window
        out = np.zeros((frames.shape[0], self.padded_length), dtype=np.float32)
        for index, center in enumerate(self.centers):
            out[:, center:center + SIZE] += frames[:, index, :] * self.weights[index]
        return (out[:, SIZE//2:SIZE//2 + self.length] / self.normalization).T


def seed_texture(reference, iterations, seed=6704):
    """Use mid/side magnitudes and independent noise, discarding source STFT phase."""
    hop = 256
    centers = np.arange(0, len(reference) + 1, hop)
    transform = WindowedFFT(len(reference), centers, signal.windows.hann(SIZE, sym=False).astype(np.float32))
    rng = np.random.default_rng(seed)
    mid_side = np.column_stack((reference.mean(axis=1), (reference[:, 0] - reference[:, 1]) * .5))
    magnitude = np.abs(transform.forward(mid_side))
    estimate = transform.forward(rng.standard_normal(mid_side.shape, dtype=np.float32) * .04)
    previous = np.zeros_like(estimate)
    for step in range(iterations):
        phase = estimate - .58 * previous
        phase /= np.maximum(np.abs(phase), 1e-10)
        reconstruction = transform.inverse(magnitude * phase)
        if step + 1 < iterations:
            previous, estimate = estimate, transform.forward(reconstruction)
    mid, side = reconstruction.T
    return np.column_stack((mid + side, mid - side))


def synthesize_oscillators(reference, texture, bandwidth=2850):
    """Generate bass and midrange oscillators from sampled complex envelopes."""
    times = np.arange(len(reference)) / RATE
    anchors = np.arange(0, len(reference), 96)
    spacing = 72
    centers = np.arange(spacing / 2, bandwidth, spacing)
    analysis = signal.firwin(5185, spacing / 2, fs=RATE, window=("kaiser", 8.))
    oscillators = np.zeros_like(reference, dtype=np.float64)
    for center in centers:
        carrier = np.exp(2j * np.pi * center * times)
        envelope = signal.oaconvolve(reference * carrier.conj()[:, None], analysis[:, None], mode="same", axes=0)
        controls = interpolate.CubicSpline(times[anchors], envelope[anchors], axis=0, bc_type="natural")
        oscillators += 2 * np.real(controls(times) * carrier[:, None])
    crossover = signal.firwin(1009, min(bandwidth - 85, centers[-1] - 25), fs=RATE, window=("kaiser", 8.))
    filtered_texture = signal.oaconvolve(texture, crossover[:, None], mode="same", axes=0)
    filtered_oscillators = signal.oaconvolve(oscillators, crossover[:, None], mode="same", axes=0)
    return (texture - filtered_texture + filtered_oscillators).astype(np.float32)


def mel_filters():
    """Use the Lab's HTK mel centers and frequency-linear triangular weights."""
    def hz_to_mel(hz):
        return 2595 * np.log10(1 + hz / 700)

    edges = np.linspace(hz_to_mel(32), hz_to_mel(16_000), ROWS + 1)
    step = edges[1] - edges[0]
    indices, values, offsets = [], [], [0]
    for center in (edges[:-1] + edges[1:]) / 2:
        left, peak, right = 700 * (10 ** ((center + np.array([-step, 0, step])) / 2595) - 1) * FFT_SIZE / RATE
        bins = np.arange(np.ceil(left), np.floor(right) + 1, dtype=int)
        weights = np.where(bins <= peak, (bins - left) / (peak - left), (right - bins) / (right - peak))
        indices.extend(bins)
        values.extend(weights)
        offsets.append(len(indices))
    return sparse.csr_matrix((np.array(values, np.float32), indices, offsets), shape=(ROWS, FFT_SIZE//2 + 1))


def mel_pixels(levels):
    return np.rint((levels - MIN_DB) / PIXEL_DB).clip(0, 255)


def mel_bounds(target_db, fitted):
    pixels = mel_pixels(target_db)
    midpoint = pixels * PIXEL_DB + MIN_DB
    minimum, maximum = midpoint - .5 * PIXEL_DB, midpoint + .5 * PIXEL_DB
    minimum += np.minimum(.038, np.maximum(0, target_db - minimum) * .7)
    maximum -= np.minimum(.038, np.maximum(0, maximum - target_db) * .7)
    minimum = np.where(pixels == 0, -150, minimum)
    maximum = np.where(pixels == 255, 5, maximum)
    return (10**(np.where(fitted, minimum, target_db - .65) / 10),
            10**(np.where(fitted, maximum, target_db + .65) / 10))


def fit_mel(reference, candidate, fitted_windows, iterations, on_checkpoint):
    """Fit magnitude intervals and project overlapping frames back onto a single WAV."""
    fitted_centers = set(np.concatenate([window.centers() for window in fitted_windows]))
    centers = np.array(sorted(fitted_centers.union(range(263, len(reference), 647))))
    fitted = np.isin(centers, list(fitted_centers))
    hann = signal.windows.hann(SIZE, sym=True).astype(np.float32)
    transform = WindowedFFT(len(reference), centers, hann, np.where(fitted, 7., .32).astype(np.float32))
    watts_per_square = 1 / (FFT_SIZE * np.sum(hann**2))
    filters = mel_filters()
    adjoint = filters.T.tocsr()
    normalizer = np.maximum(np.asarray(adjoint.sum(axis=1)).ravel(), 1e-8)

    def energy(spectrum):
        return np.maximum((filters @ (np.abs(spectrum)**2).sum(0).T) * watts_per_square, 1e-12)

    target = 10 * np.log10(energy(transform.forward(reference)))
    expected = mel_pixels(target)[:, fitted]
    lower, upper = mel_bounds(target, fitted)
    prior = candidate.copy()
    dual = np.zeros_like(transform.forward(candidate))
    for iteration in range(1, iterations + 1):
        shifted = transform.forward(candidate) + dual
        corrections = np.ones_like(shifted[0].real)
        power = (np.abs(shifted)**2).sum(axis=0).T
        for _ in range(8):
            measured = np.maximum((filters @ power) * watts_per_square, 1e-12)
            errors = np.log(np.clip(measured, lower, upper) / measured).clip(-.55, .55)
            change = np.exp((adjoint @ errors) / normalizer[:, None])
            corrections *= change.T
            power *= change
        projection = shifted * corrections**.5
        candidate = .99985 * transform.inverse(projection - dual) + .00015 * prior
        coherent = transform.forward(candidate)
        dual *= .9993
        dual += .54 * (coherent - projection)
        if iteration % 30 == 0 or iteration == iterations:
            current = mel_pixels(10 * np.log10(energy(coherent)))[:, fitted]
            on_checkpoint(iteration, candidate, float(np.mean(current == expected)))
    return candidate


def split_tracks(mix):
    """Create complementary audio tracks that add back to the synthesized waveform."""
    components = []
    for cutoff, taps in ((150, 1801), (2850, 641)):
        impulse = signal.firwin(taps, cutoff, fs=RATE)
        components.append(signal.oaconvolve(mix, impulse[:, None], mode="same", axes=0).astype(np.float32))
    low, low_mid = components
    return low, low_mid - low, mix - low_mid
