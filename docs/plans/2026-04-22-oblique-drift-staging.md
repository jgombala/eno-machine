<!-- /autoplan restore point: /Users/jeff/.gstack/projects/jgombala-eno-machine/jgombala-gstack-skills-autoplan-restore-20260422-145845.md -->
# Seeded Oblique Room Demo + Deployable Drift Audio Runtime

## Summary

Build the first real Oblique startup wedge around one user: an ambient creator like `downtempo girl` who wants tighter control over an evolving world without live-coding on stream.

At the same time, make **Drift itself deployable and operationally real**, including a **hosted audio path** with SuperDirt, not just an HTTP shell.

This milestone will ship two coordinated workstreams:

- **Oblique product wedge**
  - creator-controlled, shareable ambient room
  - lightweight persistence
  - curated room starters
  - lightweight creator-controlled audience participation
  - hosted split preview (`oblique-web` + `oblique-api`)

- **Drift runtime wedge**
  - deployable Drift service
  - deployable SuperDirt sidecar/runtime
  - real hosted OSC/audio path
  - smoke-tested sample loading and pattern morphing
  - docs and deploy contract for operating Drift as infrastructure

This is the right scope because the product promise is not just “nice room UI.” The actual promise is:
- a creator can operate a living room
- that room can eventually drive a real generative runtime
- the infrastructure path is not hypothetical

## Product Thesis

This is not an “AI music app” wedge.

It is a **creator-controlled ambient room operator**:
- more controllable than prompt-to-track tools
- less demanding than Tidal/Strudel live-coding
- more inhabitable than passive ambient streams

The first milestone proves:
- creators can steer and share a room without code
- the system already has a credible path to real runtime infrastructure because Drift is actually deployable and can run its audio path

## In Scope

### Oblique
- demo login
- dashboard of rooms
- room creation
- room detail view
- room evolution
- room messaging
- invite/share link generation
- slug-based room routes
- seeded provider as default
- lightweight persistence
- curated room starters
- lightweight creator-toggleable audience participation
- real tests, linting, CI, and deploy-ready docs
- hosted split preview for web + API

### Drift
- Drift deploy contract
- Drift container/service packaging
- SuperDirt runtime packaging
- hosted Drift + SuperDirt topology
- health and readiness definitions
- integration smoke proving:
  - Drift starts
  - SuperDirt starts
  - Drift can connect via OSC
  - `/morph` loads a pattern
  - `/hush` works
  - `/crate` sample loading path works
- Drift docs updated for local dev and hosted operation
- CI or staging-like verification for the real runtime stack

## Out of Scope

- real auth/authorization
- true multi-user collaboration
- WebSocket sync
- full Drift integration into Oblique UI behavior
- production monetization
- dedicated proxy/edge layer
- full OpenAI/Gemini productionization
- advanced persistence/domain modeling
- full stream publishing pipeline

## Core Architectural Decisions

## 1. Split preview deployment for Oblique

Use:
- `oblique-web` as a static deploy
- `oblique-api` as a Node service deploy

Do not add a proxy layer in this milestone.

## 2. Drift deploy shape

Drift will **not** be treated as a plain Node web service.

Because Drift depends on:
- OSC messaging
- `sclang`
- SuperDirt runtime
- sample loading
- real headless audio runtime behavior

the deployable unit must support those native/runtime dependencies.

### Chosen Drift deployment model

Use a **containerized runtime stack**:
- one container/service for Drift Node API
- one colocated container/process for SuperCollider/SuperDirt
- private network communication between them over the configured OSC/control ports

Preferred first deploy shape:
- same host/VM/container group
- Drift service talking to SuperDirt over private localhost or private container network
- explicit health checks for both layers

This avoids the fake success mode where Drift “deploys” but cannot actually talk to the audio runtime.

## 3. Persistence strategy for Oblique

Use **libSQL** with one client shape for both local and hosted preview:
- local: `DATABASE_URL=file:./oblique-preview.db`
- preview: remote libSQL/Turso URL + auth token

## 4. Room storage model

Use a minimal persistence model:
- `rooms`
- `invites`

Store room state as JSON per room to minimize schema churn.

### Proposed tables

- `rooms`
  - `id TEXT PRIMARY KEY`
  - `slug TEXT UNIQUE NOT NULL`
  - `name TEXT NOT NULL`
  - `privacy TEXT NOT NULL`
  - `status TEXT NOT NULL`
  - `detail_json TEXT NOT NULL`
  - `created_at TEXT NOT NULL`
  - `updated_at TEXT NOT NULL`

- `invites`
  - `id TEXT PRIMARY KEY`
  - `room_id TEXT NOT NULL`
  - `invitee_label TEXT NOT NULL`
  - `created_by TEXT NOT NULL`
  - `created_at TEXT NOT NULL`

## 5. Routing strategy

Use hash routing for the first hosted preview.

Canonical routes:
- `#/login`
- `#/rooms`
- `#/rooms/<slug>`

Invite link:
- `https://<web-host>/#/rooms/<slug>?invite=<inviteId>`

## 6. Provider strategy

Default provider for local and preview:
- `ROOM_SCENE_PROVIDER=seeded`

