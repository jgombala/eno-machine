# Drift - Pattern Runtime Engine

**License:** GPL-3.0  
**Part of:** Eno Machine

Drift is a pattern runtime engine informed by [TidalCycles](https://codeberg.org/uzu/tidal) (GPL-3.0). It accepts JSON configurations via HTTP and generates OSC messages for SuperDirt.

## Attribution

This implementation studies and references algorithms from TidalCycles:
- **TidalCycles:** (c) Alex McLean and contributors, GPL-3.0
- **Source:** https://codeberg.org/uzu/tidal
- **Approach:** Original TypeScript implementation informed by Tidal's mathematical concepts
- **Drift Copyright:** (c) 2026 Jeff Gombala and contributors

Drift is an isolated microservice (separate repository) that maintains GPL-3.0 licensing while enabling proprietary applications to use it via HTTP/JSON communication.

For formal attribution and provenance, see `NOTICE` in this directory.

## Features

- ✅ Basic pattern primitives (sequence, slow, fast, late, early)
- ✅ Self-correcting high-resolution clock
- ✅ OSC communication with SuperDirt
- ✅ Mini-notation parser (MVP: "0 1 2 ~")
- ✅ HTTP API with Zod validation
- ✅ Structured logging with Pino
- ✅ Hot-swappable configurations (no audio interruption)

## Installation

```bash
npm install
```

## Development

```bash
# Run in development mode with hot reload
npm run dev

# Run Drift + headless SuperDirt together
npm run dev:stack

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Build for production
npm run build

# Start production server
npm start
```

`npm run dev:stack` requires `sclang` and SuperDirt on the machine.

## Environment Variables

```bash
PORT=3000              # HTTP server port
CPS=1.0                # Cycles per second (default BPM)
OSC_HOST=127.0.0.1     # SuperDirt host
OSC_PORT=57120         # SuperDirt OSC port
OSC_CONTROL_PORT=57130 # SuperDirt control port for synth/sample info and hush
SAMPLE_CACHE_DIR=.sample-cache
DIRT_OSC_PORT=57120
DIRT_CONTROL_PORT=57130
DIRT_SAMPLE_PATHS=
LOG_LEVEL=info         # Log level (debug, info, warn, error)
NODE_ENV=development   # Environment (development, production)
```

## Runtime Modes and Health

Drift now separates simple process health from real runtime readiness.

### GET /pulse

Basic process health and server status.

### GET /ready

Returns structured runtime readiness:

```json
{
  "api": "ready",
  "superdirt": "ready",
  "osc": "ready",
  "samples": "ready",
  "runtimeMode": "full_runtime"
}
```

`runtimeMode` values:

- `api_only` — the Node API is up, but SuperDirt or sample/runtime readiness is incomplete
- `full_runtime` — Drift can accept `/morph` and `/hush`

`POST /morph` and `POST /hush` reject with `503` while Drift is only `api_only`.

## API Endpoints

### POST /morph

Load a new pattern configuration.

**Request Body:**
```json
{
  "meta": {
    "version": "1.0",
    "title": "My Pattern",
    "cps": 1.5
  },
  "root": {
    "type": "stack",
    "children": [
      {
        "type": "layer",
        "instrument": "bd",
        "source": {
          "type": "pattern",
          "pattern": "0 ~ 0 ~"
        }
      }
    ]
  }
}
```

**Response:**
```json
{
  "status": "success",
  "message": "Configuration loaded"
}
```

#### GM Support (gmMap + gmPack)

To keep GM instruments always available, Drift can auto-load a GM sample pack and apply explicit GM mappings.

```json
{
  "meta": { "version": "1.0", "title": "GM Example" },
  "gmMap": {
    "gm_acoustic_bass": "gm_acoustic_bass",
    "gm_epiano1": "gm_epiano1"
  },
  "gmPack": {
    "repo": "https://github.com/your-org/drift-gm-pack",
    "bankPrefix": "gm_",
    "subdir": "banks"
  },
  "root": {
    "type": "layer",
    "instrument": "gm_acoustic_bass",
    "source": { "type": "sequence", "pattern": "0" }
  }
}
```

Notes:
- `gmMap` is **explicit**; no fallback is applied unless a mapping exists.
- `gmPack` must include **either** `repo` **or** `paths` plus `bankPrefix`.

### GET /morph

Return the currently loaded configuration.

**Response:**
```json
{
  "status": "ok",
  "config": { "...": "current config" }
}
```

### PATCH /morph

Patch the current configuration.

**Modes:**
- `merge` (default): deep-merge objects, arrays replace.
- `append`: append `root.children` to the current root.

**Request Body (append mode):**
```json
{
  "mode": "append",
  "root": {
    "children": [
      {
        "type": "layer",
        "instrument": "sd",
        "source": { "type": "sequence", "pattern": "~ 0 ~ 0" }
      }
    ]
  }
}
```

**Response:**
```json
{
  "status": "success",
  "mode": "append"
}
```

### POST /hush

Stop all patterns immediately.

**Response:**
```json
{
  "status": "success",
  "message": "All patterns stopped"
}
```

Returns `503` if the full runtime is not ready.

### GET /crate/synths

List SuperDirt synthdefs.

**Response:**
```json
{
  "status": "ok",
  "synths": ["superpiano", "supersaw"]
}
```

### GET /crate/samples

List SuperDirt sample banks and metadata (raw list from SuperDirt).

**Response:**
```json
{
  "status": "ok",
  "samples": ["bd", 24, 2, 0, "sd", 32, 2, 24]
}
```

### GET /crate

Check whether the `crate` sample bank is loaded.

**Response:**
```json
{
  "status": "ok",
  "loaded": true,
  "bankPrefix": "crate_"
}
```

### POST /crate

Load samples into SuperDirt (repo or paths). A request body is required.

**Request (repo):**
```json
{
  "repo": "https://github.com/eddyflux/crate",
  "ref": "main",
  "subdir": "",
  "bankPrefix": "crate_"
}
```

**Request (paths):**
```json
{
  "paths": ["/absolute/path/to/samples"],
  "bankPrefix": "custom_"
}
```

**Response:**
```json
{
  "status": "success",
  "repo": "https://github.com/eddyflux/crate",
  "path": "/path/to/repo",
  "bankPrefix": "crate_"
}
```

### PATCH /crate

Same behavior as POST; useful for hot-loading or updating repos.

## Container Runtime

The repo now includes a container-oriented runtime entrypoint for staging-style deployment:

```bash
docker build -f packages/drift/Dockerfile .
docker compose -f packages/drift/docker-compose.runtime.yml up --build
```

The runtime entrypoint:

1. starts headless SuperDirt
2. starts Drift
3. lets `/ready` report when the runtime is actually usable

This is the current deployable baseline for a hosted Drift environment.

## Deploy Notes

Drift is not just a plain Node service. A real deploy needs:

- Node 20+
- `sclang`
- SuperDirt
- OSC connectivity between Drift and SuperDirt
- sample file access

For the current milestone, a deployment is only considered healthy when:

- `/pulse` succeeds
- `/ready` reports `runtimeMode: "full_runtime"`
- a known `/morph` call succeeds
- `/hush` succeeds

### GET /pulse

Health check endpoint.

**Response:**
```json
{
  "status": "ok",
  "uptime": 123.45,
  "currentCycle": 123.45,
  "cps": 1.0,
  "activePatterns": 3
}
```

## Testing

Run the test suite:

```bash
npm test
```

Run with coverage:

```bash
npm run test:coverage
```

## GM Pack Generator

Generate SuperDirt-ready GM sample banks from a SoundFont:

```bash
node packages/drift/scripts/build-gm-pack.mjs \
  --sf2 /path/to/FluidR3_GM.sf2 \
  --out /path/to/gm-pack/banks \
  --instruments gm_acoustic_bass,gm_epiano1,gm_piano
```

## License

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

See [LICENSE](./LICENSE) for full details.
