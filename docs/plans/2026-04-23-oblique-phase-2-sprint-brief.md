# Oblique Phase 2 Sprint Brief

## Summary

This sprint should turn Oblique from a live staged prototype into a **truthful, demoable wedge**.

Right now we have:

- a live hosted preview
- a working creator/audience room flow on the seeded path
- a real deployment foundation
- an audited understanding of what is real vs overstated

What we do **not** yet have is a product we can describe without caveats as a
“creator-controlled ambient room operator with credible real runtime.”

This sprint therefore has two jobs:

1. improve the room experience until it feels like a room, not a form shell
2. either prove the runtime-backed claim end to end, or narrow the public claim

It also needs one explicit decision track for the product/tech questions that are still
under-defined, especially around authentication and what counts as a truthful staged wedge.

## Sprint Goal

Ship a staged Oblique experience that:

- feels intentional and room-first
- is safe to demo without hand-waving
- has a truthful statement of login, persistence, and runtime behavior
- is backed by enough regression and staging proof to survive iteration

## CEO Review Position

This sprint brief has been reviewed in `HOLD SCOPE` mode.

That means the goal is not to expand the roadmap. It is to force the sprint to deliver one
clear wedge outcome instead of mixing product discovery, infra ambition, and future-platform
work into the same bucket.

The CEO question for this sprint is:

- at the end of this work, what can we show another person that feels specific, memorable,
  and truthful?

The wrong answer is:

- "we improved some flows and maybe proved runtime"

The right answer is closer to:

- "a creator can open a living room, let another person inside, and visibly steer it"

## User Value Delivered

If this sprint succeeds, the value delivered is:

- a creator can enter Oblique, open or re-enter a persistent room, steer its mood, invite
  another person in, and show a believable shared ambient experience
- the team can demo the product without pretending the runtime is more real than it is
- the hosted preview becomes a real learning surface rather than just infrastructure proof

The intended user-facing sentence after this sprint is one of:

- `preferred`: "Oblique lets a creator operate a living ambient room with lightweight audience participation."
- `fallback if runtime is still not real`: "Oblique is a staged creator-room prototype with seeded evolution and shared participation."

This sprint is complete only if we know which sentence is true and can defend it.

## Primary Demo Story

This sprint should optimize for one concrete story, not a cloud of possibilities.

Primary user:

- one ambient creator who wants to host and steer a room without live-coding

Secondary user:

- one invited guest who can lightly influence the room without taking control

Primary demo story:

1. creator enters Oblique
2. creator opens an existing room or creates a new one
3. creator sees a room that feels inhabited, not merely configured
4. creator evolves the room and sees a believable response
5. creator invites one guest in
6. guest submits one suggestion
7. creator accepts or dismisses it
8. creator revisits later and the room still exists

If the sprint delivers this story cleanly, it has delivered value.

If it delivers more infrastructure but not this story, it has missed the point.

## Success Criteria

- the room experience is clearly stronger than the current prototype shell
- one end-to-end staged creator flow works in browser QA:
  - enter
  - create or open room
  - evolve room
  - invite guest
  - submit suggestion
  - apply suggestion
- login language and behavior are truthful
  - either still explicitly demo/preview auth
  - or upgraded to a real but scoped auth path
- runtime claim is resolved:
  - either live Drift-backed proof exists
  - or the milestone/product language is narrowed accordingly
- persistence across reload and restart/redeploy is proven
- regression checks exist for the core room flow
- staging docs and demo script reflect reality

## Scope Guardrails

These rules exist to keep the sprint from dissolving into adjacent work:

- optimize for one creator and one invited guest, not a generalized multiplayer model
- auth must support the wedge, not become the wedge
- runtime work must produce proof, not another layer of unexercised infrastructure
- no feature enters scope unless it improves the primary demo story directly
- if a change does not improve truth, feel, or proof, it should probably wait

## Decision Deadlines

The sprint should not carry unresolved branch points all the way through execution.

Resolve these early:

- `Day 1`: auth stance
  - truthful preview auth
  - or narrow creator-only real auth