OpenAI/Gemini remain optional and non-blocking.
If a non-seeded provider fails, the API must fall back to seeded behavior.

## 7. Drift operating modes

Drift must explicitly support two operational modes:

### Mode A: API-only readiness
- Drift HTTP API is up
- SuperDirt unavailable or not yet connected
- endpoints still expose meaningful health/readiness state

### Mode B: Full runtime readiness
- Drift HTTP API is up
- SuperDirt is running
- OSC path is working
- sample loading path is working
- runtime is ready for `/morph`

This distinction is required so deployment and operational status are not ambiguous.

## Important API / Interface Changes

## Oblique browser runtime config

Add browser config bootstrap:

- `window.__OBLIQUE_CONFIG__ = { apiBase, appBaseUrl }`

Required fields:
- `apiBase: string`
- `appBaseUrl: string`

Defaults for local dev:
- `apiBase = http://localhost:3001`
- `appBaseUrl = http://localhost:4173`

## Oblique API additions

Keep:
- `GET /health`
- `POST /auth/demo-login`
- `GET /rooms`
- `POST /rooms`
- `GET /rooms/:roomId`
- `POST /rooms/:roomId/evolve`
- `POST /rooms/:roomId/messages`
- `POST /rooms/:roomId/invite`

Add:
- `GET /rooms/by-slug/:slug`
- `GET /room-starters`
- `POST /rooms/:roomId/participation-mode`
- `POST /rooms/:roomId/suggestions`
- `POST /rooms/:roomId/suggestions/:suggestionId/apply`
- `POST /rooms/:roomId/suggestions/:suggestionId/dismiss`

## Oblique contracts additions

In `@eno-machine/oblique-contracts`, add:
- `RoomStarterSchema`
- `RoomSuggestionSchema`
- `ParticipationModeSchema = z.enum(['off', 'suggestions'])`
- `SetParticipationModeInputSchema`
- `CreateSuggestionInputSchema`

Update `RoomDetailSchema` to include:
- `participationMode`
- `suggestions`

## Drift API additions/behavior changes

Existing Drift endpoints:
- `POST /morph`
- `GET /morph`
- `PATCH /morph`
- `POST /hush`
- `GET /pulse`
- `GET /crate/synths`
- `GET /crate/samples`
- `GET /crate`
- `POST /crate`
- `PATCH /crate`

Add a new explicit readiness endpoint:
- `GET /ready`

### `GET /ready` response contract

Return structured readiness, not just generic “ok”:
- `api: 'ready' | 'not_ready'`
- `superdirt: 'ready' | 'not_ready'`
- `osc: 'ready' | 'not_ready'`
- `samples: 'ready' | 'not_ready'`
- `runtimeMode: 'api_only' | 'full_runtime'`

This is needed so deploy checks and staging verification can tell the difference between “Node is up” and “the real audio runtime works.”

## UX Scope

## Creator flow

1. Demo login
2. Dashboard loads seeded rooms + starters
3. Creator creates a room from either:
   - a starter
   - a freeform prompt
4. Creator lands on slug route
5. Creator evolves the room
6. Creator sends messages / sees room activity
7. Creator generates share link
8. Creator can toggle participation:
   - `off`
   - `suggestions`
9. Creator can apply or dismiss audience suggestions

## Audience flow

1. Open invite/share URL
2. Land in the room
3. View the room experience
4. If participation is enabled:
   - submit a lightweight suggestion
5. If participation is off:
   - no input affordance shown

## Runtime/operator flow for Drift

1. Deploy Drift runtime stack
2. Verify `GET /pulse`
3. Verify `GET /ready`
4. Verify SuperDirt sample/runtime readiness
5. Load a known pattern via `/morph`
6. Confirm runtime remains healthy
7. Confirm `/hush` clears state
8. Confirm `/crate` sample workflow works
9. Confirm logs/health clearly expose failures

## Implementation Workstreams

# Workstream A: Oblique Product Wedge

## A1. Runtime alignment

Fix the current port/origin mismatch:
- web currently points to `3101`
- API defaults to `3001`

Move web API origin to runtime config.

## A2. Persistence

Replace the in-memory `Map<string, RoomDetail>` as the source of truth with libSQL-backed persistence.

Rule:
- persistence is the source of truth
- in-memory cache is optional optimization only

## A3. Slug-first room access

Promote slug routing to canonical behavior:
- dashboard links use slug
- create-room redirect uses slug
- invite/share uses slug
- keep `GET /rooms/:roomId` for compatibility
- use `GET /rooms/by-slug/:slug` for hydration

## A4. Room starters

Ship 4 curated starters:
- Moss Creek
- Station Zero
- Red Desert Relay
- Night Cafe

Expose starter catalog from API and render it in the create flow.

## A5. Participation

Add creator-controlled participation:
- creator toggles mode
- audience suggestions never auto-evolve room
- creator explicitly applies or dismisses suggestions

## A6. Build/deploy packaging

### `packages/oblique-web`
- produce real static artifact in `dist`
- include runtime config bootstrap

### `packages/oblique-api`
- produce real server artifact in `dist`
- add production start path

