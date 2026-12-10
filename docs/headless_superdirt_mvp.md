# Headless SuperDirt MVP

Goal: Run SuperDirt without any GUI, accept OSC from Drift, and produce audio that can be streamed.

## 1) Prereqs
- SuperCollider installed (includes `sclang` and `scsynth`).
- SuperDirt quark installed.
- Sample packs on disk (e.g. Dirt samples, uzu-drumkit, pad).

Quick install (macOS example):
```bash
brew install supercollider
```

## 2) Headless SuperDirt script
Use the bundled script in `packages/drift-legacy/scripts/superdirt_headless.scd` or create your own:
```supercollider
// Headless SuperDirt bootstrap
s.options.numOutputBusChannels = 2;
s.options.numInputBusChannels = 2;
s.options.memSize = 8192 * 16;
s.options.maxNodes = 1024 * 8;
s.options.sampleRate = 48000; // optional

// Boot server
s.waitForBoot({
  // Initialize SuperDirt
  ~dirt = SuperDirt(2, s);

  // Load samples (adjust paths)
  ~dirt.loadSoundFiles; // default SuperDirt sample path
  ~dirt.loadSoundFilesFrom("/absolute/path/to/uzu-drumkit");
  ~dirt.loadSoundFilesFrom("/absolute/path/to/pad");

  // Start OSC listener (Drift default)
  ~dirt.start(57120, 0!12);

  // Optional: log incoming OSC
  ~dirt.receiveAction = { |msg| msg.postln };

  "SuperDirt headless ready".postln;
});
```

## 3) Start headless SuperDirt
Run `sclang` in a terminal (no SCIDE):
```bash
sclang /path/to/superdirt_headless.scd
```

If you want `scsynth` on a separate host, start it there and set `s.options.serverApp` + `s.options.addr` accordingly.

### Dev convenience (Drift repo)
```bash
cd packages/drift-legacy
npm run superdirt:dev
```

Optional env vars:
- `DIRT_OSC_PORT=57120`
- `DIRT_CONTROL_PORT=57130`
- `DIRT_SAMPLE_PATHS=/abs/path/uzu-drumkit:/abs/path/pad`
- `OSC_CONTROL_PORT=57130` (Drift control OSC)
- `SAMPLE_CACHE_DIR=/abs/path/drift-sample-cache`

Note: the headless script receives these values via command-line args passed by
`scripts/start-superdirt.sh`, not directly via `getenv`.

You can also create `packages/drift-legacy/.env` (ignored by git). Copy from:
- `packages/drift-legacy/.env.example`

## 4) Run Drift and send OSC
From `packages/drift-legacy`:
```bash
npm run build
node dist/index.js
```

Then POST a config to `/morph` or use a quick OSC smoke test:
```bash
node -e "const {OSCClient}=require('./packages/drift-legacy/dist/osc-client.js'); const client=new OSCClient({host:'127.0.0.1',port:57120},{info:()=>{},error:console.error}); client.play({s:'bd',gain:1,orbit:0,cps:1,cycle:0,delta:0.25}); setTimeout(()=>client.close(),100);"
```

## 5) Audio capture (streaming)
SuperDirt outputs audio via `scsynth`. To stream:
- On macOS: use a virtual audio device (e.g., BlackHole) and capture with ffmpeg.
- On Linux: use JACK or ALSA loopback.

Example (ffmpeg + ALSA loopback):
```bash
ffmpeg -f alsa -i hw:Loopback,1,0 -c:a aac -b:a 192k -f hls \
  -hls_time 2 -hls_list_size 6 -hls_flags delete_segments \
  /var/www/stream/eno.m3u8
```

## 6) MVP checklist
- `sclang` runs headless and prints "SuperDirt headless ready".
- Drift sends OSC and SuperDirt logs incoming messages.
- You hear audio on the host (or see audio levels on the capture device).
- HLS stream plays in a browser/mobile client.

## Notes
- Sample loading is handled by SuperDirt (not Drift).
- Drift controls `s`, `n`, `bank`, and effect params; SuperDirt maps them to samples/effects.
- Drift can request new sample directories via `POST /crate` with `{ paths, bankPrefix }`, which sends `/dirt/load` over the OSC control port and verifies the bank.
- Drift can also `POST /crate` with `{ repo, ref?, subdir?, bankPrefix }` to clone/pull a repo into the sample cache and hot-load it.
- Drift can auto-load a GM sample pack on `/morph` when `gmPack` is present in the configuration. This keeps GM instruments available without manual `/crate` calls.
