"""Constrained spectral synthesis using the same powers as the Listening Lab."""
import argparse
from pathlib import Path

import numpy as np
import soundfile
import torch

from fit_mel import BANDS, CEILING, FLOOR, FFT_SIZE, QUANTUM, WIN, full_centers, make_filters
from resynth import WORK, FILES, RATE, integrated


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--steps", type=int, default=240)
    parser.add_argument("--input", type=Path, default=WORK / "mel-fit-450.float.wav")
    parser.add_argument("--tag", default="polish")
    args = parser.parse_args()
    torch.set_num_threads(6)
    source, _ = soundfile.read(FILES / "reset-reference.wav", dtype="float32")
    initial, _ = soundfile.read(args.input, dtype="float32")
    reference = torch.from_numpy(source.T.copy())
    base = torch.from_numpy(initial.T.copy())
    filters = make_filters()
    win = torch.hann_window(WIN, periodic=False)
    mel_gain = 1 / (FFT_SIZE * win.square().sum())
    log_gain = 2 / win.sum().square()
    offsets = torch.arange(-WIN//2, WIN//2)
    edges = np.geomspace(32, 16000, BANDS + 1) * FFT_SIZE / RATE
    mid = (edges[:-1] + edges[1:]) / 2
    lower = torch.tensor(np.floor(mid), dtype=torch.int64)
    frac = torch.tensor(mid % 1, dtype=torch.float32)
    peak_left = np.ceil(edges[:-1]).astype(int)
    peak_right = np.floor(edges[1:]).astype(int)
    starts = np.arange(max(peak_right - peak_left)+1)[None,:] + peak_left[:,None]
    peaks = torch.tensor(np.where(starts <= peak_right[:,None], starts, 2048), dtype=torch.int64)

    def prepare(centers):
        desired = torch.as_tensor(centers)[:,None] + offsets[None,:]
        coords = desired.clamp(0, reference.shape[-1]-1)
        window = win * (coords == desired)
        return coords, window

    def powers(samples, coords, window, mode):
        freq = torch.fft.rfft(samples[:, coords] * window, n=FFT_SIZE)
        power = freq.abs().square().sum(dim=0)
        if mode == "mel":
            levels = torch.sparse.mm(filters, (power * mel_gain).T.contiguous()).T
        else:
            energy = power * log_gain
            blend = torch.lerp(energy[:, lower], energy[:, lower + 1], frac)
            levels = torch.maximum(blend, energy[:, peaks].amax(dim=-1))
        return 10 * levels.clamp_min(1e-12).log10()

    banks = []
    with torch.no_grad():
        for mode, centers, weight in (
            ("mel", np.union1d(full_centers(0, 14.4), full_centers(7.8, 2.8)), 1.),
            ("log", np.union1d(full_centers(0, 14.4), full_centers(7.8, 2.8)), .9),
            ("mel", np.arange(135,len(initial), 567), .43),
            ("log", np.arange(348,len(initial), 1087), .29),
        ):
            for group in np.array_split(centers, (len(centers)+183)//184):
                coords, window = prepare(group)
                levels = powers(reference, coords, window, mode)
                quantized = ((levels - FLOOR) / QUANTUM).round().clamp(0,255)
                goals = quantized * QUANTUM + FLOOR
                weights = torch.where(quantized == 0, .30, 1.) * weight
                banks.append((mode, coords, window, quantized, goals, weights))

    magnitude = torch.nn.functional.avg_pool1d(base.square().mean(dim=0)[None,None], kernel_size=3071, stride=1,
                                                padding=1535)[0,0].sqrt().clamp(.004,.14)
    delta = torch.nn.Parameter(torch.zeros_like(base))
    optimizer = torch.optim.LBFGS([delta], lr=1, history_size=12, max_iter=10, line_search_fn="strong_wolfe",
                                  tolerance_grad=1e-11, tolerance_change=1e-13)
    entries = sum(batch[3].numel() for batch in banks)
    calls = 0

    def closure():
        nonlocal calls
        optimizer.zero_grad()
        total = torch.zeros(())
        for mode, coords, window, quantized, goals, weights in banks:
            estimates = powers(base + delta*magnitude, coords, window, mode)
            err = estimates - goals
            err = torch.where(quantized == 0, err.clamp_min(0), err)
            err = torch.where(quantized == 255, err.clamp_max(0), err)
            # Stop pushing a cell once it is safely inside its intended 8-bit color interval.
            cost = ((err.abs() - .068).clamp_min(0).square() * weights).sum() / entries
            cost.backward()
            total += cost.detach()
        calls += 1
        return total

    def save(round):
        with torch.no_grad():
            audio = (base + delta * magnitude).detach().numpy().T
        raw = WORK / f"{args.tag}-{round}.float.wav"
        matched = WORK / f"{args.tag}-{round}.wav"
        soundfile.write(raw, audio, RATE, subtype="FLOAT")
        gain = 10 ** ((-19 - integrated(raw))/20)
        soundfile.write(matched, audio * gain, RATE, subtype="PCM_24")
        print(round, calls, "LUFS gain", 20*np.log10(gain), flush=True)

    for round in range(10,args.steps+1,10):
        value = optimizer.step(closure)
        print(round, "fit loss", float(value), flush=True)
        if round % 40 == 0 or round == args.steps:
            save(round)


if __name__ == "__main__":
    main()