### `packages/oblique-contracts`
- keep typed build output and declarations

# Workstream B: Drift Runtime Deployability

## B1. Runtime packaging

Create a deployable packaging approach for Drift that includes:
- Node runtime
- SuperCollider / `sclang`
- SuperDirt boot script
- sample path configuration
- startup ordering

This should result in:
- one reproducible local container/dev stack
- one reproducible staging runtime stack

## B2. Startup orchestration

Formalize the current `dev:stack` behavior into a deployment-ready orchestration model.

The deployment sequence must explicitly define:
1. SuperDirt boot
2. Drift boot
3. readiness polling
4. failure behavior if SuperDirt never becomes ready

## B3. Health and readiness

Separate:
- liveness
- readiness
- runtime capability

### Required checks
- `GET /pulse` remains basic health/liveness
- `GET /ready` becomes runtime readiness
- startup logs must indicate:
  - Drift server started
  - SuperDirt runtime started
  - sample loading status
  - runtime ready/not ready

## B4. Sample/runtime strategy

Define what sample source the first hosted Drift environment uses.

For this milestone, use one deterministic default:
- either bundled minimal sample content
- or a preconfigured remote sample pack loaded on boot

The choice must support predictable staging verification.

Rule:
- Drift staging must not depend on a manual operator loading samples after deploy

## B5. Integration smoke

Create scripted smoke verification for full hosted audio path:
1. deploy runtime
2. wait for `GET /ready` full runtime
3. call `/crate` or equivalent sample readiness path
4. call `/morph` with known fixture
5. verify success response
6. verify runtime remains healthy
7. call `/hush`
8. confirm readiness still healthy after clear

## B6. Drift docs

Update Drift docs to reflect:
- local dev stack
- required runtime dependencies
- deploy topology
- env vars
- readiness meaning
- hosted verification checklist
- sample path strategy

# Workstream C: Cross-Repo Hardening

## C1. Linting

Replace placeholder lint scripts with real ESLint commands for:
- `oblique-api`
- `oblique-contracts`
- `oblique-web`

Keep Drift strict lint/test posture.

## C2. Tests

### Oblique contracts tests
Add schema tests for:
- valid room detail/summary
- valid starter shapes
- valid suggestion/participation inputs
- invalid enum/required-field cases

### Oblique API tests
Add route smoke tests for:
- `GET /health`
- `POST /auth/demo-login`
- `GET /rooms`
- `GET /room-starters`
- `POST /rooms`
- `GET /rooms/:roomId`
- `GET /rooms/by-slug/:slug`
- `POST /rooms/:roomId/evolve`
- `POST /rooms/:roomId/messages`
- `POST /rooms/:roomId/invite`
- participation endpoints
- missing-room `404`
- provider fallback to seeded

### Oblique browser smoke
Add one browser happy-path:
- login
- load dashboard
- create room from starter
- land in room
- evolve room
- send message
- enable participation
- open invite link in fresh session
- submit suggestion from audience view
- apply suggestion from creator view

### Drift tests
Strengthen Drift tests beyond the current placeholder server tests.

Add:
- readiness endpoint tests
- runtime mode classification tests
- sample load path tests where mockable
- deploy-smoke script tests for startup sequencing
- hosted or staging-like integration smoke for full audio path

## C3. CI

Add GitHub Actions CI with:
- `npm ci`
- `npm run build`
- `npm run test`
- `npm run lint`

Structure CI into stages:
- core TypeScript build/tests
- Oblique browser smoke
- Drift runtime smoke

If full hosted Drift audio path cannot run entirely inside standard CI runners, CI must still run:
- packaging validation
- container build validation
- local runtime smoke where possible

Then staging must run the full hosted audio-path verification as a required gate before release.

## C4. Docs

Update:
- root `README.md`
- `packages/oblique-web/README.md`
- `packages/oblique-api/README.md`
- `packages/drift/README.md`

Docs must cover:
- actual package layout
- local startup for seeded preview
- runtime env vars
- split preview architecture
- participation mode behavior
- Drift deploy topology
- Drift readiness/liveness definitions
- what this milestone proves, and what it explicitly does not prove yet

## Required Environment and Deploy Contracts

## Oblique local defaults
- `API_BASE=http://localhost:3001`
- `APP_BASE_URL=http://localhost:4173`
- `ROOM_SCENE_PROVIDER=seeded`
- `DATABASE_URL=file:./oblique-preview.db`

## Drift local defaults
- `PORT=3000`
- `CPS=1.0`
- `OSC_HOST=127.0.0.1`
- `OSC_PORT=57120`
- `OSC_CONTROL_PORT=57130`
- `SAMPLE_CACHE_DIR=<repo-local cache path>`
- `DIRT_OSC_PORT=57120`
- `DIRT_CONTROL_PORT=57130`
- `DIRT_SAMPLE_PATHS=<configured sample path>`
- `LOG_LEVEL=info`

## Drift staging requirements
The staging environment must support:
- long-running Node service
- `sclang`
- SuperDirt
- sample file access/loading
- container or VM deployment with custom runtime dependencies
- internal networking between Drift and SuperDirt processes

