# Eno Machine

Eno Machine is a research and engineering project for **agentic, generative music systems**. It centers on **Drift**, a headless pattern engine that turns structured musical notation into time‑accurate event streams and drives a DSP engine (SuperDirt today). The broader vision includes **Oblique**, an agentic composer that generates evolving musical structures without a human in the loop.

Copyright (c) 2026 Jeff Gombala. All rights reserved.

## What’s in this repo

- `packages/drift` — Drift runtime engine (GPL‑3.0): JSON/HTTP microservice that schedules patterns and emits OSC to SuperDirt.
- `packages/oblique-api` — persisted API for the current creator-facing Oblique demo.
- `packages/oblique-contracts` — shared Zod contracts used by the Oblique API and web client.
- `packages/oblique-web` — static SPA for the room-based Oblique experience.
- `packages/oblique` — placeholder package only; no new runtime code should go here.

## Architecture (high level)
```
Oblique Web → Oblique API → Drift → SuperDirt → Audio / Streaming
```

## Current Milestone

The active milestone is a **staging-ready creator-controlled room demo**:

- creators can enter a saved creator preview session
- browse and create seeded rooms
- evolve a room without live-coding
- send room messages
- generate share links
- allow lightweight audience suggestions without surrendering control

The Oblique side is persisted with libSQL. The Drift side now exposes runtime readiness and has a containerized runtime entrypoint for staging-style boot.

## Local Development

Install dependencies:

```bash
npm ci
```

Run the Oblique preview:

```bash
npm run dev:oblique:api
npm run dev:oblique:web
```

Defaults:

- web: `http://localhost:4173`
- api: `http://localhost:3001`
- persistence: `file:.data/oblique-preview.db`
- provider: `seeded`

If you want the Oblique demo to call Drift, run the Drift stack separately and set `DRIFT_API_BASE` for the API process.

Run Drift locally:

```bash
npm run dev:stack -w @eno-machine/drift
```

That requires `sclang` and SuperDirt locally.

## Validation

Repo-wide commands:

```bash
npm run build
npm run test
npm run lint
```

Current state:

- `npm run build` is green
- Oblique package lint and tests are green
- Drift still has existing lint and test debt, so staged CI reports Drift quality separately while enforcing build and Oblique quality gates now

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

See:

- [packages/drift/README.md](packages/drift/README.md)
- [packages/oblique-api/README.md](packages/oblique-api/README.md)
- [packages/oblique-web/README.md](packages/oblique-web/README.md)

---

This repository intentionally keeps private research and internal notes out of version control.
