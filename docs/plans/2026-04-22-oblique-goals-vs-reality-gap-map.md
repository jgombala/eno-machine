# Oblique Goals Vs Reality Gap Map

## Summary

Before adding more product surface, we need an honest milestone audit.

The current repository and staging environment prove that Oblique can be built, deployed,
and demoed in a narrow preview mode. They do **not** yet prove the full milestone thesis
described in [2026-04-22-oblique-drift-staging.md](./2026-04-22-oblique-drift-staging.md).

This plan defines a disciplined gap-mapping pass that:

- compares the original goals against the current software and staging reality
- classifies each promise as `achieved`, `partial`, `missing`, or `unverified`
- separates real product progress from infrastructure progress
- produces a prioritized Phase 2 execution plan rooted in evidence, not optimism

## CEO Review Position

This document has been reviewed in `HOLD SCOPE` mode.

That means the goal of this pass is not to expand the roadmap. It is to make the audit
instrument itself sharper, more honest, and harder to misuse.

The central CEO concern is simple:

- we now have enough software and infrastructure to fool ourselves
- the next highest-leverage act is not “build more”
- it is “decide exactly what is true”

## Premise Challenge

### What problem are we actually solving?

Not:

- “can Oblique be deployed?”
- “can we make a nicer ambient prototype?”
- “can Drift run somewhere in the cloud?”

Those are now secondary.

The real problem is:

- does Oblique currently satisfy the startup wedge we claimed?
- if not, what is the narrowest truthful statement of the product today?
- what is the shortest path from today’s staged prototype to a wedge that feels undeniable?

### What happens if we do nothing?

If we skip this audit and keep building:

- we risk polishing a seeded-room demo without proving the product thesis
- we risk over-crediting the staging deployment as milestone completion
- we risk letting Drift infrastructure ambition blur the original Oblique product bet

### Landscape framing

The current market context reinforces the need for precision.

The landscape is split across:

- prompt-to-finished-song tools such as Suno and Udio
- adaptive ambient / soundscape systems such as Endel and Mubert
- live-coding / composition environments such as Tidal and Strudel

That means Oblique only matters if it is clearly **not** just another generator and not
just another dashboard for prompts. The wedge has to be the room: shared, steerable,
inhabitable, and credibly connected to a living runtime.

## Existing Code Leverage

The audit should explicitly start from what is already real, because the point is not to
invent a new product story from scratch.

Sub-problem to existing leverage map:

- creator-room shell
  - `packages/oblique-web`
  - `packages/oblique-api`
- persistence and preview survivability
  - libSQL/Turso-backed `oblique-api`
- deployable preview
  - Amplify web deploy
  - ECS/ALB API deploy
  - `scripts/aws/**`
- runtime ambition and operator surface
  - `packages/drift`
  - Drift container/runtime scripts
  - staging deploy docs

This plan should explicitly reject rebuilding any of those surfaces. It should only ask:

- what do they already prove?
- what do they fail to prove?

## Current to Ideal

```text
CURRENT STATE
live staged prototype:
- creator-room demo works
- deployment path is real
- runtime thesis is only partially proven

        |
        v

THIS PLAN
evidence-backed audit:
- inventory promises
- gather proof
- classify each claim
- identify thesis blockers

        |
        v

12-MONTH IDEAL
narrow, undeniable wedge:
- creator can operate a living ambient room
- audience participation feels meaningful, not bolted on
- runtime proof is real, not implied
- product claim matches staged reality
```

## Implementation Alternatives Considered

### Approach A: Evidence-First Gap Map

- summary: audit first, then plan the next build phase from evidence
- effort: `S`
- risk: `Low`
- pros:
  - prevents false milestone closure
  - preserves current momentum without lying about what shipped
  - gives the next implementation phase a cleaner product target
- cons:
  - adds little immediate user-facing surface
  - requires discipline to stop building before clarifying
- reuses:
  - all current code, staging infra, deploy scripts, and plan artifacts

### Approach B: Direct Product Push

- summary: skip the audit and continue building the next obvious Oblique features
- effort: `M`
- risk: `High`
- pros:
  - visible momentum
  - fast path to more product surface
- cons:
  - compounds ambiguity about what the wedge actually is
  - risks polishing the wrong product story

### Approach C: Runtime-First Proof

- summary: treat Drift proof as the primary missing milestone and force that first
- effort: `M`
- risk: `Medium`
- pros:
  - directly attacks the largest unproven technical claim
  - may turn “credible path” into hard proof
- cons:
  - can drift away from the core Oblique product wedge
  - may overweight infrastructure relative to product truth

### Selected Approach

Use `Approach A: Evidence-First Gap Map`.

Reason:

- this is the minimum rigorous move that resolves the highest-risk ambiguity
- it is the most honest path to Phase 2
- it avoids spending another build cycle on a possibly misframed wedge

## Goal and Success Criteria

Goal: create a durable, evidence-backed map of what the Oblique + Drift milestone promised,
what actually exists now, and what must happen next to close the most important gaps.

Success criteria:

- every major promise from the original milestone plan is mapped to one of:
  - `achieved`
  - `partial`
  - `missing`
  - `unverified`
- every status includes concrete evidence from code, docs, tests, or live staging behavior
- the result distinguishes between:
  - Oblique product wedge
  - Drift runtime wedge
  - deployment / operations progress
  - validation / confidence level
- the output ends with a prioritized gap backlog and a narrower Phase 2 plan
- the team can honestly answer:
  - what is real now
  - what is still prototype theater
  - what must be shipped next to satisfy the actual thesis
- the final document includes a claim-by-claim evidence matrix rather than only prose summaries

## Affected Packages

- `packages/oblique-web`
- `packages/oblique-api`
- `packages/oblique-contracts`
- `packages/drift`
- `scripts/aws`
- `docs/deploy`
- `docs/plans`