- `Day 2`: runtime go/no-go
  - continue pursuing live Drift proof
  - or explicitly narrow the milestone claim and protect the room wedge sprint
- `Before final QA`: final product sentence lock
  - one sentence for demo
  - one sentence for docs
  - they must match

## Affected Packages

- `packages/oblique-web`
- `packages/oblique-api`
- `packages/oblique-contracts`
- `packages/drift`
- `scripts/aws`
- `docs/deploy`
- `docs/plans`

## Current-State Summary

### What is already real

- `portal.obliq.so` and `echo.obliq.so` are live
- demo login works
- room creation, slug routing, invite links, creator messaging, audience suggestion, and
  creator apply/dismiss all work on the staged preview path
- room data persists in libSQL/Turso
- the deploy path for web and API is real

### What is underpowered

- login is still demo-only and not product-truthful enough for a broader claim
- the room UX proves flow existence more than room magic
- runtime-backed evolution is not proven live
- QA confidence is still too thin for a serious external demo

### What is the main scope trap

The team can accidentally mix three different kinds of work into one blob:

- product-shaping decisions
- wedge-critical implementation
- future-platform work

This sprint should only ship the first two. It should explicitly avoid dragging in unrelated
platform ambitions.

## Existing Asset Leverage

This sprint should reuse the strongest existing surfaces instead of inventing new ones:

- the current dashboard already understands rooms as threshold objects
- the current room page already has a stage-first skeleton with rail and drawer surfaces
- the current suggestion model already expresses the creator-control thesis better than any
  broader collaboration idea
- the existing staging stack is already good enough to teach us real things if we verify it honestly

The sprint should therefore prefer:

- refinement over replacement
- proof over platform accumulation
- one strong demo path over many partial paths

## Sprint Tracks

### Track 1: Room Experience Upgrade

Goal:
- make the staged room feel like a vessel the creator operates, not a set of forms around an image

Deliverables:
- room-first hierarchy aligned with `DESIGN.md`
- stronger dashboard-to-room threshold feeling
- clearer creator vs audience affordances
- more truthful and legible room state language
- explicit handling for loading, empty, error, degraded-runtime, and expired-invite states

Expected outcome:
- browser QA shows a room experience that feels authored and inhabitable, not just functionally complete

### Track 2: Truthful Entry And Persistence

Goal:
- make entry into the system honest and stable

Deliverables:
- decide whether this sprint keeps preview auth or adds a real scoped auth path
- if keeping preview auth:
  - rename and frame it honestly in product copy and docs
  - preserve session restore and room continuity cleanly
- if adding real auth:
  - keep the scope narrow enough to avoid eating the sprint
  - likely creator-only email magic link or equivalent lightweight flow
- add explicit reload/restart/redeploy persistence proof

Decision rule:
- do **not** attempt full auth/authorization in this sprint
- do either:
  - truthful preview auth, or
  - one narrow real-auth slice with minimal role complexity

### Track 3: Runtime Claim Resolution

Goal:
- resolve whether Drift is part of the shipped wedge or still future work

Deliverables:
- deploy `drift-staging` and verify runtime endpoints if feasible
- wire staged `oblique-api` to the hosted Drift path if feasible
- prove one real end-to-end evolve path against the runtime
- otherwise explicitly remove the runtime-backed claim from sprint demo language and milestone framing

Decision rule:
- no middle state
- by sprint end, runtime is either:
  - `proven`
  - or `explicitly not part of the current wedge`

### Track 4: Confidence And Demo Readiness

Goal:
- raise confidence from "it worked once" to "we can demonstrate this without luck"

Deliverables:
- regression coverage for the creator/audience flow
- persistence smoke across redeploy or service restart
- browser-level staging QA against the actual wedge
- updated demo script and operator notes

## Product/Tech Decisions To Resolve During The Sprint

These are real decisions, not implementation details. They should be surfaced early.

### 1. Auth stance

Question:
- should the staged product still use preview login, or do we need one real auth slice now?