## Diagrams

## Oblique flow

```text
Creator Browser ---> oblique-web ---> oblique-api ---> libSQL
      |                 |               |
      |                 |               ---> seeded provider
Audience Browser -------+
```

## Participation control loop

```text
Audience suggestion
      |
      v
pending suggestion ---> creator reviews ---> apply ---> evolve room
                           |                  |
                           +---- dismiss -----+
```

## Drift runtime topology

```text
Client / Oblique / Ops
         |
         v
     Drift HTTP API  ----OSC---->  SuperDirt / SuperCollider
         |                             |
         |                             +--> sample banks
         |
         +--> readiness + health
```

## Drift startup sequence

```text
Boot SuperDirt
   |
   v
wait for runtime init
   |
   v
Boot Drift API
   |
   v
check OSC connectivity
   |
   v
check sample readiness
   |
   v
mark full runtime ready
```

## Success Criteria

This milestone is done when:

### Oblique
- a hosted split preview exists
- room links survive API restarts/redeploys
- a creator can create and share a room without code
- a creator can evolve the room live
- a creator can enable/disable participation
- an audience member can enter the room from a share link
- when enabled, audience can submit suggestions
- creator can apply a suggestion without losing control

### Drift
- Drift can be deployed as a real runtime stack, not just as a Node process
- hosted staging can boot SuperDirt and Drift together
- `GET /ready` can report full runtime readiness
- known pattern loads via `/morph` in hosted staging
- `/hush` works in hosted staging
- sample path is operational in hosted staging
- failures in runtime startup are visible and diagnosable

### Repo-wide
- root `build`, `test`, and `lint` are real and green
- CI runs meaningfully
- docs describe the actual repo and deployment model

## Test Cases and Scenarios

### Oblique core tests
- create room from starter
- create room from scratch
- share room link
- open share link after service restart
- evolve room updates prompt history, mood, hero image, and status line
- message submission appears correctly
- participation toggle hides/shows suggestion affordance
- apply suggestion evolves room
- dismiss suggestion does not evolve room

### Oblique failure/edge cases
- invalid create/evolve/message/suggestion payloads return `400`
- missing room/slug returns `404`
- duplicate slug creation is resolved deterministically
- double-submit does not corrupt room state
- refresh rehydrates from persisted state
- creator opens invite link in fresh session and lands in correct room
- participation disabled while audience view is open gracefully blocks submission

### Drift service tests
- `GET /pulse` returns service health
- `GET /ready` distinguishes API-only vs full-runtime states
- `/morph` accepts valid payload
- `/morph` rejects invalid payload
- `/hush` clears state
- `/crate` behavior is deterministic and verified
- sample loading failure is surfaced, not silent
- SuperDirt unavailable at boot yields explicit not-ready state
- SuperDirt recovery updates readiness correctly

### Drift hosted runtime tests
- staging runtime boots both services
- Drift reaches full-runtime readiness
- a known sample/pattern fixture can be loaded
- OSC path remains stable through morph + hush sequence
- restart/redeploy preserves operational clarity even if room state itself is not persisted in Drift

## Assumptions and Defaults

- first target user is an ambient creator, not the audience
- audience participation is valuable, but secondary to creator control
- seeded provider is the default preview mode
- hash routing remains for this milestone
- split deploy now, proxy later
- libSQL is the lightweight persistence choice for Oblique
- room state persistence is required in this milestone
- room starters are required in this milestone
- lightweight participation is included in this milestone
- Drift deployability is part of the same milestone, not a follow-on
- Drift deployability means **full hosted audio path**, not just HTTP health
- Drift must be packaged and deployed in a runtime that supports SuperCollider/SuperDirt
- direct Oblique-to-Drift product integration remains deferred until both wedges are proven separately

## AUTOPLAN REVIEW

### Phase 1: CEO Review

#### Premise Gate

User-confirmed premise:

- demand is believed to exist
- the milestone must show a **full working product slice**
- Drift must stay in scope, but only insofar as it strengthens that user-visible proof

This changes the review standard:

- the plan cannot succeed through infrastructure theater alone
- Drift work must materially improve the creator-facing demo
- the room experience must feel real enough to share, not just technically hosted

#### 0A. Premise Challenge

| Premise | Status | Why it holds / why it is risky | Review decision |
|---|---|---|---|
| Ambient creators want tighter control without live-coding on stream | plausible, unproven | Strong founder intuition, weak external proof so far | keep |
| A full working slice is necessary to learn, not just mocks | confirmed by user | Consistent with the intended buyer and share-led discovery motion | keep |
| Drift must be in the same milestone | accepted with constraint | Valid only if it improves the user-visible slice, not just deploy optics | keep, but narrow |
| Audience participation belongs in milestone one | risky | Valuable, but secondary to creator control and likely easy to overbuild | keep as lightweight, subordinate |
| JSON-blob room persistence is sufficient | weak | Fast to start, but dangerous for concurrency and auditability | revise |
| Fake/no-boundary auth is sufficient for creator/audience mutation | false | Public share links plus creator-only actions need at least preview-grade enforcement | reject |