## What Already Exists

This audit is intentionally built on top of existing working surfaces.

### Product surfaces already present

- `packages/oblique-web`
  - login screen
  - rooms dashboard
  - room detail flow
  - invite and suggestion UI
- `packages/oblique-api`
  - demo auth
  - room CRUD-ish preview behavior
  - persistence
  - capability and invite handling
- `packages/oblique-contracts`
  - room and viewer contract shapes

### Runtime and infra surfaces already present

- `packages/drift`
  - runtime API
  - readiness model
  - container/runtime packaging
- `scripts/aws/**`
  - staging bootstrap
  - API deploy path
  - Drift deploy path
  - Amplify web deploy path
- `docs/deploy/aws-staging.md`
  - current deploy contract

### Reuse requirement

The audit must reuse those surfaces as evidence sources. It should not propose parallel
inventories, duplicate deployment stories, or a second product description detached from
what the code and staged system already do.

## Current-State Summary

### What is clearly real

- `portal.obliq.so` is live on Amplify
- `echo.obliq.so` is live on ECS/ALB with working HTTPS
- demo login works
- room creation, room evolution, room messaging, invite generation, slug routing, and
  creator-controlled suggestions exist in the current Oblique slice
- Oblique preview persistence exists via libSQL/Turso
- Drift has a deploy contract, container packaging, health/readiness surfaces, and local/runtime docs

### What is only partially proven

- the Oblique product wedge is live as a **demo/prototype**, but not yet clearly at the
  quality bar implied by “creator-controlled ambient room operator”
- staging proves deployment feasibility more than product fit
- Drift is operationally more credible than before, but the full hosted runtime promise is
  not yet proven in the live Oblique flow
- the API can run with the Drift bridge unset, which keeps the preview live but means the
  strongest product promise is still deferred

### What appears missing or underpowered

- clear proof that Oblique is meaningfully better than a nice seeded-room demo
- end-to-end evidence that Drift + SuperDirt are hosted, healthy, and actually driving the
  intended runtime path for the milestone
- enough tests, QA, and staging evidence to claim milestone-level confidence
- a tightened statement of the real user-facing wedge after seeing the current prototype

## Design Scope Assessment

### UI scope of this plan

This plan has direct UI scope. It governs the user-facing wedge across:

- login / landing threshold
- rooms dashboard
- room detail experience
- creator controls
- audience participation flow
- the visible meaning of "real runtime" when a room evolves

### Initial design rating

Initial design completeness for this plan: `5/10`.

Reason:

- the plan already identified the room as the core object
- it correctly recognized that the staged product feels prototype-level
- but it did not yet specify enough about:
  - what the user sees first, second, and third
  - how loading, empty, error, success, and partial states should feel
  - how the room-operator thesis translates into concrete screen hierarchy
  - how `DESIGN.md` should constrain Phase 2 design choices
  - how mobile and accessibility should work without collapsing into generic app UI

For this plan, a `10/10` means:

- every core screen has a deliberate hierarchy
- every important state is specified from the user's point of view
- the emotional arc supports the "portal / vessel / room operator" thesis
- anti-slop constraints are explicit enough to prevent generic SaaS fallback
- responsive and accessibility requirements are implementation-ready

### DESIGN.md status

`DESIGN.md` exists and is authoritative for this review.

All design decisions in this plan should therefore calibrate against:

- atmospheric architectural minimalism
- rooms as portals / doors, not files
- dark mineral shell with room-driven accents
- expressive serif display moments with restrained application chrome
- instrument-panel controls that recede behind the room itself

### Existing UI leverage to reuse

The current web prototype already contains patterns that Phase 2 should refine rather than replace:

- login as a sparse threshold card with one consequential action
  - `packages/oblique-web/src/app.js`
- dashboard as a split layout with room doors on the left and creation on the right
  - `packages/oblique-web/src/app.js`
- room as a dominant visual stage plus side activity rail and lower control drawers
  - `packages/oblique-web/src/app.js`
- tokenized dark shell, acid-lime activation, and serif display hierarchy
  - `packages/oblique-web/src/styles.css`

These are imperfect, but they already align with the repo's stated design language more than a clean-sheet redesign would.

## Assessment Frame

The gap map should score each original promise across four lenses:

### 1. Product Promise

- does the current experience deliver the stated creator value?
- does the UI support the ambient room operator thesis, or only a prototype approximation?

### 2. Technical Reality

- is the capability present in code and deployable form?
- is it default-path behavior or only optional / degraded-path behavior?

### 3. Operational Proof

- is it live in staging?
- is there a health, readiness, smoke, or direct behavior check proving it?

### 4. Confidence Level

- do we have tests or repeatable verification?
- would we feel comfortable demoing the feature as part of the actual wedge?

## Required Output Shape

The audit should not terminate in narrative text alone. It must produce a durable matrix.

Minimum required artifact:

```text
CLAIM | STATUS | EVIDENCE | LIVE PROOF | CONFIDENCE | BLOCKER | NEXT ACTION
```

Where:

- `CLAIM` is the original milestone promise
- `STATUS` is `achieved`, `partial`, `missing`, or `unverified`
- `EVIDENCE` points to code, docs, tests, or scripts
- `LIVE PROOF` states whether staging behavior confirms the claim
- `CONFIDENCE` is a qualitative confidence call, not just “exists”
- `BLOCKER` names what keeps the claim from being truly complete
- `NEXT ACTION` states the smallest meaningful follow-up

This is the core anti-self-deception mechanism for the plan.

### Claim inventory normalization

Before classification begins, every claim must be assigned:

- `claimId`
- `sourcePlan`
  - `docs-plan`
  - `context-plan`
  - `both`
- `area`
  - `product`
  - `runtime`
  - `deployment`
  - `validation`
- `claimText`

If the committed plan and the earlier `.context` plan describe the same idea differently,
the audit must preserve both wordings long enough to decide whether they are:

- equivalent
- scope drift
- genuine conflict

The final matrix can collapse duplicates, but only after that reasoning is made explicit.

### Evidence packet schema

Each matrix row must be backed by an evidence packet with this minimum structure:

```text
claimId
sourcePlan
status
evidenceCode
evidenceDocs
evidenceLive
confidenceReason
blocker
nextAction
```

Where:

- `evidenceCode` cites concrete paths
- `evidenceDocs` cites docs or plans
- `evidenceLive` states the live check or says `not verified`
- `confidenceReason` explains why the claim is not stronger or weaker than stated

This prevents rows from becoming impressionistic summaries.

## Audit Pipeline

```text
Original milestone claim
        |
        v
Code / docs / staging evidence
        |
        v
Classification
        |
        v
Thesis blocker or confidence note
        |
        v
Phase 2 action or explicit defer
```

## Architecture Review

The audit itself is a small system. It needs its own architecture so future readers can
trust the output.

### System boundary

```text
Prior plans
  + package docs
  + source code
  + deploy scripts
  + live staging behavior
          |
          v
Evidence gathering pass
          |
          v
Claim inventory + evidence packets
          |
          v
Classification matrix
          |
          v
Thesis blockers + Phase 2 plan
```

### Source-of-truth precedence

When artifacts disagree, use this precedence order:

1. live staged behavior
2. source code and deploy scripts
3. committed plan in `docs/plans/`
4. earlier `.context` plan
5. README or descriptive docs

Reason:

- the staged system is the strongest proof of current reality
- code is the strongest proof of intended implemented behavior
- plans explain what we meant to do
- READMEs can lag reality

### Key architectural rule

The audit must distinguish three different truths:

- `implemented`
- `operational`
- `wedge-validating`

Those are not synonyms. A feature can be implemented without being operational, and
operational without validating the startup wedge.

### Dependency graph

```text
docs/plans/*.md ─┐
.context plan ───┼────> claim inventory
README/docs ─────┤
source code ─────┤
deploy scripts ──┤
live staging ────┘
                     |
                     v
                 evidence packets
                     |
                     v
              classification matrix
                     |
                     v
           thesis blockers / phase 2
```

## Scope of the Gap Map

### Oblique product wedge

Map the status of:

- demo login
- dashboard of rooms
- room creation
- room detail view
- room evolution
- room messaging
- invite/share links
- slug routes
- seeded provider default
- lightweight persistence
- curated room starters
- creator-toggleable audience participation
- hosted split preview
- overall creator value proposition

### Drift runtime wedge

Map the status of:

- Drift deploy contract
- Drift container/service packaging
- SuperDirt runtime packaging
- hosted Drift + SuperDirt topology
- health and readiness definitions
- runtime smoke checks:
  - Drift starts
  - SuperDirt starts
  - OSC path works
  - `/morph` works
  - `/hush` works
  - `/crate` sample path works
- docs and operator clarity
- whether any of this is actually connected to Oblique in a meaningful way

### Validation and readiness

Map the status of:

- package-level build confidence
- real test coverage vs placeholder confidence
- staging QA
- deploy repeatability
- known papered-over prototype seams

## Interfaces and Files to Change

This phase is doc-first and should avoid product churn until the map is complete.

Primary durable outputs:

- `docs/plans/2026-04-22-oblique-goals-vs-reality-gap-map.md`
- a follow-on execution plan in `docs/plans/` for the prioritized Phase 2 work
- an engineering review test-plan artifact for downstream QA/review consumption

Primary read targets during analysis:

- `docs/plans/2026-04-22-oblique-drift-staging.md`
- `packages/oblique-api/**`
- `packages/oblique-web/**`
- `packages/oblique-contracts/**`
- `packages/drift/**`
- `scripts/aws/**`
- `docs/deploy/aws-staging.md`
- live staging endpoints for `portal.obliq.so` and `echo.obliq.so`

No runtime package interfaces should change during the mapping pass unless a tiny evidence-gathering
fix is required to validate the live system.

## Data Flow And Shadow Paths

The main audit data flow also has shadow paths and the plan must account for them.

```text
CLAIM
  |
  v
Locate evidence
  |
  +--> nil path:
  |    no code, doc, or live evidence found
  |    => classify `missing` or `unverified`, never `partial` by sentiment
  |
  +--> empty path:
  |    docs exist but no live proof or no tests
  |    => likely `partial` or `unverified`
  |
  +--> error path:
  |    code and live behavior disagree
  |    => mark as conflict; do not silently average
  |
  v
Build evidence packet
  |
  v
Classify row
  |
  v
Derive blocker and next action
```

### Conflict handling rule

If any claim produces conflicting evidence:

- do not smooth it over with prose
- add an explicit `conflictNote`
- prefer the strongest live/code truth
- capture the disagreement as a blocker

## Execution Steps

### 1. Inventory the original promises

Extract the milestone claims from the original staging plan and normalize them into a checklist.

### 2. Gather evidence from the shipped system

For each claim, inspect:

- source code
- package docs
- deploy scripts
- tests
- staging behavior
- health and readiness endpoints

For each inspected source, record whether the evidence is:

- direct
- inferred
- absent

### 3. Classify each promise

Mark each claim as:

- `achieved`
- `partial`
- `missing`
- `unverified`

Each classification must cite evidence, not vibes.

Status rubric:

- `achieved`
  - implemented in code
  - operationally proven where relevant
  - no load-bearing blocker remains for the claim itself
- `partial`
  - some important part is real, but the claim overstates current reality
- `missing`
  - no credible implementation or proof exists yet
- `unverified`
  - the capability may exist, but the audit lacks enough evidence to claim it

### 4. Identify the real wedge

Summarize what Oblique actually is today in one or two brutally accurate sentences.

Examples of the kind of answer we need:

