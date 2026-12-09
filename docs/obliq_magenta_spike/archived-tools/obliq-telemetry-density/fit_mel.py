"""Fit continuously sampled mel envelopes with independent synthesized PCM as excitation."""
from pathlib import Path
import argparse
import math

import numpy as np
import soundfile
import torch
from resynth import integrated, WORK, FILES, RATE

FLOOR = -84
CEILING = -18
QUANTUM = (CEILING - FLOOR) / 255
FFT_SIZE = 4096
WIN = 2048
BANDS = 180


def make_filters():
    hz_to_mel = lambda hz: 2595 * math.log10(1 + hz / 700)
    bin_to_mel = np.linspace(hz_to_mel(32), hz_to_mel(16_000), BANDS + 1)
    step = bin_to_mel[1] - bin_to_mel[0]
    centers = (bin_to_mel[1:] + bin_to_mel[:-1]) / 2
    to_bin = lambda mel: 700 * (10 ** (mel / 2595) - 1) * FFT_SIZE / RATE
    rows, coefficients, columns = [], [], [0]
    for mel in centers:
        left, middle, right = to_bin(mel + np.array([-step, 0, step]))
        bins = np.arange(math.ceil(left), math.floor(right) + 1)
        weights = np.where(bins <= middle, (bins - left)/(middle-left), (right-bins)/(right-middle))
        rows.extend(bins)
        coefficients.extend(weights)
        columns.append(len(rows))
    return torch.sparse_csr_tensor(columns, rows, coefficients, size=(BANDS, FFT_SIZE//2+1), dtype=torch.float32)


def full_centers(start, length):
    return np.round((start + (np.arange(320) + .5) * length / 320) * RATE).astype(np.int64)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--steps", type=int, default=350)
    parser.add_argument("--input", type=Path, default=WORK / "magnitude-2048-6704.wav")
    parser.add_argument("--tag", default="mel-fit")
    args = parser.parse_args()
    torch.set_num_threads(5)
    rng = np.random.default_rng(26)
    source, _ = soundfile.read(FILES / "reset-reference.wav", dtype="float32")
    initial, _ = soundfile.read(args.input, dtype="float32")
    reference = torch.from_numpy(source.T.copy())
    mix = torch.nn.Parameter(torch.from_numpy(initial.T.copy()))
    filters = make_filters()
    hann = torch.hann_window(WIN, periodic=False)
    offsets = torch.arange(-WIN//2, WIN//2)
    gain = 1 / (FFT_SIZE * hann.square().sum())
    frame_sets = [
        full_centers(0,14.4),
        full_centers(7.8,2.8),
        np.arange(103,len(initial),467),
        np.arange(269,len(initial),521),
    ]
    frames = np.unique(np.concatenate(frame_sets))
    frames = torch.from_numpy(frames)
    primary_frames = set(frame_sets[0]).union(frame_sets[1])
    importance = torch.tensor([3. for _ in frames])
    for i, center in enumerate(frames.tolist()):
        importance[i] = 8 if center in primary_frames else 1

    def logmel(samples, centers):
        places = (centers[:,None] + offsets[None,:]).clamp(0, samples.shape[-1]-1)
        valid = (centers[:,None] + offsets[None,:] == places)
        windows = samples[:, places] * hann * valid
        spectrum = torch.fft.rfft(windows, n=FFT_SIZE)
        power = spectrum.abs().square().sum(dim=0) * gain
        energies = torch.sparse.mm(filters, power.T.contiguous()).T
        return 10 * energies.clamp_min(1e-12).log10()

    with torch.no_grad():
        goals = torch.cat([logmel(reference, group) for group in frames.split(160)])
        quantized = ((goals-FLOOR)/QUANTUM).round().clamp(0,255)
        pixel_db = quantized * QUANTUM + FLOOR
        full_precision_weight = torch.where(quantized == 0, .14, 1.)
        # Set residual channels to the local signal level so updates are not dominated by transients.
        power = torch.nn.functional.avg_pool1d(mix.detach().square().mean(dim=0)[None, None],
            kernel_size=4095, padding=2047, stride=1).sqrt()[0,0].clamp(.003,.12)
    base = mix.detach().clone()
    delta = torch.nn.Parameter(torch.zeros_like(base))
    opt = torch.optim.Adam([delta], lr=.013)

    def save(step):
        with torch.no_grad():
            audio = (base + delta * power).detach().numpy().T
            assert np.all(np.isfinite(audio))
        raw = WORK / f"{args.tag}-{step}.float.wav"
        output = WORK / f"{args.tag}-{step}.wav"
        soundfile.write(raw, audio, RATE, subtype="FLOAT")
        same_level = 10 ** ((-19.0 - integrated(raw))/20)
        if same_level > 0 and np.max(abs(audio * same_level)) < .95:
            soundfile.write(output, audio * same_level, RATE, subtype="PCM_24")

    for i in range(args.steps):
        if i == args.steps//2:
            opt.param_groups[0]["lr"] *= .44
        if i == args.steps*4//5:
            opt.param_groups[0]["lr"] *= .40
        order = rng.choice(len(frames), size=256, replace=False, p=(importance/importance.sum()).numpy())
        opt.zero_grad()
        estimate = logmel(base + delta * power, frames[order])
        away = estimate - pixel_db[order]
        away = torch.where(quantized[order] == 0, away.clamp_min(0), away)
        away = torch.where(quantized[order] == 255, away.clamp_max(0), away)
        raw_error = (away.abs() - .10).clamp_min(0)
        loss = (torch.nn.functional.smooth_l1_loss(raw_error, torch.zeros_like(raw_error), beta=1, reduction="none")
                * full_precision_weight[order]).mean()
        # Preserve phase motion of the independently synthesized excitation.
        loss += .004 * delta.square().mean()
        loss.backward()
        opt.step()
        if (i + 1) % 50 == 0 or i + 1 == args.steps:
            print(i + 1, float(loss), float(away.abs().mean()), flush=True)
        if (i + 1) in {100, 250, args.steps}:
            save(i + 1)


if __name__ == "__main__":
    main()
