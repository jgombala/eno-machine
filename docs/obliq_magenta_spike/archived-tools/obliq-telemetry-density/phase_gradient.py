"""Initialize independent phases from time/frequency gradients of magnitude only."""
import heapq

import numpy as np
import soundfile
from numba import njit

from resynth import FILES, RATE, WORK, Transform, integrated, synthesize


@njit(cache=True)
def integrate_phase(magnitude, time_phase, frequency_phase, seeded_phase):
    rows, cols = magnitude.shape
    active = magnitude > magnitude.max() * 1e-4
    seen = np.zeros(magnitude.shape, np.bool_)
    phase = seeded_phase.copy()
    order = np.argsort(-magnitude.ravel())
    wavefront = [(-np.float32(0.), np.int64(-1), np.int64(-1))]
    wavefront.pop()
    for order_index in order:
        row, col = order_index // cols, order_index % cols
        if seen[row, col] or not active[row, col]:
            continue
        seen[row, col] = True
        heapq.heappush(wavefront, (-magnitude[row,col], row, col))
        while wavefront:
            _, row, col = heapq.heappop(wavefront)
            for delta_row, delta_col in ((-1,0),(1,0),(0,-1),(0,1)):
                r, c = row + delta_row, col + delta_col
                if r < 0 or r >= rows or c < 0 or c >= cols or seen[r,c] or not active[r,c]:
                    continue
                phase[r,c] = phase[row,col] + .5 * (delta_row*(time_phase[row,col] + time_phase[r,c])
                                                    + delta_col*(frequency_phase[row,col] + frequency_phase[r,c]))
                seen[r,c] = True
                heapq.heappush(wavefront, (-magnitude[r,c], r, c))
    return phase


def main():
    audio, rate = soundfile.read(FILES/"reset-reference.wav", dtype="float32")
    assert rate == RATE
    width = 2048
    hop = 128
    nfft = 2048
    sigma = width/7
    t = Transform(len(audio), width, hop, nfft)
    t.win = np.exp(-.5*((np.arange(width)-width//2)/sigma)**2).astype(np.float32)
    normalization = np.zeros(t.padded, dtype=np.float32)
    for i in range(t.count):
        normalization[i*hop:i*hop+width] += t.win**2
    t.incidence = normalization[width//2:width//2+len(audio)]
    rng = np.random.default_rng(420429)
    lanes = []
    for index, signal in enumerate((audio.mean(axis=1),(audio[:,0]-audio[:,1])*.5)):
        magnitude = np.abs(t.forward(signal))
        dtime, dfreq = np.gradient(np.log(magnitude.clip(1e-5)))
        delta_omega = 2*np.pi/nfft
        time_phase = (np.arange(magnitude.shape[1])*delta_omega*hop + dfreq*(hop/(sigma*sigma*delta_omega))).astype(np.float32)
        frequency_phase = (-sigma*sigma*delta_omega/hop*dtime).astype(np.float32)
        seed = rng.uniform(-np.pi, np.pi, size=magnitude.shape).astype(np.float32)
        phase = integrate_phase(magnitude, time_phase, frequency_phase, seed)
        shift = np.exp(-1j*np.arange(magnitude.shape[1])*delta_omega*(width//2)).astype(np.complex64)
        initial = t.inverse(magnitude * np.exp(1j*phase) * shift)
        lane = synthesize(t, magnitude, initial, 135, f"phase-gradient-{index}")
        lanes.append(lane)
    result = np.column_stack([lanes[0]+lanes[1], lanes[0]-lanes[1]])
    raw = WORK / "phase-gradient.float.wav"
    soundfile.write(raw, result, rate, subtype="FLOAT")
    loudness = integrated(raw)
    soundfile.write(WORK/"phase-gradient.wav",result*10**((-19-loudness)/20),rate,subtype="PCM_24")


if __name__ == "__main__":
    main()