- “working creator-room prototype with seeded scenes and deployable preview”
- not “creator-controlled ambient room operator with credible real runtime” unless the
  evidence really supports that claim

### 5. Identify the thesis blockers

List the smallest set of missing capabilities that currently block the milestone thesis.

This should likely separate:

- product quality blockers
- runtime proof blockers
- validation / confidence blockers
- narrative blockers
  - places where our product claim is broader than what the software really delivers

### 6. Produce the Phase 2 plan

Turn the blockers into a narrower execution plan that:

- preserves the real progress already made
- cuts claims that are too broad
- sequences the highest-value gaps first
- defines what “milestone complete” should mean next
- explicitly states what is **not** part of Phase 2

## Executed Gap Map

Evidence gathered on April 22, 2026 in `America/New_York`, with live staging checks
continuing past midnight UTC on April 23, 2026.

### Baseline Resolution

The two prior plans are not equivalent.

- The earlier `.context` plan is the stronger source of truth for the **Oblique product wedge**
  because it describes the narrower room-operator thesis before Drift scope expansion.
- The committed `docs/plans/2026-04-22-oblique-drift-staging.md` is the stronger source of truth
  for the **expanded milestone contract**, especially around Drift runtime proof and deploy shape.

For this audit, the correct reading is:

- use the `.context` plan to judge whether Oblique itself is a credible product wedge
- use the committed plan to judge whether the broadened Oblique + Drift milestone is complete

### Real Wedge Statement

Oblique today is a **working staged creator-room prototype** with seeded scene generation,
libSQL-backed preview persistence, live invite/suggestion flows, and a real web/API deploy path.

It is **not yet** a fully proven “creator-controlled ambient room operator with credible real
runtime” because the live product still runs on the seeded path and the hosted Drift runtime
proof is absent.

### Claim-By-Claim Matrix

| Claim ID | Area | Source | Claim | Status | Evidence | Live Proof | Confidence | Blocker | Next Action |
|---|---|---|---|---|---|---|---|---|---|
| O1 | product | both | demo login | achieved | `packages/oblique-api/src/index.ts`, `packages/oblique-web/src/app.js` | `POST https://echo.obliq.so/auth/demo-login` returned `200` | high | none | keep in regression smoke |
| O2 | product | both | dashboard of rooms | achieved | `packages/oblique-web/src/app.js`, `packages/oblique-api/src/index.ts` | `GET /rooms` returned room summaries and starters | medium-high | UI quality still prototype-level | verify in browser QA, not just API |
| O3 | product | both | room creation | achieved | `packages/oblique-api/src/index.ts`, `packages/oblique-api/src/store.ts` | `POST /rooms` returned created room with slug and detail | high | none on preview path | add persistent redeploy smoke |
| O4 | product | both | room detail view | achieved | `packages/oblique-web/src/app.js`, `GET /rooms/by-slug/:slug` path | `GET /rooms/by-slug/gap-map-verification-room` returned full room payload | medium-high | browser-level UX not audited here | include in staging QA pass |
| O5 | product | both | room evolution | partial | `packages/oblique-api/src/index.ts`, seeded provider and drift bridge logic | created room auto-evolved on creation, but `driftState.runtimeMode` stayed `api_only` | medium | real runtime path disabled | prove evolution against live Drift or narrow the claim |
| O6 | product | both | room messaging | achieved | `packages/oblique-api/src/index.ts` | `POST /rooms/{id}/messages` returned `201` live | high | none on preview path | retain as regression smoke |
| O7 | product | both | invite/share link generation | achieved | `packages/oblique-api/src/index.ts`, invite handling in store | `POST /rooms/{id}/invite` returned `https://portal.obliq.so/#/rooms/...` URL | high | none | retain as regression smoke |
| O8 | product | both | slug-based room routes | achieved | `packages/oblique-web/src/app.js`, `GET /rooms/by-slug/:slug` | slug fetch and invite URL both used slug form live | high | none | retain as regression smoke |
| O9 | product | both | seeded provider as default | achieved | `packages/oblique-api/src/index.ts`, README | `/health` reports `provider: seeded` | high | none | keep explicit in docs until runtime changes |
| O10 | product | context-plan | lightweight persistence so room links survive restart/redeploy | partial | libSQL/Turso store in `packages/oblique-api`, live room creation/fetch | create -> fetch by slug worked live | medium | no restart/redeploy proof in audit | add create/redeploy/refetch smoke before claiming fully achieved |
| O11 | product | both | curated room starters | achieved | starter contracts, API route, web usage | `GET /room-starters` returned 4 named starters live | high | none | retain as regression smoke |
| O12 | product | both | creator-toggleable audience participation | achieved | participation + suggestions endpoints, web actions | live toggle -> invite -> suggestion submit -> creator apply all worked | high | none on preview path | keep as top-tier regression path |
| O13 | deployment | both | hosted split preview for web + API | achieved | `scripts/aws/deploy-oblique-web-amplify.sh`, `scripts/aws/deploy-oblique-api-staging.sh` | `portal.obliq.so` and `echo.obliq.so` both reachable over HTTPS | high | none | keep deploy docs current |
| O14 | product | both | creator-controlled ambient room operator thesis | partial | room flows, design system, staged deploy | staged flow works, but experience is still clearly a prototype and runtime is not real | medium-low | product quality and runtime proof gap | define and ship a narrower Phase 2 wedge |
| D1 | runtime | committed-plan | Drift deploy contract | achieved | `scripts/aws/deploy-drift-staging.sh`, `docs/deploy/aws-staging.md` | no live drift service, but deploy contract exists in repo | medium-high | not exercised live | deploy or explicitly defer |
| D2 | runtime | committed-plan | Drift container/service packaging | achieved | `packages/drift/Dockerfile`, runtime scripts | packaging exists in code | medium-high | not exercised live in AWS | deploy drift-staging once |
| D3 | runtime | committed-plan | SuperDirt runtime packaging | achieved | `packages/drift/scripts/start-superdirt.sh`, `superdirt_headless.scd` | packaging exists in repo | medium | no live runtime proof | deploy and verify `/ready` transitions |
| D4 | runtime | committed-plan | hosted Drift + SuperDirt topology | missing | topology described in plan and docs only | `aws ecs describe-services` shows no `drift-staging` service | high | service not deployed | either deploy it or remove from milestone claim |
| D5 | runtime | committed-plan | health and readiness definitions | achieved | `packages/drift/src/server.ts`, README | no live service, but definitions exist in code/docs | medium-high | not exercised live | verify in staging once drift is deployed |
| D6 | runtime | committed-plan | smoke proof for Drift starts, SuperDirt starts, OSC works, `/morph`, `/hush`, `/crate` | unverified | README and server/runtime code indicate support | no live drift endpoint or ECS service | high | no hosted runtime instance | add explicit smoke checklist and execute it |
| D7 | runtime | committed-plan | Drift docs updated for local dev and hosted operation | achieved | `packages/drift/README.md`, `docs/deploy/aws-staging.md` | doc evidence only | medium-high | docs are not proof of runtime | keep docs synced after real deployment |
| D8 | validation | committed-plan | CI or staging-like verification for real runtime stack | partial | `.github/workflows/ci.yml`, Drift build/lint/test job exists | Drift job is informational and no staging runtime exists | high | runtime validation not gating | make Drift quality and smoke checks real gates |
| V1 | validation | both | real tests, linting, CI | partial | package test/lint scripts and `.github/workflows/ci.yml` | CI exists; Oblique tests run; Drift quality is non-blocking | medium | test depth is thin and Drift gate is soft | strengthen tests and make critical checks gating |
| V2 | validation | both | deploy-ready docs | achieved | `docs/deploy/aws-staging.md`, package READMEs | docs were sufficient to stand up portal+echo | medium-high | drift portion not yet exercised fully | update after runtime proof |
| V3 | validation | both | staging QA confidence | partial | live API probes succeeded | no dedicated browser QA or wedge-level user QA yet | medium-low | product feel and edge cases under-tested | run staging QA against real wedge criteria |