#### 0B. Existing Code Leverage Map

| Sub-problem | Existing code | Leverage |
|---|---|---|
| Room shell and route handling | `packages/oblique-web/src/app.js` | Existing login, dashboard, room view, create/evolve/message loop can be hardened rather than rewritten |
| Shared room contracts | `packages/oblique-contracts/src/index.ts` | Existing Zod schemas give a clean place to add starters, participation, suggestions, and invite contracts |
| Seeded room generation | `packages/oblique-api/src/index.ts` + providers | Existing seeded/openai/gemini provider abstraction supports deterministic preview mode and explicit fallback handling |
| Drift runtime API | `packages/drift/src/server.ts` | Existing `/morph`, `/pulse`, `/hush`, `/crate*` surface is real and can support a thin proof if readiness semantics are added |
| SuperDirt bootstrap | `packages/drift/scripts/start-superdirt.sh`, `superdirt_headless.scd`, `dev-stack.mjs` | Existing local stack proves viability; milestone should convert this into a reproducible staged runtime |

#### 0C. Dream State Diagram

```text
CURRENT
  |
  |  static prototype + in-memory API + local-only Drift dev stack
  v
THIS PLAN (reviewed)
  |
  |  creator can open a room, steer it, share it, and trigger one real Drift-backed
  |  evolution signal in a hosted preview with explicit role boundaries
  v
12-MONTH IDEAL
  |
  |  persistent creator rooms, reliable Drift-backed runtime, audience participation,
  |  creator identity and trust, repeat usage signals, and a credible moat
```

#### 0C-bis. Implementation Alternatives

| Approach | Effort | Risk | Pros | Cons | Review decision |
|---|---|---|---|---|---|
| A. Current parallel wedge: full Oblique + full Drift hardening | high | high | Most complete infra story | Too easy to finish without proving user value | reject |
| B. Creator-first slice with **one thin Oblique -> Drift integration** | medium | medium | Keeps product proof primary while forcing real runtime credibility | Requires sharper sequencing and tighter scope discipline | **recommended** |
| C. Drift-first infra product | medium | medium | Clean infra story, simpler product scope | Does not prove Oblique wedge | defer |

#### 0D. Mode-Specific Analysis

Mode used: `SELECTIVE EXPANSION`.

Approved expansions:

- lightweight persistence
- curated room starters
- lightweight audience participation
- preview-grade creator/audience capability boundaries
- one thin Oblique -> Drift end-to-end proof

Rejected or deferred expansions:

- full social-room collaboration model
- full hosted Drift hardening beyond the user-visible slice
- production auth
- broad analytics platform work

#### 0E. Temporal Interrogation

| Time horizon | What matters |
|---|---|
| Hour 1 | A creator can sign in, see a room door, create or enter a room, and understand what the product is |
| Hour 6 | The creator can evolve the room, see one real Drift-backed response, and trust that sharing works |
| Day 3 | The creator reopens the room, share links still work, and the room feels durable rather than disposable |
| Month 1 | The team can tell whether creators actually prefer this to their current stream/operator workflow |

#### 0F. Mode Selection Confirmation

The plan remains ambitious enough under selective expansion, but only if the execution order protects the creator-facing slice first.

#### 0.5. CEO Dual Voices

##### CODEX SAYS (CEO - strategy challenge)

- The current plan bundles two startups into one milestone.
- The target user is still a story, not validated demand.
- Social mechanics risk arriving before solo creator value is proven.
- Drift can become prestige engineering unless it visibly strengthens the product slice.

##### CLAUDE SUBAGENT (CEO - strategic independence)

- The milestone currently proves activity more than pull.
- The biggest risk is finishing infra and still not learning whether the combined product matters.
- The plan needs a hypothesis table, alternatives matrix, and explicit market-truth exit criteria.

##### CEO DUAL VOICES - CONSENSUS TABLE

| Dimension | Claude | Codex | Consensus |
|---|---|---|---|
| Premises valid? | mixed | mixed | `DISAGREE / needs refinement` |
| Right problem to solve? | yes, but over-coupled | yes, but over-coupled | `CONFIRMED` |
| Scope calibration correct? | too broad | too broad | `CONFIRMED` |
| Alternatives sufficiently explored? | no | no | `CONFIRMED` |
| Competitive/market risks covered? | partial | partial | `CONFIRMED` |
| 6-month trajectory sound? | only if narrowed | only if narrowed | `CONFIRMED` |

#### Error & Rescue Registry

| Risk | Failure mode | Rescue |
|---|---|---|
| Drift swamps milestone | Team burns time on infra without improving user proof | enforce thin integration only |
| Participation dominates UX | Product reads as social toy instead of creator instrument | make suggestions tertiary and creator-reviewed |
| Preview feels fake | Share surface looks disposable or insecure | define invite trust model and creator identity cues |
| Deterministic seeded mode hides product weakness | Demo “works” but magic is unclear | make fallback explicit and ensure one Drift-backed visible action exists |

#### Failure Modes Registry