Recommendation:
- default to **truthful preview auth** unless there is a concrete user/demo need that makes fake login actively misleading

Why:
- full auth can easily consume the sprint without strengthening the core room wedge
- a narrow real-auth slice may be justified if we need multi-user creator ownership to make the demo honest

Accepted outcomes:
- `A`: keep preview auth, rename it honestly, improve session continuity
- `B`: add narrow creator auth only

Rejected for this sprint:
- full user model
- permissions matrix
- comprehensive authz system

### 2. Runtime stance

Question:
- is real Drift-backed evolution required for this sprint to count as valuable?

Recommendation:
- yes for the broadened milestone claim
- no for the narrower room-operator wedge, if the claim is explicitly narrowed

Accepted outcomes:
- `A`: runtime proven, milestone claim preserved
- `B`: runtime deferred, product claim narrowed and demo script updated

### 3. Audience scope

Question:
- should audience participation remain suggestions-only, or expand further?

Recommendation:
- keep suggestions-only

Why:
- it is the strongest lightweight participation model already present
- it reinforces creator control instead of diffusing it

### 4. Persistence bar

Question:
- what counts as proving persistence?

Recommendation:
- a room created in staging must survive:
  - browser reload
  - new session revisit by slug
  - one API redeploy or restart event

### 5. Demo audience

Question:
- who is this sprint trying to convince?

Recommendation:
- optimize for an external but friendly product/demo audience:
  - someone new can watch the creator story and understand the wedge in minutes

Why:
- this forces clarity in copy, login truthfulness, and runtime honesty
- it prevents the team from treating internal understanding as enough

## Source Of Truth And Decision Precedence

When the sprint brief, older plans, code, and staging behavior disagree, use this order:

1. live staging behavior
2. source code and deploy scripts
3. this sprint brief
4. the gap map
5. earlier baseline plans and README language

Reason:

- the sprint exists to make the live product truthful
- that means staged behavior outranks aspirational text

## System Boundary

This sprint is one small product system:

```text
Entry
  |
  v
Dashboard
  |
  v
Room shell
  |
  +--> creator actions
  |      - evolve
  |      - message
  |      - invite
  |      - apply/dismiss suggestion
  |
  +--> audience actions
  |      - enter via invite
  |      - observe
  |      - suggest
  |
  +--> persistence path
  |      - reload
  |      - revisit
  |      - redeploy survival
  |
  \--> runtime path
         - seeded path always works
         - Drift path either becomes real or is explicitly not claimed
```

## Dependency Graph

```text
auth decision ─────┐
runtime decision ──┼────> room UX copy and state model
persistence proof ─┤
design constraints ┤
staging deploy ────┘
                         |
                         v
                  core demo story
                         |
                         v
                 QA + regression proof
                         |
                         v
                  truthful demo claim
```

## Execution Order

Follow this order unless a concrete blocker forces otherwise:

1. lock auth stance and product sentence
2. tighten room UX and state handling around that stance
3. prove persistence
4. attempt runtime proof inside a timeboxed window
5. if runtime proof fails, narrow claim immediately
6. finish regression, staging QA, and demo script

This sequencing matters because:

- login truth shapes copy and user expectation
- UX work without a truthful stance drifts into fake polish
- runtime should not be allowed to consume the whole sprint before the wedge is stable

## Interfaces And Files To Change

Likely touch points:

- `packages/oblique-web/src/app.js`
- `packages/oblique-web/src/styles.css`
- `packages/oblique-web/src/index.html`
- `packages/oblique-api/src/index.ts`
- `packages/oblique-api/src/store.ts`
- `packages/oblique-contracts/src/index.ts`
- `packages/drift/**`
- `scripts/aws/deploy-oblique-api-staging.sh`
- `scripts/aws/deploy-drift-staging.sh`
- `docs/deploy/aws-staging.md`
- `docs/plans/2026-04-22-oblique-goals-vs-reality-gap-map.md`

Possible new durable artifacts:

- a small auth decision note in `docs/plans/`
- a staging demo script / QA artifact in `docs/` or `.context/`

