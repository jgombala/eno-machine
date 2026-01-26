# AGENTS.md — Eno Machine (Oblique & Drift)

## Scope & Architecture
- System is a 3-part pipeline: Oblique (AI brain) -> Drift (engine) -> SuperDirt (audio).
- Drift is a strict microservice: HTTP in, OSC out. It must never be imported as a library by Oblique (GPL firewall).
- Oblique is proprietary, Drift is GPL-3.0 (standalone, Dockerized). SuperDirt is a black box (configure only).

## GPL Firewall & Licensing
- Never mix Drift code into Oblique; only communicate via HTTP/JSON.
- Drift is a clean-room port of TidalCycles concepts.
  - OK to study TidalCycles (GPL-3.0 compatible).
  - Do not use Strudel source (AGPL).
  - Implement original TypeScript; do not copy code.
- All Drift files require GPL-3.0 headers with Tidal attribution when concepts are borrowed.

## Drift Functional Requirements (Core)
- Recursive interpreter walks a JSON tree (stack/stack/layer), passes context: { speed, bank, mask }.
- Scheduler must use process.hrtime.bigint(); implement drift correction; lookahead 100ms.
- Parser supports: sequence, rest ~, subdivision [ ], alternation < >, speed *, elongation @.
- Microservice:
  - POST /morph validates JSON via Zod and hot-swaps patterns atomically.
  - GET /health returns 200 + uptime.

## Drift Non-Functional Requirements
- Performance: 100+ events/sec without >5ms event loop lag.
- GC discipline: no new closures inside the tick loop.

## Oblique Agent System
- Roles: Director -> Librarian (RAG) -> Composer -> Critic.
- RAG first: use curated strategies; avoid zero-shot math.
- Structured outputs only; Zod-validated schemas.
- Critic must validate JSON and loop if score < 0.8.

## Testing & Validation
- Drift is TDD-first; write tests before implementation.
- No manual testing: automate OSC validation.
- Tests must verify exact event counts/times/values (no >=).

## Observability
- Structured JSON logs (Winston/Pino) with channel_id + morph_id.
- Prometheus metrics for critical paths.
- /health must respond in <2s.

## Data & Deployment Conventions
- PostgreSQL + pgvector; JSONB for configs; UUIDs; created_at/updated_at.
- Dockerized services; no hardcoded credentials.
- Graceful SIGTERM shutdown.

## References (authoritative)
- _docs/developer_requirements_specs.md
- _docs/development_rules.md
- _docs/architecture_implementation_guide.md
- _docs/validation_checklist.md
- _docs/oblique_reference_samples.md
- _docs/porting_notes.md
- _docs/strudel_policy.md

## Documentation Rule
- Project docs live in _docs/.
- AGENTS.md is the only root-level guidance file.
- All updates, writes, and deletes are restricted to /Users/jeff/Developer/eno-machine and its subdirectories.
