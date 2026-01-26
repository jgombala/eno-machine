# Eno Machine

Eno Machine is a research and engineering project for **agentic, generative music systems**. It centers on **Drift**, a headless pattern engine that turns structured musical notation into time‑accurate event streams and drives a DSP engine (SuperDirt today). The broader vision includes **Oblique**, an agentic composer that generates evolving musical structures without a human in the loop.

Copyright (c) 2026 Jeff Gombala. All rights reserved.

## What’s in this repo
- `packages/drift` — Drift engine (GPL‑3.0): JSON/HTTP microservice that schedules patterns and emits OSC to SuperDirt.

## Architecture (high level)
```
Oblique (composer) → Drift (scheduler) → DSP engine (SuperDirt) → Audio → Streaming
```

## Licensing & attribution
- **Repository license split:** All code is proprietary **except** `packages/drift`, which is GPL‑3.0.
- **Drift is GPL‑3.0**. See `packages/drift/LICENSE`.
- Drift’s design is a clean‑room port informed by **TidalCycles** (GPL‑3.0). Tidal is a behavioral reference for pattern semantics. When Tidal‑derived concepts are implemented, Drift files include GPL headers and attribution.
- **Strudel (AGPL‑3.0)** is used strictly for behavioral inspiration and testing comparisons. We do **not** copy Strudel source.

## Third‑party references
- **TidalCycles** — https://codeberg.org/uzu/tidal
- **SuperDirt / SuperCollider** — https://github.com/musikinformatik/SuperDirt
- **Strudel** — https://codeberg.org/uzu/strudel

## Development
See `packages/drift/README.md` for Drift usage, API endpoints, and local setup.

---

This repository intentionally keeps private research and internal notes out of version control.
