# World bed spike (Abyss, Dec 11 2026)

A **world bed** is the ambient layer under a room's music: water, wind, traffic, hum, sparse calls. It is a sound
source inside Drift, shaped by four bounded world signals (`depth`, `speed`, `density`, `light`, each 0..1).

- Code: `packages/oblique-web/src/room/world-bed/` (`world-bed.js` synth, `recipes.js` worlds, `world-bed-worklet.js`).
- Recipes: `abyss` (port of Abyssal Garden's `audio.js`, MIT, within about 3 dB per band of the original),
  `desert`, `neon-city`, `broken-gravity`. A new world's sound is a new recipe object; no new DSP.
- Demo: `npm run build:abyss-spike` in `packages/oblique-web` writes `src/spikes/abyss/index.html`: Abyssal Garden's
  WebGPU scene (vendored in `vendor/abyssal-garden`, MIT) with its camera driving the bed. N switches recipe.
- Offline renders: `node scripts/render-world-bed.mjs <outDir> 60` (scripted camera: shallow, dive, fast swim, stop).
- Tests: `node --test test/world-bed.test.js`.

## How it fits Drift

- Drift stays the conductor. The bed takes Drift's bpm and key (root + scale): pitched events use the room's key,
  and events marked `quantize` land on Drift's 16th grid. All randomness is seeded, like Drift's `draw()`.
- The worklet has the same shape as `obliq-texture`: input passes through, the bed is added, it starts at Drift's
  start frame. Next step is to add it to `createRoomAudio` behind a room-config `bed: { recipe }`.
- World signals are the same loop DESIGN.md already describes (Lumen sends light and motion back as bounded
  modulation), widened from pixel readings to camera state.
- Shared timeline rule: if every guest flies their own camera, their beds differ. For the shared mix, drive the
  bed from the room's camera (autopilot path or the host's view). A guest's own swim can still move a local-only
  layer (the rush), which never feeds the composition.
