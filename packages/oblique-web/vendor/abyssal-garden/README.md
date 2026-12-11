# Abyssal Garden (vendored for the Abyss world-bed spike)

Upstream: https://github.com/Noniv/abyssal-garden at commit a596354eff400d458bc2aeb9bdf5e0a9734b2bcf
Licence: MIT, (c) 2026 Maksymilian Dendura (see LICENSE). Keep this notice with any copy.

Files are unchanged copies of upstream `source/src/*.js` and `source/template.html`.
`scripts/build-abyss-spike.mjs` builds them the way upstream's readable build does, but swaps `audio.js` for
`src/spikes/abyss/bridge.js`, so the camera drives Obliq's world bed instead of upstream's own soundscape.
Upstream's `audio.js` is kept here for reference: `src/room/world-bed/recipes.js` (abyss) is its port.
