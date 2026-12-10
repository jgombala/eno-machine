# Eno Machine

Eno Machine is the repository for **Obliq**, a web app of generative audiovisual rooms. Each room runs on **Drift**, Obliq's music engine, which composes, plays and mixes the room in every guest's browser. The original Drift runtime, a headless pattern engine that drove SuperDirt, is kept as `packages/drift-legacy`.

Copyright (c) 2026 Jeff Gombala. All rights reserved.

## What’s in this repo
- `packages/drift` — Drift, Obliq's music engine (proprietary): a Rust crate compiled to WASM that composes, plays and mixes each room in the browser.
- `packages/oblique-web`, `packages/oblique-api`, `packages/oblique-contracts` — the Obliq app, API and shared contracts.
- `packages/drift-legacy` — the legacy Drift runtime (GPL‑3.0), set aside: a JSON/HTTP microservice that schedules patterns and emits OSC to SuperDirt.

## Architecture (high level)
```
Prompt → intent router → room coordinator → Drift (sound) + Lumen (picture) in each browser → speakers, screen, stream
```

## Licensing & attribution
- **Repository license split:** All code is proprietary **except** `packages/drift-legacy`, which is GPL‑3.0.
- **The legacy Drift runtime is GPL‑3.0**. See `packages/drift-legacy/LICENSE`. The new Drift engine in `packages/drift` is not GPL.
- The legacy runtime’s design is a clean‑room port informed by **TidalCycles** (GPL‑3.0). Tidal is a behavioral reference for pattern semantics. When Tidal‑derived concepts are implemented, its files include GPL headers and attribution.
- **Strudel (AGPL‑3.0)** is used strictly for behavioral inspiration and testing comparisons. We do **not** copy Strudel source.

## Third‑party references
- **TidalCycles** — https://codeberg.org/uzu/tidal
- **SuperDirt / SuperCollider** — https://github.com/musikinformatik/SuperDirt
- **Strudel** — https://codeberg.org/uzu/strudel

## Development
See `packages/drift-legacy/README.md` for legacy Drift usage, API endpoints, and local setup.

---

This repository intentionally keeps private research and internal notes out of version control.
