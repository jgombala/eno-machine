"""Private independent production probe: retain openDAW, fit only missing band energy."""
import numpy as np
import soundfile
from scipy import ndimage

from resynth import FILES, RATE, WORK, Transform, integrated, synthesize


def main():
    reference, rate = soundfile.read(FILES / "reset-reference.wav", dtype="float32")
    original, original_rate = soundfile.read(FILES / "break-grit-industrial.wav", dtype="float32")
    assert rate == original_rate == RATE and reference.shape == original.shape
    transform = Transform(len(reference), 2048, 256, 4096)
    rng = np.random.default_rng(12032)
    make_ms = lambda audio: ((audio[:,0] + audio[:,1])*.5, (audio[:,0] - audio[:,1])*.5)
    lanes = []
    for index, (ref, own) in enumerate(zip(make_ms(reference), make_ms(original))):
        own_spectrum = transform.forward(own)
        own_power = np.abs(own_spectrum)**2
        target_power = np.abs(transform.forward(ref))**2
        # Estimate the mix balance over a short time window and smooth neighboring bins.
        smooth = lambda power: ndimage.gaussian_filter(power, sigma=(1.25, 1.70))
        ratio = np.sqrt(smooth(target_power) / np.maximum(smooth(own_power), 1e-10))
        attenuation = np.minimum(1., np.maximum(.045, ratio * .8))
        base = transform.inverse(own_spectrum * attenuation)
        available = smooth(np.abs(transform.forward(base))**2)
        residual_power = np.maximum(smooth(target_power) - available, 1e-10)
        seed = rng.standard_normal(len(ref), dtype=np.float32) * .1
        residual = synthesize(transform, np.sqrt(residual_power), seed, 100, f"residual-{index}")
        lanes.append(base + residual)
    mid, side = lanes
    audio = np.column_stack([mid + side, mid - side])
    raw = WORK / "density-bus.float.wav"
    output = WORK / "density-bus.wav"
    soundfile.write(raw, audio, RATE, subtype="FLOAT")
    gain = 10 ** ((-19 - integrated(raw))/20)
    assert np.max(abs(audio * gain)) < 1
    soundfile.write(output, audio * gain, RATE, subtype="PCM_24")


if __name__ == "__main__":
    main()