### What The Matrix Says

#### Clearly achieved

- the staged split deployment exists
- the seeded Oblique preview is operational
- the creator/audience room flow is real on the preview path
- the deploy and docs surface is much more concrete than before

#### Clearly missing

- hosted Drift runtime proof
- any claim that implies live Oblique-to-Drift integration in staging

#### Partial in a way that matters

- the product wedge itself
- persistence durability across restart/redeploy
- “real tests, linting, CI”
- milestone-level confidence

### Thesis Blockers

#### Product quality blockers

- the current staged UX proves flow existence more than room magic
- the app still feels like a functional prototype rather than an undeniable room operator

#### Runtime proof blockers

- there is no `drift-staging` service live in ECS
- Oblique’s live `driftBridge` is disabled and room evolution stays on the seeded path

#### Validation blockers

- Oblique tests exist but are still relatively thin
- Drift CI is explicitly informational
- there is no executed runtime smoke artifact for the broadened milestone claim

#### Narrative blockers

- the broadened committed plan overstates what the live system proves today
- “creator-controlled ambient room operator with credible real runtime” is not yet a truthful public sentence

## Design Review Addendum

### Information Architecture

Phase 2 should preserve the room-first model and make the hierarchy explicit.

Constraint-worship rule:

- if a screen can only emphasize three things, those three things must be named now

#### Screen hierarchy

```text
1. LOGIN / LANDING THRESHOLD
   - identity: Oblique / Eno Machine
   - one-line promise
   - one primary action

2. DASHBOARD
   - primary: existing rooms as doors
   - secondary: create a new room
   - tertiary: system status / lightweight orientation only

3. ROOM
   - primary: the room itself (image, title, current mood, runtime status line)
   - secondary: creator or audience actions
   - tertiary: activity log, suggestion tray, metadata
```

#### Navigation and flow

```text
Login
  |
  v
Rooms dashboard
  | \
  |  \-> Create room
  |
  +----> Enter existing room
              |
              +--> Creator path
              |     - evolve
              |     - toggle suggestions
              |     - share room
              |     - apply / dismiss audience input
              |
              \--> Audience path
                    - orient to room mood
                    - optionally suggest
                    - observe applied changes
```

#### Locked hierarchy decisions

- the dashboard must keep room doors as the dominant object model
- the create-room form remains subordinate to the gallery of rooms, not the hero
- the room page must remain stage-first; logs and controls may support it, but cannot dominate the frame

### Interaction State Coverage

The current plan named features, but not enough user-visible states. Phase 2 should use this state model.

| Feature | Loading | Empty | Error | Success | Partial |
|---|---|---|---|---|---|
| Login threshold | Show one quiet progress state on the primary button; keep copy stable | n/a | Inline failure message under CTA; no full-screen error dump | Route directly to dashboard with returning-user continuity | If auth succeeds but room preload fails, land in dashboard shell with scoped notice |
| Rooms dashboard | Doors render as skeleton thresholds, not spinner soup | "No rooms yet" should feel invitational and creator-forward; creation panel becomes the obvious next step | Keep shell chrome intact and show a recoverable banner plus retry affordance | Existing rooms feel enterable immediately | If rooms load but starters fail, dashboard still works and create flow falls back to scratch-only mode |
| Create room | Primary button shows working state; form stays legible | Starter list may be empty without blocking creation | Field-level validation and one top-level form notice | Route into the new room and announce that the threshold is ready | If room creates but seeded/runtime enrichment lags, enter the room with a clear "warming up" status line |
| Room stage | Stage backdrop and status line load first; rails may lag behind | Empty activity or suggestion trays use authored copy, not "No items found" | Error banners stay attached to the affected control surface, not over the whole room | User sees the room respond with updated mood/state text | If runtime is degraded, the room stays usable but explicitly says preview mode rather than implying real runtime |
| Suggestion tray | Pending buttons disable with local progress state | Audience sees warm prompt to offer the first suggestion | Failed submit/apply/dismiss stays attached to the tray item or form | Suggestion visibly transitions to pending/applied/dismissed | If creator controls are unavailable, audience can still read outcomes and understand why |
| Persistence / reload | Returning to a slugged room restores shell quickly, then fresh data streams in | Missing room slug becomes a graceful dead-end with a route back to rooms | 404 or expired invite must become a designed state, not raw API text | User returns to the same room context without confusion | If session exists but invite state expired, preserve room context and explain the downgraded access |

