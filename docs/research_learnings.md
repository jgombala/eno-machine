# Research Learnings (External Repos)

## Claude Collider (jeremyruppel/claude-collider)
**Scope:** MCP server that drives SuperCollider from tool calls, plus an SC Quark for synths, FX, routing, and samples.  
**Why relevant:** Shows patterns for headless SC control and capability discovery.

**Key takeaways for Drift/Oblique:**
- **Lifecycle & state machine:** Explicit Stopped/Booting/Running states + auto-boot; avoids race conditions when launching sclang.
- **Single-line SC protocol:** All SC code is normalized to single-line with a tokenizer; reliable for stdin execution.
- **Result delimiting:** Output parsing uses a delimiter (`<<<END<<<`) to detect completion of SC execution.
- **Capability introspection:** Synth and FX registries are dynamic; suggests a future Drift “capabilities” endpoint.
- **Sample management:** Lazy loading with reloadable sample directories aligns with Drift’s sample repo loading.
- **Output routing & recording:** Demonstrates headless routing and recording paths we may want for streaming output.

**Reference:** `_docs/_research/claude-collider/README.md`, `_docs/_research/claude-collider/CLAUDE.md`

---

## TidalCycles MCP Server (Benedict/tidal-cycles-mcp-server)
**Scope:** MCP server that evaluates Tidal patterns via GHCi or file-watcher and tracks channel state/history.  
**Why relevant:** Mirrors Oblique’s control-plane needs (state, history, remote transport).

**Key takeaways for Drift/Oblique:**
- **Channel state tracking:** Keeps per-channel active pattern + start timestamp (useful for “what’s playing” APIs).
- **Pattern history:** Session history log supports audit/debug loops for agent behavior.
- **Dual transport modes:** stdio + WebSocket transport implies a clean remote control surface for Oblique.
- **Two execution modes:** File-based “watch & eval” vs direct GHCi; good tradeoff model for stability vs latency.
- **Process resilience:** GHCi lifecycle monitoring + reconnection logic is a template for supervised DSP processes.

**Reference:** `_docs/_research/tidal-cycles-mcp-server/README.md`, `_docs/_research/tidal-cycles-mcp-server/src/index.ts`, `_docs/_research/tidal-cycles-mcp-server/CONFIGURATION.md`

---

## Proposed Features & Changes

### Drift (Engine / DSP Control Plane)
- **Add capability discovery endpoint**
  - **Requirement:** Expose available synths, FX, sample banks, and active outputs.
  - **Priority:** Medium
  - **Benefit:** Oblique can reason about available sounds without hardcoding.
- **Add state + history endpoints**
  - **Requirement:** Report active layers/patterns + recent morphs.
  - **Priority:** Medium
  - **Benefit:** Enables agent feedback loops and debugging (“what’s playing”).
- **SuperDirt process supervision**
  - **Requirement:** Optional supervised mode to spawn/monitor sclang/scsynth, with health + restart.
  - **Priority:** Medium
  - **Benefit:** More reliable headless deployments, fewer manual steps.
- **Sample management API (lazy load + reload)**
  - **Requirement:** Explicit endpoints for scan/reload and sample bank counts.
  - **Priority:** Medium
  - **Benefit:** Enables dynamic kits without manual restarts.
- **Tempo/time signature control surface**
  - **Requirement:** Accept `bpm` + `timeSig` and compute `cps` internally.
  - **Priority:** High
  - **Benefit:** Oblique can reason in musical terms; Drift converts reliably.
- **DSP process supervision with timeouts**
  - **Requirement:** Boot/exec timeouts, graceful quit, forced kill fallback.
  - **Priority:** Medium
  - **Benefit:** Stable headless DSP lifecycle with fewer hangs.
- **Real-time transport heartbeat**
  - **Requirement:** Heartbeat/ping and reconnection logic for any WS transport.
  - **Priority:** Medium
  - **Benefit:** Keeps remote control sessions alive without manual restarts.
- **OSC bundle scheduling (timetags + latency)**
  - **Requirement:** Send `/dirt/play` via OSC bundles with timetags, using a small latency window.
  - **Priority:** High
  - **Benefit:** Tight, jitter-free timing aligned with Tidal’s SuperDirt target scheduling.
- **Chord output as per-note events**
  - **Requirement:** Expand chord values into multiple OSC events (avoid OSC arrays for `n`).
  - **Priority:** Medium
  - **Benefit:** Matches Strudel/Tidal behavior and avoids SuperDirt arg parsing errors.

### Oblique (Agent / Control Surface)
- **Transport abstraction**
  - **Requirement:** Support HTTP + WebSocket control for Drift.
  - **Priority:** Medium
  - **Benefit:** Remote/live clients and UI hooks without SSH access.
- **Session history log**
  - **Requirement:** Persist morph requests + results with timestamps.
  - **Priority:** Medium
  - **Benefit:** Auditing, rollback, and debugging.
- **Capabilities-aware planning**
  - **Requirement:** Query Drift capabilities before generating patterns.
  - **Priority:** High
  - **Benefit:** Reduces invalid patterns, adapts to available kits/synths.
- **SC safety policy (future DSP adapters)**
  - **Requirement:** Enforce safe SC patterns (Pdef for rhythm, Ndef for continuous, avoid Synth in Ndef).
  - **Priority:** Low
  - **Benefit:** Prevents runaway audio graph in SC-based adapters.
- **SC parameter conventions (future DSP adapters)**
  - **Requirement:** Use symbol literals (`\kick`) and include required params (e.g., `\freq` for drums).
  - **Priority:** Low
  - **Benefit:** Prevents silent/incorrect synth behavior in SC adapters.
- **SC formatting guardrails (future DSP adapters)**
  - **Requirement:** Ensure valid SC statement separation (semicolons) and block structure.
  - **Priority:** Low
  - **Benefit:** Reduces parse errors when generating SC code.
- **Undo/redo for morphs**
  - **Requirement:** Track morph versions per channel and allow rollback by steps.
  - **Priority:** Medium
  - **Benefit:** Safe experimentation and quick recovery.
- **Session history log**
  - **Requirement:** Append-only log of pattern changes and actions.
  - **Priority:** Medium
  - **Benefit:** Auditing, debugging, and training data.
- **Contextual pattern suggestions**
  - **Requirement:** Suggest complementary patterns based on current context.
  - **Priority:** Low
  - **Benefit:** Better autonomous composition quality over time.
- **Audio analysis feedback loop**
  - **Requirement:** Optional metrics from the audio stream (RMS, bands, onset).
  - **Priority:** Low
  - **Benefit:** Enables closed-loop dynamics and self-tuning.