| Failure mode | Severity | Review decision |
|---|---|---|
| Full Drift hardening with no user-visible payoff | critical | cut |
| Shareable room with no capability boundary | high | fix now |
| Activity-based success criteria with no demand signals | high | fix now |
| Audience participation outranking creator control | high | fix now |

#### What Already Exists

- Oblique already has a seeded room loop: login, room list, create room, room view, evolve, and message.
- Drift already has a real runtime API and local SuperDirt bootstrap.
- DESIGN.md already specifies the object model and aesthetic vocabulary.

#### NOT in Scope

- production auth and billing
- broad analytics platform instrumentation
- full multi-user sync
- full Oblique orchestration over all Drift capabilities
- drift-first infra commercialization

Rationale: each item increases system breadth without strengthening the first convincing creator-facing slice.

#### Dream-State Delta

This reviewed milestone can prove:

- creators can operate and share a room without code
- Drift is not hypothetical because one visible room action can reach the real runtime path

This reviewed milestone cannot yet prove:

- durable creator retention
- deep collaboration
- monetization
- broad Drift/Oblique orchestration

#### CEO Completion Summary

| Item | Status |
|---|---|
| Strategic framing | `DONE_WITH_CONCERNS` |
| Premises named and challenged | yes |
| Alternatives table produced | yes |
| Error & Rescue Registry | yes |
| Failure Modes Registry | yes |
| NOT in scope | yes |
| What already exists | yes |
| Key action | Narrow to a full working creator slice with one thin Drift-backed proof |

#### Phase 1 Transition Summary

Phase 1 complete. Codex raised 10 strategy concerns. Claude subagent raised 5 major issues. Consensus: `5/6 confirmed, 1 needs refinement`. Passing to Phase 2.

### Phase 2: Design Review

#### Step 0. Design Scope

UI scope detected: yes.

Initial design completeness: `4/10`.

Reason:

- architecture is explicit
- product surfaces are still generic nouns
- screen hierarchy, trust, mobile behavior, and accessibility are not specified tightly enough for implementation

#### 0.5. Design Dual Voices

##### CODEX SAYS (design - UX challenge)

- The plan serves the developer more than the user.
- The room screen hierarchy is undefined.
- Interaction states and responsive behavior are largely implicit.
- The share surface is not trustworthy enough for the wedge being claimed.

##### CLAUDE SUBAGENT (design - independent review)

- The dashboard risks becoming a busy generic surface unless the “door” metaphor is made concrete.
- Creator and audience modes are unresolved on the same route.
- Messaging, suggestions, and room controls compete for the same space with no container strategy.

##### DESIGN LITMUS SCORECARD

| Dimension | Claude | Codex | Consensus |
|---|---|---|---|
| Pass 1 (Info Arch) | weak | weak | `CONFIRMED` |
| Pass 2 (States) | weak | weak | `CONFIRMED` |
| Pass 3 (Journey) | mixed | mixed | `CONFIRMED` |
| Pass 4 (AI Slop Risk) | medium | medium | `CONFIRMED` |
| Pass 5 (Design System Alignment) | partial | partial | `CONFIRMED` |
| Pass 6 (Responsive / A11y) | weak | weak | `CONFIRMED` |
| Pass 7 (Unresolved Decisions) | many | many | `CONFIRMED` |

#### Pass 1: Information Architecture

Score: `4/10 -> 8/10 after fixes`

Required additions:

- `#/rooms` must prioritize existing room doors first, then one dominant `Create room` action, then starter/freeform choice inside creation
- `#/rooms/<slug>` must explicitly prioritize:
  - world / room identity first
  - current live state second
  - creator controls in edge HUD panels third
  - messages and suggestions subordinate to room stewardship

#### Pass 2: Interaction State Coverage

Score: `3/10 -> 8/10 after fixes`

Add a state matrix for:

- dashboard load
- no rooms yet
- room-by-slug hydrate
- invite link expired / invalid / unauthorized
- evolve pending / success / failure
- invite generation pending / copied / failed
- participation toggle saving / saved / blocked
- suggestion submit pending / submitted / blocked
- provider fallback to seeded

#### Pass 3: User Journey & Emotional Arc

Score: `5/10 -> 8/10 after fixes`

Creator emotional arc must be:

- threshold
- authorship
- visible evolution
- confidence to share

Audience emotional arc must be:

- arrival
- orientation
- quiet participation or observation

The plan must define those moments explicitly so the experience does not degrade into admin panels and queues.

#### Pass 4: AI Slop Risk

Score: `6/10 -> 8/10 after fixes`

Protect against generic patterns:

- dashboard doors, not analytics cards
- room as vessel, not wallpaper plus control panel
- starter cards need authored mood, not template cards

#### Pass 5: Design System Alignment

Score: `5/10 -> 8/10 after fixes`

The plan must carry DESIGN.md into implementation terms:

- stable shell
- room-dominant atmosphere
- restrained shell typography and neutrals
- acid-lime activation cues
- no default SaaS card/grid patterns

#### Pass 6: Responsive & Accessibility

Score: `2/10 -> 8/10 after fixes`

Add explicit rules:

