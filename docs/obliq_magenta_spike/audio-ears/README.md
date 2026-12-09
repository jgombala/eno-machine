# Local audio comparison for Obliq

This tool decodes the first audio stream of each WAV or video, measures its
full mix, and draws aligned-length spectrograms with fixed axes and a common
color scale. The display applies one gain adjustment to bring each source's
integrated loudness to −16 LUFS. The input files stay intact. The JSON keeps
source measurements alongside the display comparisons, including a low-band
pulse estimate, mid-band levels, loudness, short-window dynamics and stereo
width.

When given the existing Magenta RT 2 resource directory it also sends the
actual PCM excerpts through MusicCoCa's audio encoder and scores cosine
similarity against the reference recording and a small list of text probes.
These are model estimates of similarity. They can support questions like
whether a new mix moved closer to a particular reference. The current chat
still needs an audio-capable client and model for direct waveform listening.
A short WAV test through the current session returned an audio-input
unsupported result.
[MusicCoCa model details](https://huggingface.co/google/magenta-realtime-2)

## Red Desert Relay

The chart compares seconds 12–20 of the level-matched, 120 BPM Open303 and
Cubed renders with the first eight seconds of Anton Greedin's *2 AM metro
acid*. The grid marks time within each excerpt. All three use identical
frequency and display gain rules.

Comparison chart ([private artifact](../../obliq_backup_and_cache.md#media-backup), `relay-comparison.png`) · Measured results ([private artifact](../../obliq_backup_and_cache.md#media-backup), `relay-comparison.json`) · [Greedin reference](https://www.instagram.com/reel/DdMYmpMOP0U/)

| Full render | Open303 | Cubed |
| --- | ---: | ---: |
| Integrated loudness | −16.0 LUFS | −16.0 LUFS |
| Loudness range | 2.8 LU | 1.2 LU |
| Stereo side energy relative to mid | −20.9 dB | −23.5 dB |
| 500–2,000 Hz mid-channel RMS | −25.6 dBFS | −28.5 dBFS |
| 2,000–8,000 Hz mid-channel RMS | −31.9 dBFS | −36.6 dBFS |

The image shows repeating low pulses, descending bright harmonic bands around
the Open303 notes, and fewer highs in the Cubed render. On the compared
excerpts, MusicCoCa similarity with Greedin's reference was **0.600 for
Open303** and **0.449 for Cubed**. An additional spot check at every 4-second
offset from 0–24 seconds held the same ranking with both *2 AM metro acid*
and *12 AM intercom acid*. The comparison covers these particular mixes and
arrangements. The audio optimizer still needs the producer's ear to evaluate
taste and usefulness. [Open303 and Cubed fixture](../cubed/README.md) · [Second Greedin reference](https://www.instagram.com/reel/DdrDo4_ulkx/)

### Greedin and Dusso as separate references

The expanded chart compares the same two bounces with the first eight seconds of
Greedin's *2 AM metro acid*, and Dusso Labs' *Telemetry* and *Wobbles*. The measured
120 BPM pulse already lines up with Greedin. His excerpt has about 3.4 dB more
energy from 2–8 kHz than the Open303 excerpt after level matching. *Wobbles* has
almost 8 dB more stereo side energy relative to mid than Open303. *Telemetry* is
heavily weighted toward 30–90 Hz in this excerpt. Treat these as different
references for the mix. Use Greedin to judge the steady pulse and acid articulation.
Use Dusso to judge width, texture movement, and the rhythm around the core groove.

MusicCoCa favors Open303 over Cubed against Greedin's excerpt. The ranking flips
against *Telemetry*. The embeddings take mono input. The separate stereo measurements
capture width, and an audition is still needed to evaluate arrangement and energy.
Expanded chart ([private artifact](../../obliq_backup_and_cache.md#media-backup), `relay-dual-reference.png`) · Measured results ([private artifact](../../obliq_backup_and_cache.md#media-backup), `relay-dual-reference.json`) · [MusicCoCa inputs](https://huggingface.co/google/magenta-realtime-2)

## Run it

Use Python with NumPy and SciPy, and FFmpeg with the `drawtext` filter. Omit
`--musiccoca` for measurement and spectrograms without any model. The example
below uses the checkout's existing Magenta environment and cached weights.
It has no call to download models or send audio to a remote service.

```sh
.cache/obliq-magenta/venv/bin/python docs/obliq_magenta_spike/audio-ears/compare.py \
  --clip "A  Open303" _docs/obliq_magenta_spike/cubed/A_open303.wav 12 \
  --clip "B  openDAW Cubed" _docs/obliq_magenta_spike/cubed/B_cubed.wav 12 \
  --clip "Reference  Greedin 2 AM metro acid" .cache/relay-references/DdMYmpMOP0U.mp4 0 \
  --window 8 \
  --musiccoca .cache/obliq-magenta/home/magenta-rt-v2/resources/musiccoca \
  --output _docs/obliq_magenta_spike/audio-ears/relay-comparison
```

## Tool routes

| Route | Where it helps |
| --- | --- |
| **Current local comparison** | Accepts real production renders or local references. Measures the mix and compares music embeddings using what is already installed. |
| **Claud-Ear** | Broader MCP analysis using CLAP and librosa with optional stem separation and transcription. Consider its model and hardware footprint for the tasks we want to add. [Project documentation](https://github.com/Null-Phnix/claud-ear) |
| **earshot** | Local text-to-audio and audio-to-audio feature checks with CLAP and AST, plus sound effects tooling. Its optional listening add-on downloads about 1.1 GB of weights. [Project documentation](https://github.com/Leonxlnx/earshot#listen) |
| **Ears skill** | Adds playback capture and spectrograms when there is no render file handy. Its author tested the loopback workflow on Windows. [Ears skill](https://www.agensi.io/skills/ears-let-ai-agents-actually-listen-to-audio) |
| **Logician** | Can bounce and inspect Logic Pro projects. The task here uses openDAW. Logician's own listening check distinguishes audio transport support in the client from audio understanding in the model. [Project documentation](https://github.com/BanneBanning/logician-mcp) |

For repeatable Obliq evaluation, bounce the same bar range from a reference
and candidate, compare at matched loudness, and show the relevant timing and
tone changes to the author. Wrap the comparison in a local MCP only if a
separate client needs to call it. For direct listening in a later setup, test
a client and model with a known fixture that contains unmistakable timing
and pitch changes before asking it for mix judgment.