## Implementation Slices

### Slice 1: Entry And Naming

- lock the product sentence for staging
- decide preview-auth vs narrow real-auth
- align login copy, docs, and session behavior with that decision

### Slice 2: Dashboard And Room UX

- strengthen threshold feeling from dashboard into room
- tighten room hierarchy, action placement, and state copy
- implement explicit degraded and empty states

### Slice 3: Persistence Proof

- create room
- reload
- revisit by slug
- redeploy/restart API
- verify room survival

### Slice 4: Runtime Proof Or Narrowing

- attempt hosted Drift deployment and endpoint smoke
- if successful, wire and verify one real evolve path
- if unsuccessful within sprint bounds, narrow the claim and remove runtime implication from demo language

### Slice 5: Regression And QA

- add creator/audience regression checks
- run staging QA against the real room-operator criteria
- capture a repeatable demo script

## Design Scope Assessment

### Initial design rating

Initial design completeness for this sprint brief: `6/10`.

It already has a strong room-first thesis, but it needed clearer screen hierarchy, state coverage,
and rules to prevent a drift back into generic app UI during implementation.

For this sprint, a `10/10` means:

- the entry, dashboard, and room all have explicit priorities
- creator and audience paths feel different on purpose
- degraded/runtime/loading states are designed rather than improvised
- mobile and accessibility rules are known before implementation starts

### DESIGN.md alignment

This sprint must stay aligned with:

- rooms as portals / doors
- minimal threshold screen
- stage-first room view
- restrained shell with expressive room moments
- instrument-panel controls at the edge, not dashboard chrome in the center

### Information architecture

```text
ENTRY
  - identity
  - one truthful sentence
  - one primary action

DASHBOARD
  - existing rooms first
  - create room second
  - system orientation third

ROOM
  - room image / title / live state first
  - creator or audience action strip second
  - activity + suggestions third
```

### Interaction state coverage

| Surface | Loading | Empty | Error | Success | Degraded |
|---|---|---|---|---|---|
| Entry | primary action shows progress, shell stays calm | n/a | inline message, no hard crash page | user lands in rooms cleanly | if session restore fails, fall back to truthful preview state |
| Dashboard | doors skeletonize before forms | empty state invites first room creation | recoverable banner + retry | rooms feel enterable immediately | if starters fail, creation still works from scratch |
| Room | stage and status line appear first | empty activity/suggestions use authored copy | control-local errors stay near the failed action | room visibly updates after evolve/apply | runtime-degraded state must say preview mode plainly |
| Invite flow | invited viewer gets orientation state, not raw data flash | expired invite becomes designed dead-end with route back | expired/invalid invite is handled in-room, not as API noise | invited viewer understands their role immediately | if invite downgraded, preserve readable room context |

### User journey and emotional arc

| Step | User does | User should feel |
|---|---|---|
| 1 | enters Oblique | invited into something authored |
| 2 | sees rooms | curiosity and threshold energy |
| 3 | enters room | transition, not page navigation |
| 4 | reads room state | inhabitation, not administration |
| 5 | acts on room | influence without chaos |
| 6 | sees result | trust that the room is alive |
| 7 | returns later | continuity and stewardship |

### AI slop guardrails

- do not convert the dashboard into a generic card grid
- do not solve proof requirements with telemetry-heavy admin UI
- do not add decorative marketing sections to justify the threshold screen
- do not let every state use the same neutral empty copy
- do not let runtime messaging sound more certain than the system actually is

### Responsive and accessibility requirements

- mobile keeps stage and immediate actions first
- dashboard collapse must still show rooms before creation controls
- all primary actions must be keyboard reachable
- all important state text must be readable against backdrop imagery
- suggestion/apply/dismiss flows must have text status, not color-only feedback

## Engineering Review Summary

- Step 0: scope accepted with stronger guardrails
- Architecture review: execution order and system boundary added
- Data flow review: auth/runtime/persistence dependencies made explicit
- Test review: wedge validation and proof requirements retained as sprint gates
- Performance/operational review: runtime work is now timeboxed to avoid sprint takeover
- Failure modes: expanded to include decision drift and demo-audience mismatch