- mobile room view becomes world-first with secondary drawers/sheets
- creator controls remain reachable without covering the artwork
- audience interaction lives in a bottom sheet on narrow screens
- keyboard-operable creator flows
- visible focus states
- 44px touch targets
- reduced-motion support
- AA contrast targets
- live region announcements for evolve/share/suggestion state changes

#### Pass 7: Unresolved Design Decisions

Resolved:

- creator control must visually outrank audience participation
- shared room surface must present creator identity, privacy, participation mode, and live/preview state
- creator and audience can share one route, but with explicit mode rules and hidden/disabled controls

Deferred:

- exact copy tone
- final motion choreography
- final starter artwork treatment

#### Design Completion Summary

| Pass | Score |
|---|---|
| Pass 1 (Info Arch) | `4/10 -> 8/10` |
| Pass 2 (States) | `3/10 -> 8/10` |
| Pass 3 (Journey) | `5/10 -> 8/10` |
| Pass 4 (AI Slop) | `6/10 -> 8/10` |
| Pass 5 (Design Sys) | `5/10 -> 8/10` |
| Pass 6 (Responsive) | `2/10 -> 8/10` |
| Pass 7 (Decisions) | `3 resolved / 3 deferred` |

#### Phase 2 Transition Summary

Phase 2 complete. Codex raised 7 design concerns. Claude subagent raised 9 structural UX concerns. Consensus: `7/7 confirmed`. Passing to Phase 3.

### Phase 3: Engineering Review

#### Step 0. Scope Challenge

Actual code analysis:

- `packages/oblique-web/src/app.js` is a static SPA with hardcoded API origin and hash-based ID routing.
- `packages/oblique-api/src/index.ts` is an in-memory Express API with seeded rooms and no persistence, invite capability model, or slug lookup.
- `packages/oblique-contracts/src/index.ts` has the right schema anchor, but not the new interaction types yet.
- `packages/drift/src/server.ts` exposes real runtime endpoints, but does not yet encode a readiness state machine beyond basic health and OSC/sample queries.

Review decision:

- keep split web/API architecture
- keep Drift in scope
- narrow Drift work to a user-visible proof plus explicit degraded-mode semantics
- add sequencing and kill criteria so runtime hardening cannot swamp the milestone

#### 0.5. Eng Dual Voices

##### CODEX SAYS (eng - architecture challenge)

- The plan still describes two wedges more than one product slice.
- Persistence is underspecified for the number of features being added.
- Invite trust and Drift readiness are labels, not state machines.
- There is no critical path or cut line if Drift stops strengthening the demo.

##### CLAUDE SUBAGENT (eng - independent review)

- Creator mutations need server-side capability boundaries.
- `detail_json` is a concurrency trap.
- degraded-mode semantics for `/morph`, `/hush`, and `/crate` are unspecified.
- rate limits, payload limits, and invite capability behavior are missing.

##### ENG DUAL VOICES - CONSENSUS TABLE

| Dimension | Claude | Codex | Consensus |
|---|---|---|---|
| Architecture sound? | mixed | mixed | `DISAGREE / needs tightening` |
| Test coverage sufficient? | no | no | `CONFIRMED` |
| Performance risks addressed? | partial | partial | `CONFIRMED` |
| Security threats covered? | no | partial | `DISAGREE / needs tightening` |
| Error paths handled? | no | no | `CONFIRMED` |
| Deployment risk manageable? | only if narrowed | only if narrowed | `CONFIRMED` |

#### Section 1: Architecture Review

##### Architecture ASCII Diagram

```text
Creator Browser
   |
   v
oblique-web (static SPA + runtime config)
   |
   +---- creator session token -----------------------------+
   |                                                        |
   +---- invite capability token (audience) ----+           |
                                                |           v
                                                +------> oblique-api
                                                           |
                                                           +--> room metadata table
                                                           +--> room_messages
                                                           +--> room_suggestions
                                                           +--> invites / capabilities
                                                           +--> room_events / prompt history
                                                           |
                                                           +--> seeded provider / model provider
                                                           |
                                                           +--> thin Drift bridge event
                                                                     |
                                                                     v
                                                                drift HTTP API
                                                                     |
                                                                     v
                                                             SuperDirt runtime
```

Review decisions:

- add a minimal preview auth boundary:
  - creator session token from demo login
  - invite capability token for audience
  - server-side role checks for creator-only actions
- split hot room state out of a single JSON blob:
  - `rooms`
  - `room_messages`
  - `room_suggestions`
  - `room_events`
  - `invites`
- keep room summary/detail materialized for rendering convenience, but not as the only source of truth
- add a thin Drift bridge event:
  - one room evolution path can trigger a real Drift runtime action and report explicit success/degraded state back to the room

#### Section 2: Code Quality Review

Key issues:

- current API/web assumptions are localhost-only and ID-routed
- current room state is mutable in-memory object graphs with no ownership or concurrency boundary
- new feature set would otherwise force brittle whole-document rewrites

Review decision:

- prefer explicit route/resource splits over clever generalized room aggregates
- prefer visible server-side role enforcement over “demo mode” implicit trust
- prefer explicit degraded-mode contracts over hidden fallback behavior

#### Section 3: Test Review

