"""Linearize the mel-power constraints around the independently synthesized wave."""
import argparse
from pathlib import Path

import numpy as np
import soundfile
from scipy import fft, signal
from scipy.sparse.linalg import LinearOperator, lsmr

from project import BANDS, SIZE, NFFT, QUANT, filters
from resynth import WORK, FILES, RATE, integrated


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--steps", type=int, default=10)
    parser.add_argument("--input", type=Path, default=WORK / "project-88.float.wav")
    args = parser.parse_args()
    target, _ = soundfile.read(FILES / "reset-reference.wav", dtype="float32")
    candidate, _ = soundfile.read(args.input, dtype="float32")
    win = signal.windows.hann(SIZE, sym=True).astype(np.float32)
    watts = 1 / (NFFT * np.sum(win**2))
    bands = filters()
    squared_bands = bands.multiply(bands)
    adjoint = bands.T.tocsr()
    windows = lambda start, length: np.round((start + (np.arange(320)+.5)*length/320)*RATE).astype(int)
    plotted = set(windows(0,14.4)).union(windows(7.8,2.8))
    centers = np.array(sorted(plotted.union(range(137,len(target), 961))))
    projected = np.array([center in plotted for center in centers])
    locations = centers[:,None] + np.arange(SIZE)[None,:]

    def forward(wave):
        extended = np.pad(wave.T, ((0,0),(SIZE//2,SIZE//2)))
        return fft.rfft(extended[:,locations] * win, n=NFFT, axis=-1, workers=4)

    def backward(spectrum):
        spectrum[:,:, (0,-1)] *= 2
        time = (fft.irfft(spectrum, n=NFFT, axis=-1, workers=4)[:,:,:SIZE] * win) * (NFFT / 2)
        out = np.zeros((2,len(target)+SIZE), dtype=np.float32)
        for i, ix in enumerate(centers):
            out[:,ix:ix+SIZE] += time[:,i,:]
        return out[:,SIZE//2:SIZE//2+len(target)].T.copy()

    def get_power(spectrum):
        return np.maximum((bands @ (np.abs(spectrum)**2).sum(0).T), 1e-9)

    def db(power):
        return 10*np.log10(np.maximum(power * watts, 1e-12))

    goal = db(get_power(forward(target)))
    quant = ((goal+84)/QUANT).round().clip(0,255)
    
    center = quant * QUANT - 84
    tolerance = QUANT / 2
    lower = center - tolerance + np.minimum(.038, np.maximum(0, goal - (center - tolerance))*.65)
    upper = center + tolerance - np.minimum(.038, np.maximum(0, (center + tolerance) - goal)*.65)
    lower = np.where(quant == 0, -200, lower)
    upper = np.where(quant == 255, 200, upper)
    lower = np.where(projected, lower, np.clip(goal, -84, -18) - .34)
    upper = np.where(projected, upper, np.clip(goal, -84, -18) + .34)

    factors = np.where(projected, 1, .21).astype(np.float32)

    def cost(spec):
        level = db(get_power(spec))
        delta = level - np.minimum(upper, np.maximum(lower, level))
        return delta.astype(np.float32), level

    for iteration in range(1,args.steps+1):
        s = forward(candidate)
        energy = get_power(s)
        residual, level = cost(s)
        distance = ((residual**2)*factors).mean()
        exact = float(((((level+84)/QUANT).round().clip(0,255))[:,projected] == quant[:,projected]).mean())
        print(iteration, "exact", exact, "loss", float(distance), flush=True)
        eq_norm = np.sqrt(np.maximum(squared_bands @ (np.abs(s)**2).sum(0).T, 1e-6))
        row_flatten = energy / np.maximum(eq_norm, .0002)
        row_flatten /= np.median(row_flatten[:,projected])
        scale = np.sqrt(factors) * row_flatten.clip(.21, 4.)
        scale *= np.where(np.abs(residual) > 0, 1, .13)
        derivative = ((20/np.log(10)) / energy * scale).astype(np.float32)
        flat_shape = candidate.shape
        n_rows,n_cols = residual.size,candidate.size

        def mat(x):
            waves = x.astype(np.float32).reshape(flat_shape)
            change = np.sum(np.real(np.conj(s) * forward(waves)), axis=0)
            return ((bands @ change.T) * derivative).ravel()

        def mat_t(y):
            bins = (adjoint @ (y.astype(np.float32).reshape(residual.shape) * derivative)).T
            return backward(s * bins[None,:,:]).ravel()

        op = LinearOperator((n_rows,n_cols), matvec=mat, rmatvec=mat_t, dtype=np.float32)

        if iteration == 1:
            rng = np.random.default_rng(182)
            aa = rng.standard_normal(n_cols, dtype=np.float32)
            bb = rng.standard_normal(n_rows, dtype=np.float32)
            g, h = np.dot(mat(aa),bb), np.dot(aa,mat_t(bb))
            assert np.isclose(g,h,rtol=.001),(g,h)
        solved = lsmr(op, (-residual*scale).ravel(), maxiter=25, atol=0, btol=0, damp=.01)
        update = solved[0].reshape(flat_shape)
        for step in (1,.5,.25,.125):
            revised = candidate + update*step
            errors, _ = cost(forward(revised))
            revised_cost = (errors**2 * factors).mean()
            if revised_cost < distance:
                candidate = revised
                break
        if iteration % 2 == 0 or iteration == args.steps:
            temporary = WORK / f"feasible-{iteration}.float.wav"
            soundfile.write(temporary, candidate, RATE, subtype="FLOAT")
            lufs = integrated(temporary)
            gain = 10**((-19-lufs)/20)
            soundfile.write(WORK / f"feasible-{iteration}.wav", candidate * gain, RATE, subtype="PCM_24")


if __name__ == "__main__":
    main()
