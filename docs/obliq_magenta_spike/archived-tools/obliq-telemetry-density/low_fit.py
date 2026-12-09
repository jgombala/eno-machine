"""Refine the low-band phase and gain using a band-limited PCM correction."""
import argparse

import numpy as np
import soundfile
import torch
from scipy import signal

from fit_mel import FFT_SIZE, WIN, full_centers, make_filters, QUANTUM
from resynth import WORK, FILES, RATE, integrated


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default="consensus-180.float.wav")
    ap.add_argument("--steps", type=int, default=150)
    args = ap.parse_args()
    torch.set_num_threads(6)
    target, _ = soundfile.read(FILES / "reset-reference.wav", dtype="float32")
    start, _ = soundfile.read(WORK / args.input, dtype="float32")
    real = torch.from_numpy(target.T.copy())
    base = torch.from_numpy(start.T.copy())
    win = torch.hann_window(WIN, periodic=False)
    factor = 1/(FFT_SIZE*win.square().sum())
    rows = 66
    filters = make_filters().to_dense()[:rows].to_sparse_csr()
    positions = torch.arange(-WIN//2,WIN//2)
    coefficient = torch.from_numpy(signal.firwin(129, 1350, fs=RATE).astype(np.float32))[None,None,:].repeat(2,1,1)
    sample_stride = 8
    padded_frames = base.shape[-1] // sample_stride
    variables = torch.nn.Parameter(torch.zeros((1,2,padded_frames)))
    exact_windows = np.union1d(full_centers(0,14.4), full_centers(7.8,2.8))

    def signal_estimate():
        low = torch.nn.functional.interpolate(variables, size=base.shape[-1], mode="linear", align_corners=False)
        low = torch.nn.functional.conv1d(low, coefficient, padding=64, groups=2)[0]
        return base + low* .06

    def powers(samples, address, guard):
        f = torch.fft.rfft(samples[:,address] * guard, n=FFT_SIZE)
        power = (f.abs().square().sum(dim=0).T.contiguous()) * factor
        return 10*torch.sparse.mm(filters,power).T.clamp_min(1e-12).log10()

    batches = []
    with torch.no_grad():
        for frames, strength in ((exact_windows,1.), (np.arange(72,len(target),652),.24)):
            for centers in np.array_split(frames,(len(frames)+160)//161):
                coords = torch.from_numpy(centers)[:,None] + positions[None,:]
                address = coords.clamp(0,len(target)-1)
                guard = (coords==address) * win
                levels = powers(real, address, guard)
                q = ((levels+84)/QUANTUM).round().clamp(0,255)
                band = q*QUANTUM-84
                low = band - QUANTUM*.5
                high = band + QUANTUM*.5
                low += (.6*(levels-low).clamp_min(0)).clamp_max(.032)
                high -= (.6*(high-levels).clamp_min(0)).clamp_max(.032)
                if strength < 1:
                    low = levels-.63
                    high = levels+.63
                low[q==0] = -200
                high[q==255] = 10
                weights = torch.where(q==0, .3, 1.) * strength
                batches.append((address,guard,low,high,weights))

    solver = torch.optim.LBFGS([variables], lr=1, max_iter=10, history_size=16, line_search_fn="strong_wolfe",
                             tolerance_grad=1e-12, tolerance_change=1e-14)
    count = sum(item[2].numel() for item in batches)

    def closure():
        solver.zero_grad()
        total = torch.zeros(())
        for address, guard, low, high, weight in batches:
            estimate = powers(signal_estimate(),address,guard)
            error = estimate - torch.minimum(high,torch.maximum(low,estimate))
            cost = (weight*error.square()).sum() / count
            cost.backward()
            total += cost.detach()
        return total

    for i in range(10,args.steps+1,10):
        cost = solver.step(closure)
        print(i,float(cost),flush=True)
        if i%30==0 or i==args.steps:
            out = signal_estimate().detach().numpy().T
            raw = WORK / f"low-fit-{i}.float.wav"
            soundfile.write(raw,out,RATE,subtype="FLOAT")
            lufs = integrated(raw)
            gain = 1 if abs(lufs + 19) <= .08 else 10**((-19-lufs)/20)
            soundfile.write(WORK / f"low-fit-{i}.wav",out*gain,RATE,subtype="PCM_24")


if __name__ == "__main__":
    main()
