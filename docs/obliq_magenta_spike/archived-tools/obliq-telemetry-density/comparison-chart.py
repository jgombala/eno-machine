from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

work = Path(__file__).parent
font = "/System/Library/Fonts/Supplemental/Arial.ttf"
bold = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
pale, muted, gold = "#f1efe6", "#abbcc3", "#f4bd82"
palette = [[16, 27, 36], [36, 98, 118], [82, 169, 156], [231, 161, 101], [255, 240, 196]]
power = np.arange(256)
lut = np.stack([np.interp(power, np.linspace(0, 255, len(palette)), values) for values in np.array(palette).T], axis=1).round().astype("uint8")

def mel(hz):
    return 2595 * np.log10(1 + hz / 700)

def hz(mel_value):
    return 700 * (10 ** (mel_value / 2595) - 1)

def raster(src, window, mode):
    return np.fromfile(work / f"reset-{src}-{window}-{mode}.raw", dtype=np.uint8).reshape(180, 320)

def pos(freq):
    return (mel(16000) - mel(freq)) / (mel(16000) - mel(32))

canvas = Image.new("RGB", (1330, 795), "#101920")
draw = ImageDraw.Draw(canvas)

def label(x, y, s, size, fill=pale, *, strong=False, anchor=None):
    draw.text((x, y), s, font=ImageFont.truetype(bold if strong else font, size),
              fill=fill, anchor=anchor)

label(36, 24, "Telemetry  /  spectral reconstruction", 32, strong=True)
label(38, 71, "Full excerpt   •   99.92% pixel match   •   Level-matched at −19 LUFS", 17, muted)
xs = (82, 720)
width, height = 576, 228
names = (("reference", "Telemetry · original"), ("industrial", "openDAW · spectral reconstruction"))
spans = (("full", 0, 14.4, 141, (0, 2, 4, 6, 8, 10, 12, 14)),
         ("break", 7.8, 10.6, 458, (8, 8.5, 9, 9.5, 10, 10.5)))
for window, start, end, y, ticks in spans:
    if window == "break":
        label(37, y - 53, "Around the break   •   99.36% pixel match", 21, strong=True)
    for x, (src, title) in zip(xs, names):
        if window == "full":
            label(x, y - 27, title, 20, strong=True)
        data = raster(src, window, "mel")
        img = Image.fromarray(lut[data]).resize((width, height), Image.Resampling.NEAREST)
        canvas.paste(img, (x, y))
        for f in (32, 250, 1000, 2000, 4000, 8000, 16000):
            yy = y + round(pos(f) * (height - 1))
            draw.line((x - 4, yy, x, yy), fill=muted)
            label(x - 9, yy + 1, f"{f/1000:g}k" if f >= 1000 else str(f), 12, muted, anchor="rm")
        for tick in ticks:
            xx = x + round((tick - start) / (end - start) * width)
            draw.line((xx, y + height, xx, y + height + 4), fill=muted)
            label(xx, y + height + 10, f"{tick:g}s", 13, muted, anchor="mt")
        if window == "break":
            for time in (9.16, 9.54):
                xx = x + round((time - start) / (end - start) * width)
                for yy in range(y, y + height, 12):
                    draw.line((xx, yy, xx, min(yy + 4, y + height)), fill="#e0dfd3")

scale = Image.fromarray(lut.reshape(1, 256, 3)).resize((256, 11))
canvas.paste(scale, (967, 744))
label(959, 749, "−84", 13, muted, anchor="rm")
label(1231, 749, "−18 dBFS", 13, muted, anchor="lm")
label(39, 744, "Dashed markers enclose 9.16–9.54 s in both excerpts.", 15, muted)
out = Path(".cache/obliq-telemetry-density/telemetry-spectrum-match.png")
canvas.save(out, optimize=True)
print(out)

def pixel_pair(window, mode, region, frequencies):
    x0, x1 = (0, 14.4) if window == "full" else (7.8, 10.6)
    times = x0 + (x1 - x0) * (np.arange(320) + .5) / 320
    fraction = (np.arange(180) + .5) / 180
    freq = hz(mel(16000) - fraction * (mel(16000) - mel(32))) if mode == "mel" else 16000 * (32/16000)**fraction
    series = []
    selection = np.ix_((freq >= frequencies[0]) & (freq <= frequencies[1]),
                       (times >= region[0]) & (times < region[1]))
    for src, _ in names:
        series.append(raster(src, window, mode)[selection].astype(float) * (66 / 255) - 84)
    return series

for window, region in (("full", (0,14.4)), ("break", (8.1,9.16)), ("break", (9.16,9.54)), ("break", (9.54,10.5))):
    for band in ((32,120),(150,1200),(1200,3800),(4000,8000),(8000,16000)):
        a,b = pixel_pair(window,"mel",region,band)
        valid = np.maximum(a,b) > -70
        d = (a-b)[valid]
        print(region, band, "median A/B", np.round([np.median(a),np.median(b)],1), "coverage >-68", np.round([np.mean(a > -68),np.mean(b > -68)],2), "active A/B stronger by 6", np.round([np.mean(d > 6),np.mean(d < -6)],2))