Unresolved engineering decisions:

- none blocking the sprint brief itself; auth and runtime are now explicit early-sprint gates

## CEO Review Summary

- scope held rather than expanded
- primary demo story is now explicit
- scope guardrails were added to stop auth and runtime from swallowing the sprint
- the sprint is now optimized for one memorable wedge outcome instead of diffuse progress

Unresolved CEO decisions:

- none blocking the brief; the remaining auth/runtime choices are now intentional sprint gates

## Design Review Summary

Initial design score: `6/10`

Final design score after fixes: `9/10`

Main improvements:

- screen hierarchy made explicit
- creator and audience experiences separated more clearly
- state coverage defined from the user's point of view
- AI-slop guardrails added
- responsive and accessibility requirements added before implementation

## Non-Goals

- full production auth and authorization
- realtime collaboration
- payments or monetization
- broad IA rewrite outside the room wedge
- large infra migration unrelated to the wedge
- generalized social features
- polishing every non-core edge of the product

## Test And Validation Plan

### Package validation

- `npm run build -w @eno-machine/oblique-contracts`
- `npm run build -w @eno-machine/oblique-api`
- `npm run build -w @eno-machine/oblique-web`
- `npm run build -w @eno-machine/drift` if Drift changes
- relevant package tests for changed behavior

### Wedge validation

- browser QA of creator flow
- browser QA of audience invite flow
- persistence smoke across reload and redeploy/restart
- runtime smoke if Drift is in scope:
  - `/pulse`
  - `/ready`
  - `/morph`
  - `/hush`
  - crate path

### Demo validation

- one written demo script that someone else can run
- one truthful product sentence that matches the staged system

## Rollout And Deploy Impact

- web changes redeploy through Amplify
- API changes redeploy through ECS/ECR
- Drift changes may introduce first live `drift-staging` service deployment
- docs must be updated to reflect whichever auth/runtime stance is chosen

## Failure Modes

| Area | Failure | Mitigation |
|---|---|---|
| Auth | sprint gets swallowed by full auth work | cap scope at truthful preview auth or one narrow creator auth slice |
| UX | visual polish improves aesthetics but not wedge clarity | test against the creator-room demo script, not aesthetics alone |
| Runtime | Drift deployment burns time without yielding proof | timebox runtime proof and fall back to explicit claim narrowing |
| Persistence | survives happy path but not redeploy | require restart/redeploy smoke, not only browser reload |
| QA | team assumes manual checks are enough | capture regression checks and a written demo script |

## Rollback Notes

- if narrow real-auth work destabilizes entry, revert to truthful preview auth for the sprint
- if live Drift deployment is not stable enough, remove it from the sprint claim rather than shipping an implied runtime story
- if UX changes weaken the room-first model, prefer the current staged shell plus clearer copy over a broad half-finished redesign

## Exit Criteria

The sprint is done when all of the following are true:

- we can say exactly what Oblique is without hand-waving
- the staged room flow feels deliberate in browser QA
- login behavior is truthful
- persistence is proven across more than one session lifecycle
- runtime is either genuinely proven or explicitly not claimed
- demo docs and staging behavior match each other

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 3 | CLEAR | hold-scope pass on the sprint brief; primary demo story, guardrails, and decision deadlines are now explicit |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | — | — |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 3 | CLEAR (PLAN) | execution order, system boundary, source-of-truth precedence, and sprint proof gates are now explicit |
| Design Review | `/plan-design-review` | UI/UX gaps | 3 | CLEAR (FULL) | initial 6/10 -> 9/10; hierarchy, state coverage, emotional arc, anti-slop, and accessibility rules are now defined |
| Outside Voice | `/codex plan review` | Independent cross-model check | 0 | — | — |

**UNRESOLVED:** 0 blocking review decisions.
**VERDICT:** CEO + ENG + DESIGN CLEARED — the sprint brief is ready to guide implementation.