### User Journey And Emotional Arc

The product claim depends on a feeling sequence, not only on endpoints.

| Step | User does | User feels | Plan must support |
|---|---|---|---|
| 1 | Lands on login threshold | invited into something authored, not a generic tool | sparse hero, strong title, one clear action |
| 2 | Sees rooms dashboard | curiosity and orientation | doors as portals, not analytics cards |
| 3 | Creates or enters a room | threshold crossing | immediate room imagery, clear mood, minimal friction |
| 4 | Reads room state | inhabitation rather than administration | stage-first layout and restrained metadata |
| 5 | Evolves room or submits suggestion | meaningful influence | controls feel consequential and legible, not noisy |
| 6 | Sees result applied | trust that the room is alive | status line and room state visibly update |
| 7 | Shares invite or returns later | continuity and stewardship | stable slug, durable room identity, graceful persistence story |

Time-horizon test:

- `5 seconds`: the app should feel like entering a vessel, not opening a dashboard
- `5 minutes`: the creator should understand how to steer mood without UI clutter
- `5 years`: the product should still read as a room-based instrument, not a thin wrapper around prompts

### AI Slop Risk And Intentionality Rules

The plan must explicitly prevent generic AI-music-app fallback.

Hard rules for Phase 2:

- do not replace the doors view with a symmetric card grid
- do not let runtime proof UI turn into a console wall or admin dashboard
- do not add extra marketing sections to the threshold screen
- do not center every heading and control cluster
- do not solve missing hierarchy with decorative gradients, icons in circles, or filler copy

Specific anti-slop translation for this product:

- login remains poster-like: brand, promise, action
- dashboard remains a threshold gallery with one adjacent creation panel
- room remains an atmospheric stage with edge-aligned instrumentation
- runtime truth should appear as one concise, trustworthy status line, not as telemetry spam

### Design System Alignment

Phase 2 should use the existing system more explicitly.

| DESIGN.md decision | Phase 2 implication |
|---|---|
| Rooms are the primary object | Keep room doors and room stages as the dominant patterns |
| Landing page nearly empty | Do not add generic feature sections or marketing modules |
| Dashboard as portals or doors | Preserve tall threshold objects and avoid flat card mosaics |
| Room view dominated by generated world | Stage/backdrop takes visual priority over rails and forms |
| Instrument Serif for display | Use serif only for room names, threshold copy, and other high-emphasis moments |
| Geist / restrained shell | Utility copy, forms, badges, and controls stay quiet and architectural |
| Acid-lime activation | Reserve for primary action, live state, and confirmation, not for broad decoration |
| Dark mineral shell | Keep dark mode as default for staging and QA; room accents may vary inside the shell |

### Responsive And Accessibility Requirements

Responsive behavior must be intentional at each viewport.

#### Desktop

- preserve dashboard split: doors first, creation second
- preserve room stage dominance with rail and lower drawers as support surfaces

#### Tablet

- dashboard may collapse to one column, but room doors still appear before creation controls
- room page should keep stage first, then creator/audience controls, then activity rail

#### Mobile

- order becomes:
  - room title and stage
  - immediate action strip
  - evolve or suggestion drawer
  - activity and suggestion history
- avoid hiding core room context behind a hamburger-only pattern

Accessibility requirements:

- all primary actions meet `44px` minimum touch target sizing
- login, dashboard, and room each expose clear page landmarks
- status and error messaging use persistent text, not color alone
- invite, suggestion, and evolve flows must be keyboard reachable without pointer-only controls
- contrast should remain compliant against backdrop imagery by using overlays or panels where needed
- room imagery is atmospheric, but state truth must always remain readable by assistive tech and low-vision users

### Design Decisions Locked For Phase 2

These decisions are now considered settled unless a later review deliberately reopens them:

| Decision | Chosen direction | Why |
|---|---|---|
| Threshold screen | Minimal poster-like login threshold | Matches DESIGN.md and keeps the promise legible |
| Dashboard object model | Doors, not analytics cards | Reinforces the room metaphor and product wedge |
| Room layout | Stage first, support rails second | Keeps the room primary and the shell disciplined |
| Runtime visibility | One truthful status line plus quiet metadata | Avoids admin-tool drift while still proving runtime state |
| Creator vs audience controls | Creator gets steering controls; audience gets lightweight suggestion affordances | Preserves creator-first room operation |
| Mobile priority | Stage and immediate actions first | Prevents mobile from becoming a collapsed admin view |

### Design Decisions Explicitly Deferred

These are not blockers for the gap map itself, but they should not be mistaken for resolved design work:

| Decision needed later | If deferred, what happens |
|---|---|
| Exact visual language for generated room imagery across starters | Staging may feel uneven room-to-room, but the object model can still be validated |
| Whether desktop activity remains always-visible or becomes collapsible at some widths | Implementation may choose a conservative rail-first layout until usage data justifies more motion |
| Exact copy system for degraded runtime messaging | Early builds may sound more operational than poetic until final copy pass |

## Phase 2 Plan

### Goal

