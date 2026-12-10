# Drift Completion Plan (One-Shot, One-Prompt)

## Goal: 100% Operational Drift
Operational means:
- Full JSON schema compliance with versioning.
- Full mini-notation coverage (Tidal-style) with deterministic AST and evaluation.
- Core + control pattern functions required by reference examples and validation suite.
- Chord/scale dictionaries for notation.
- Stable scheduler + OSC output (SuperDirt `/dirt/play`) with observability.
- Exhaustive tests: parser AST snapshots + event-trace snapshots + function unit tests.
- Performance targets met (100+ events/sec, <5ms loop lag).

## Plan Overview (ordered, do not skip)

### 0) Lock Rules + Sources
- Confirm behavior-only Strudel reading policy (no copying).
- Use TidalCycles as primary behavioral reference.
- Keep references local: `packages/drift-legacy/reference-tidal`, `packages/drift-legacy/reference-strudel/strudel`.
- Document any behavior decisions in `_docs/porting_notes.md`.

### 1) Inventory + Gap Map (single pass)
- Generate a function matrix mapping Tidal → Drift (exists/missing).
- Classify gaps: Core, Pattern infra, Control, Time/Arc, Parser, Chords/Scales.
- Add a prioritized backlog in `_docs/validation_checklist.md` with exact missing functions.

### 2) Pattern Infrastructure (foundation)
- Implement missing Pattern/TimeSpan/Event utilities (filtering, joins, arc helpers).
- Ensure TimeSpan intersection semantics match Tidal (no zero-width endpoint overlaps).
- Add unit tests per helper function (exact spans, values, and empty cases).

### 3) Core Pattern Ops (Core.hs parity)
- Implement missing combinators and joins (innerJoin/outerJoin/squeezeJoin, overlay, append, etc.).
- Validate join/bind order for functions like `ply`.
- Add golden tests (event traces, not just counts).

### 4) Control Patterns (Control.hs parity)
- Implement control layer functions used by reference examples (chop/striate/spin/weave).
- Ensure parameter patterns merge deterministically (pattern values override defaults).
- Add tests focused on OSC param output.

### 5) Mini-Notation Parser (ParseBP parity)
- Formalize AST nodes; add AST snapshot tests.
- Implement advanced syntax: polymeter, polyrhythm, alternation, step modifiers, Euclid.
- Confirm alignment semantics (stack/choose/feet/polymeter/slow-sequence).

### 6) Chords + Scales (Data defs)
- Port chord and scale definitions (clean-room, data-only).
- Add lookup functions and tests for common chords/scales used in examples.

### 7) Parameter Infrastructure + SuperDirt Mapping
- Finalize pF/pI/pS/pB param helpers and value coercion.
- Ensure OSC message maps correctly to SuperDirt (`/dirt/play`).
- Add integration tests for OSC output formatting.

### 8) Engine Integration
- Ensure recursive stack compilation respects context (speed/bank/mask).
- Transformations apply in correct order (stack → layer → params).
- Hot-swap patterns atomically on `/morph`.

### 9) Scheduler + Performance
- Validate hrtime-based drift correction and 100ms lookahead.
- Add perf benchmarks (coastline suite) and track event loop lag.
- Ensure no allocations in tick loop (closure avoidance).

### 10) Validation Suite
- Parser AST snapshots for canonical mini-notation examples.
- Event-trace snapshots for standard patterns (Tidal reference).
- Regression tests for known edge cases (zero-width spans, multi-cycle).

### 11) Documentation + Release
- Update README with schema versioning and usage examples.
- Record completed parity in `_docs/honest_port_status.md`.
- Ensure LICENSE headers across Drift files.

## Acceptance Criteria
- All high/medium items in `_docs/validation_checklist.md` are green.
- Coastline benchmark reproduces expected OSC trace within tolerance.
- Mini-notation accepts all reference examples in `_docs/oblique_reference_samples.md`.
- Full test suite passes without warnings.