##### Test Coverage Diagram

```text
Flow: creator login
  -> API auth contract
  -> web session restore

Flow: dashboard load
  -> rooms query
  -> starter query
  -> loading / empty / error UI states

Flow: room create
  -> create input validation
  -> slug creation / collision
  -> persisted room write
  -> redirect by slug

Flow: room hydrate by slug
  -> slug lookup
  -> creator vs audience mode resolution
  -> invalid / expired invite handling

Flow: evolve room
  -> creator authorization
  -> provider selection / fallback disclosure
  -> room event write
  -> thin Drift trigger
  -> success / degraded / failure UI states

Flow: invite/share
  -> invite capability issue
  -> copy/share UI states
  -> audience landing trust cues

Flow: participation
  -> creator toggle authorization
  -> audience suggestion submit authorization
  -> apply / dismiss authorization
  -> race when participation is turned off mid-session

Flow: Drift runtime
  -> /ready degraded vs full-runtime semantics
  -> /morph, /hush, /crate behavior under partial readiness
  -> runtime restart / recovery
```

##### Test Plan Artifact

`~/.gstack/projects/jgombala-eno-machine/jeff-jgombala-gstack-skills-test-plan-20260422-1927.md`

Required additions:

- migration tests
- concurrent writer tests
- invite capability tests
- creator/audience authorization tests
- provider fallback disclosure tests
- degraded Drift endpoint semantics tests
- runtime restart / recovery smoke

#### Section 4: Performance & Operational Review

Key risks:

- write amplification and lost updates from a single JSON aggregate
- spam and oversized payloads on public suggestion/message paths
- Drift startup and recovery ambiguity
- silent provider fallback masking degraded product behavior

Review decisions:

- add request body caps and per-IP / per-room rate limits
- add optimistic concurrency or revision checks
- define a single concrete Drift deploy model before coding begins
- choose one deterministic sample-source strategy before implementation

#### Failure Modes Registry

| Failure mode | Severity | Fix |
|---|---|---|
| Audience can mutate creator-only state | critical | preview auth boundary |
| Lost updates on room mutations | high | split hot tables + optimistic concurrency |
| Invite link is cosmetic only | high | capability-based invite model |
| Drift API says “up” while runtime is unusable | high | degraded-mode endpoint semantics |
| Provider fallback hides quality regressions | medium | explicit fallback disclosure |
| Drift runtime hardening swamps product slice | high | critical path + kill criteria |

#### What Already Exists

- static Oblique SPA with room flows
- seeded room API and provider abstraction
- shared contracts package
- real Drift HTTP runtime and local SuperDirt scripts

#### NOT in Scope

- full creator identity and account system
- realtime collaboration
- generalized multi-room analytics
- deep Drift feature coverage from Oblique

#### Eng Completion Summary

| Item | Status |
|---|---|
| Architecture review | `DONE_WITH_CONCERNS` |
| Code quality review | issues found |
| Test review | diagram produced, gaps identified |
| Failure modes registry | produced |
| Test plan artifact | produced |
| Key action | define capability boundaries, concurrency model, thin Drift proof, and cut line |

### Cross-Phase Themes

- **One slice, not two programs.**
  - CEO: Drift can become infrastructure theater.
  - Eng: missing sequencing lets Drift swamp product proof.
- **Trust and boundaries are underdefined.**
  - Design: share surface lacks trust cues.
  - Eng: invite and creator mutation boundaries are not specified.
- **The plan is too abstract where implementation pressure will be highest.**
  - Design: screens and states are underspecified.
  - Eng: degraded runtime and concurrency behavior are underspecified.

### Decision Audit Trail

| # | Phase | Decision | Principle | Rationale | Rejected |
|---|---|---|---|---|---|
| 1 | CEO | keep Drift in milestone but require one thin user-visible proof | completeness | preserves product promise while avoiding pure infra work | full Drift hardening as co-equal goal |
| 2 | CEO | keep lightweight participation only | pragmatic | useful for wedge, but must stay subordinate to creator control | richer social/collab scope |
| 3 | CEO | require market-truth success criteria in addition to activity criteria | bias toward action | avoids false positive from green infra only | activity-only success |
| 4 | Design | creator controls are secondary, audience participation tertiary | explicit over clever | protects wedge in the actual surface | equal-weight social UI |
| 5 | Design | shared route with explicit creator/audience mode rules | pragmatic | keeps implementation simple without conflating permissions | separate full apps |
| 6 | Eng | add preview-grade auth/capability boundary now | completeness | public share plus creator-only actions need enforcement | trust-everyone demo mode |
| 7 | Eng | split high-churn room state from a single JSON blob | explicit over clever | reduces race and audit complexity | everything in `detail_json` |
| 8 | Eng | define degraded-mode semantics for Drift endpoints | explicit over clever | readiness labels alone are not enough | implicit behavior during partial runtime |
| 9 | Eng | add critical path / cut line for Drift work | pragmatic | prevents runtime work from swamping the milestone | everything is milestone-critical |
| 10 | Eng | keep seeded fallback but make it explicit | explicit over clever | operationally safe and product-honest | silent degradation |
