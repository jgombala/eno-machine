# Oblique Room Demo Plan

**Status:** Proposed  
**Last Updated:** 2026-03-26

## Goal

Build a Wizard-of-Oz vertical slice of the end-to-end Oblique experience so product and UX decisions can be made against a living demo rather than abstract wireframes.

The demo should prove the room model:
- a user signs in
- sees a dashboard of room doors
- creates or enters a room
- sees a generated or stubbed chamber backdrop
- uses prompt-evolution controls
- sees collaborator presence
- sees Twitch-style room messaging
- triggers room evolution
- receives updated music and scene state through the UI

This demo is allowed to fake orchestration, image generation, and agent autonomy where needed. The goal is to learn what the room should feel like before building the full production system.

## Package Split

Oblique should be split into separate packages with hard boundaries:

### `@eno-machine/oblique-web`
- **Role:** Browser application
- **Responsibilities:** Auth screens, dashboard, room UI, HUD, chat rail, prompt forms, room state rendering
- **Must not do:** Long-running orchestration, agent execution, Drift imports

### `@eno-machine/oblique-api`
- **Role:** Proprietary orchestration/API layer
- **Responsibilities:** Room CRUD, presence, messaging, prompt evolution endpoints, room state projection, image-generation orchestration, Drift HTTP integration
- **Must not do:** Import Drift source directly

### `@eno-machine/oblique-contracts`
- **Role:** Shared contracts only
- **Responsibilities:** Zod schemas and TypeScript types for API requests, room state, HUD models, messages, prompt evolution events
- **Must not do:** Hold runtime business logic or depend on Drift code

### `@eno-machine/oblique-worker` (later)
- **Role:** Background and async execution
- **Responsibilities:** Agent runtime, scheduled evolution, external chat ingestion, image generation jobs, moderation, publication workers
- **Status:** Defer until the vertical slice proves the interaction model

## Architectural Rules

- Drift remains a strict HTTP/JSON microservice boundary.
- No Oblique package may import Drift code.
- Contracts may describe Drift payloads, but may not share implementation with Drift.
- The vertical slice should optimize for believable room interaction, not infrastructure completeness.
- Prefer scripted and deterministic demo flows over partial autonomy for the first slice.

## Recommended Demo Architecture

### Frontend
- Next.js or React app in `@eno-machine/oblique-web`
- App routes:
  - `/login`
  - `/rooms`
  - `/rooms/:roomId`

### Backend
- Node/TypeScript API in `@eno-machine/oblique-api`
- REST endpoints for the first slice:
  - `POST /auth/demo-login`
  - `GET /rooms`
  - `POST /rooms`
  - `GET /rooms/:roomId`
  - `POST /rooms/:roomId/evolve`
  - `POST /rooms/:roomId/messages`
  - `POST /rooms/:roomId/invite`

### Shared contracts
- Put all request and response schemas in `@eno-machine/oblique-contracts`
- Use the contracts package in both web and API
- Keep room-state payloads explicit and stable to avoid UI drift

## Demo Scope

### In scope
- Demo sign-in
- Room dashboard with door metaphor
- Room creation flow with:
  - visual world prompt
  - musical intent prompt
  - privacy mode
- In-room surface with:
  - backdrop
  - HUD
  - collaborator presence
  - Twitch-style message rail
  - prompt-evolution controls
  - scripted room state updates

### Out of scope for v1
- Real Twitch or YouTube integration
- Real-time multiplayer consistency across many users
- Full autonomous agent loop
- Production-grade streaming pipeline
- Final image/video generation provider lock-in

## Wizard-of-Oz Strategy

Use believable but controlled fakes:

- **Backdrop generation:** Start with stubbed image URLs or manually curated scene assets. Later swap to an image API.
- **Music evolution:** Start with scripted status changes and prompt history. Later connect to Oblique composition and Drift morphing.
- **Collaboration:** Start with simulated presence and seeded messages. Later add real sockets/presence.
- **Twitch-style chat:** Start with room-local message events and fake audience reactions before external platform ingestion.

The product question is not "can we automate everything now?" It is "what interaction model deserves full automation later?"

## Data Model For The Vertical Slice

### Room summary
- `id`
- `name`
- `slug`
- `privacy`
- `status`
- `mood`
- `scenePrompt`
- `musicPrompt`
- `accentColor`
- `heroImageUrl`
- `presenceCount`
- `isStreaming`

### Room detail
- `summary`
- `hud`
- `promptHistory`
- `messages`
- `participants`
- `sceneState`
- `musicState`
- `streamTargets`

### HUD
- `intensity`
- `driftStatus`
- `transportState`
- `lastMorphAt`
- `cps`
- `sceneVariant`

### Message
- `id`
- `author`
- `kind` (`collaborator` | `audience` | `system`)
- `text`
- `createdAt`

## UI Breakdown

### Login
- Minimal identity-first entry surface
- Demo login is acceptable for the first slice

### Dashboard
- A gallery of room doors
- Each door shows:
  - room name
  - short mood phrase
  - live/private badge
  - presence count
  - streaming state

### Room
- Full-bleed backdrop
- Left or bottom primary composition area for prompts and room title
- Right rail for collaborators, controls, and room messaging
- HUD should stay low-profile and legible against the backdrop

## Image Generation Strategy

### Phase 1
- Use a still image generated per room or selected from curated placeholders
- Add endless motion locally in the client using layered animation

### Phase 2
- Add explicit regenerate and scene-edit actions
- Support image edits or variations instead of full scene replacement whenever possible

### Phase 3
- Experiment with short video loops or richer scene animation only after the still-image room model is validated

This keeps the product from depending on continuous expensive video generation before the interaction model is stable.

## First Build Order

1. Create `@eno-machine/oblique-contracts`
2. Create `@eno-machine/oblique-api` with seeded room endpoints
3. Create `@eno-machine/oblique-web` with:
   - login
   - dashboard
   - room page
4. Seed 3-5 canonical demo rooms:
   - Moss Creek
   - Station Zero
   - Red Desert Relay
5. Implement scripted evolve flows
6. Add fake collaboration and message events
7. Only then connect real image generation and Drift-backed room evolution

## Acceptance Criteria

- A new person can understand the product by using the demo, not by having it explained
- The dashboard makes "room" feel like a primary object
- The room UI can support collaboration without collapsing into clutter
- Prompt evolution feels like steering a living system, not filling out a form
- The architecture preserves the Drift firewall while leaving room for real orchestration later

## Decision

Proceed with a split into:
- `@eno-machine/oblique-web`
- `@eno-machine/oblique-api`
- `@eno-machine/oblique-contracts`

Keep `@eno-machine/oblique-worker` deferred until the demo identifies the real async needs.