Turn the current staged prototype into a wedge we can describe honestly and confidently.

### Why this closes the wedge gap

The current risk is not lack of software. It is mismatch between:

- what we built
- what we claim
- what we can prove

Phase 2 should close that mismatch in the smallest high-leverage way.

### In Scope

#### Track 1: Lock the product baseline

- treat the `.context` Oblique room-operator plan as the product baseline
- narrow public/internal product language to match current reality until stronger proof exists
- define the exact ship bar for “room operator” quality

#### Track 2: Prove or remove the runtime claim

- deploy `drift-staging`
- verify `GET /pulse`, `GET /ready`, `POST /morph`, `POST /hush`, and crate endpoints
- wire `DRIFT_API_BASE` into staged `oblique-api`
- prove one real end-to-end room evolution path that touches the hosted runtime

#### Track 3: Raise confidence to milestone level

- add stronger Oblique regression coverage around the live creator/audience flow
- add a restart/redeploy persistence smoke
- convert Drift quality from informational to meaningful gate once the runtime stack is exercised
- run staging QA against the actual room-operator wedge, not just API endpoints

### Not In Scope

- real auth
- realtime collaboration
- monetization
- major deploy-platform changes
- broad redesign work not tied to the room-operator wedge

### Required Proof

- one live staged room that evolves through a real Drift-backed path
- one persistence proof across service restart or redeploy
- one browser-level QA pass showing the room experience feels like a room, not just a form shell

### Required Tests

- creator flow regression: login -> create room -> invite -> suggestion -> apply
- persistence regression: create room -> redeploy/restart -> fetch by slug
- runtime regression: Oblique evolve -> Drift accepts -> room state reflects real runtime outcome

### Required Staging Checks

- `portal.obliq.so` loads and exercises the room flow over HTTPS
- `echo.obliq.so` health stays green during the tested flow
- `drift-staging` exists and reports meaningful readiness
- runtime smoke results are captured in docs or an artifact

### Ship Bar

Do not call the broadened milestone complete until all are true:

- Oblique wedge sentence is truthful and defensible
- live runtime proof exists, or the runtime claim has been explicitly removed
- confidence is backed by tests and staging QA, not only by deploy success

Phase 2 output format:

- `Goal`
- `Why this closes the wedge gap`
- `In scope`
- `Not in scope`
- `Required proof`
- `Required tests`
- `Required staging checks`
- `Ship bar`

## Temporal Interrogation

The next implementer should not have to rediscover these decisions mid-flight.

### Hour 1 foundations

- which prior plan is the true baseline when the committed plan and `.context` plan diverge?
- what exact sentence describes Oblique truthfully today?
- what exact sentence defines “milestone complete” for the next phase?

### Hour 2-3 core analysis

- what evidence is sufficient to mark a claim `achieved` instead of `partial`?
- is Drift runtime proof a hard requirement for the Oblique wedge, or a separate parallel milestone?
- which degraded-path behaviors must be treated as blockers rather than acceptable preview compromises?

### Hour 4-5 integration

- where does the live staged system disagree with docs or plans?
- which claims rely on code existence only, without live proof?
- which user-facing product claims should be downgraded until design and QA catch up?

### Hour 6 and beyond

- what is the minimum Phase 2 that creates a genuinely stronger wedge?
- what should be deferred without apology because it is not load-bearing?

## Code Quality Rules For The Audit

Even though this is a doc-first pass, the output quality should follow engineering rules:

- no duplicate claim rows that differ only in wording
- no undefined status labels beyond the four allowed ones
- no unqualified phrases like “sort of works” or “basically complete”
- no blockers without a named next action
- no next actions that are broad epics when a smaller proving step exists

## Test Review

The audit needs its own coverage plan or it will under-sample reality.

### Coverage diagram

```text
AUDIT COVERAGE
==============

[+] Product claims
    ├── login and auth path
    ├── room lifecycle path
    ├── invite / audience path
    ├── persistence path
    └── overall wedge claim

[+] Runtime claims
    ├── Drift packaging
    ├── SuperDirt/runtime topology
    ├── readiness model
    ├── smoke endpoints
    └── Oblique-to-Drift connection

[+] Deployment claims
    ├── portal hosting
    ├── API hosting
    ├── DNS / HTTPS
    └── deploy repeatability

[+] Validation claims
    ├── package builds
    ├── tests
    ├── staging QA
    └── docs alignment
```

### Required audit checks

For each claim family above, the audit must attempt to collect:

- one code citation
- one doc/plan citation
- one live or operational proof when relevant

If one of those cannot be collected, that absence itself becomes part of the confidence call.

### Regression rule

If the audit discovers a claim that earlier plans treated as shipped but current reality
does not support, treat that as a planning regression. The follow-on Phase 2 plan must add
proof or downgrade the claim explicitly.

### Downstream test-plan artifact

Write a lightweight test-plan artifact for the audit to:

- `~/.gstack/projects/{slug}/{user}-{branch}-eng-review-test-plan-{datetime}.md`

It should contain:

- affected routes and endpoints to verify
- key interactions
- critical staging checks
- edge cases worth QA attention

## Explicit Non-Goals For This Audit

To keep the audit honest, this plan should not silently turn into:

- a new feature implementation plan
- a broad redesign strategy
- a runtime integration build plan
- a marketing narrative rewrite detached from code reality

Those may follow. They are not this document.

## Test and Validation Plan

This planning pass is complete only if the analysis is evidence-backed.

Validation tasks:

- inspect current package surfaces and README claims
- inspect deploy scripts and staging docs
- verify live portal and API behaviors where relevant
- verify whether Drift runtime claims are supported by actual deploy or smoke evidence
- ensure every status in the gap map has at least one cited source of truth
- ensure the final matrix distinguishes:
  - “exists in code”
  - “works live”
  - “supports the thesis”

Recommended review flow after the draft is written:

- `gstack /plan-eng-review`
- `gstack /plan-ceo-review`

Optional if we want to evaluate UX ambition as part of the wedge:

- `gstack /plan-design-review`

## Performance Review

This is a document pass, so runtime performance changes are not the issue. Review cost and
operational drag are.

Potential bottlenecks to check:

- too many ad hoc live checks to repeat reliably
- too much manual narrative synthesis without a structured matrix
- too many unresolved conflicts between plans and live reality

The plan should optimize for repeatable verification, not only one-time insight.

## Failure Modes

For each audit codepath, name one realistic failure:

| Codepath | Production-style failure | Test/Check | Error handling | Silent failure risk |
|----------|--------------------------|------------|----------------|---------------------|
| claim inventory | claim omitted from source plans | checklist reconciliation | explicit inventory review | high if absent |
| code evidence lookup | feature exists under different naming | cross-reference with contracts/docs | manual alias note | medium |
| live proof lookup | endpoint works intermittently or behind stale config | repeat live check | mark `unverified` if unstable | high if averaged away |
| classification | reviewer overstates based on vibes | status rubric + evidence packet | peer review | high |
| Phase 2 derivation | broad roadmap replaces tight wedge plan | output format constraints | explicit non-goals | medium |

Critical gap rule:

- if a claim would be marked stronger than the collected evidence supports, and the plan has
  no mechanism to stop that, that is a critical gap

## NOT In Scope

The audit should explicitly defer:

- shipping new user-facing Oblique features
- redesigning the room UX
- implementing deeper Drift integration
- replacing the current deploy topology
- introducing real auth

Rationale:

- those are implementation phases, not audit phases
- mixing them into this document would weaken the quality of the gap map

## Rollout or Deploy Impact

This plan itself should not change production or staging behavior.

Its output will directly shape the next deploy-impacting workstream, likely across:

- `oblique-web`
- `oblique-api`
- `drift`
- AWS deployment scripts and staging verification

The important operational impact is decision quality: this plan prevents us from treating
“deployed prototype” as equivalent to “milestone delivered.”

## Failure Modes and Rollback Notes

### Failure modes

- confusing infrastructure success with product success
- overstating what Drift integration currently proves
- allowing demo-path behavior to count as milestone-complete behavior without enough evidence
- producing a vague backlog instead of a prioritized, thesis-driven Phase 2 plan

### Guardrails

- require evidence for every classification
- call out degraded-path behavior explicitly
- separate “exists in code” from “works live” and from “supports the thesis”
- prefer a smaller honest Phase 2 over a broad aspirational continuation
- treat disagreement between the committed plan and the earlier `.context` plan as signal,
  not noise; where they differ, the audit must say which baseline is being honored and why

### Rollback notes

There is no runtime rollback associated with this planning pass.

If the analysis proves incorrect or incomplete, revise the document and rerun review before
any major implementation begins.

## Engineering Review Summary

- Step 0: Scope Challenge — scope accepted as-is
- Architecture Review: 1 issue found and fixed in-plan
- Code Quality Review: 1 issue found and fixed in-plan
- Test Review: diagram produced, 1 major gap found and fixed in-plan
- Performance Review: 1 issue found and fixed in-plan
- NOT in scope: written
- What already exists: written
- TODOS.md updates: 0 items proposed
- Failure modes: 0 critical gaps remain after plan fixes
- Outside voice: skipped
- Lake Score: 4/4 recommendations chose the complete option

Unresolved decisions that may bite later:

- none from this eng-review pass

## Design Review Summary

```text
+====================================================================+
|         DESIGN PLAN REVIEW — COMPLETION SUMMARY                    |
+====================================================================+
| System Audit         | DESIGN.md present; plan has direct UI scope  |
| Step 0               | 5/10 initial; gaps in hierarchy, states,     |
|                      | responsive behavior, and explicit wedge UX    |
| Pass 1  (Info Arch)  | 5/10 -> 9/10 after fixes                     |
| Pass 2  (States)     | 4/10 -> 9/10 after fixes                     |
| Pass 3  (Journey)    | 5/10 -> 9/10 after fixes                     |
| Pass 4  (AI Slop)    | 6/10 -> 9/10 after fixes                     |
| Pass 5  (Design Sys) | 6/10 -> 10/10 after fixes                    |
| Pass 6  (Responsive) | 4/10 -> 9/10 after fixes                     |
| Pass 7  (Decisions)  | 6 resolved, 3 deferred                       |
+--------------------------------------------------------------------+
| NOT in scope         | written (3 deferred design decisions)        |
| What already exists  | written                                       |
| TODOS.md updates     | 0 items proposed                              |
| Decisions made       | 6 added to plan                              |
| Decisions deferred   | 3 (listed above)                             |
| Overall design score | 5/10 -> 9/10                                 |
+====================================================================+
```

Plan is design-complete enough for Phase 2 execution planning. Run `/design-review` after implementation for visual QA against the live surface.

Unresolved design decisions:

- none blocking the plan artifact; deferred design decisions are listed explicitly above

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 2 | CLEAR | hold-scope pass complete; audit instrument tightened and no unresolved CEO questions remain |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | — | — |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 2 | CLEAR (PLAN) | rerun complete; architecture, evidence schema, audit coverage, and failure-mode rigor tightened in-plan |
| Design Review | `/plan-design-review` | UI/UX gaps | 2 | CLEAR (FULL) | initial 5/10 -> 9/10; screen hierarchy, state model, emotional arc, anti-slop, and responsive/a11y rules are now explicit |
| Outside Voice | `/codex plan review` | Independent cross-model check | 0 | — | — |

**UNRESOLVED:** 0 blocking review decisions.
**VERDICT:** CEO + ENG + DESIGN CLEARED — the gap-map plan is now strategically, structurally, and UX-wise ready to drive Phase 2 planning.
