# Oblique API

`@eno-machine/oblique-api` is the persisted API service for the Oblique room demo. It owns:

- creator preview session issuance
- seeded room summaries and detail hydration
- room creation and slug routing
- creator invites and audience capabilities
- creator-controlled participation and suggestion review
- thin Drift bridge calls during room evolution

The service runs as a standalone Node process and uses libSQL for preview persistence.

## Local Development

From the repo root:

```bash
npm run dev:oblique:api
```

The API listens on `http://localhost:3001` by default.

## Environment

Supported environment variables:

```bash
PORT=3001
DATABASE_URL=file:.data/oblique-preview.db
TURSO_AUTH_TOKEN=
APP_BASE_URL=http://localhost:4173
ROOM_SCENE_PROVIDER=seeded
DRIFT_API_BASE=
OBLIQUE_BODY_LIMIT=16kb
OBLIQUE_CREATOR_TOKEN=oblique-demo-creator
GEMINI_API_KEY=
```

Notes:

- `DATABASE_URL` can be a local `file:` URL or a remote `libsql:` / `https:` URL.
- `ROOM_SCENE_PROVIDER=seeded` is the default and the intended staging mode for the current milestone.
- `DRIFT_API_BASE` is optional. When unset, room evolution still succeeds and returns an explicit degraded Drift state.
- `APP_BASE_URL` is used when generating invite/share URLs.

## Endpoints

Core endpoints:

- `GET /health`
- `POST /auth/demo-login`
- `GET /room-starters`
- `GET /rooms`
- `POST /rooms`
- `GET /rooms/by-slug/:slug`
- `GET /rooms/:roomId`
- `POST /rooms/:roomId/evolve`
- `POST /rooms/:roomId/messages`
- `POST /rooms/:roomId/invite`
- `POST /rooms/:roomId/participation-mode`
- `POST /rooms/:roomId/suggestions`
- `POST /rooms/:roomId/suggestions/:suggestionId/apply`
- `POST /rooms/:roomId/suggestions/:suggestionId/dismiss`

## Auth and Capability Model

This milestone uses preview capabilities, not real auth.

- Creator requests send `Authorization: Bearer <OBLIQUE_CREATOR_TOKEN>`
- Audience requests send `X-Oblique-Invite: <invite token>`
- `POST /auth/demo-login` returns a **creator preview session** payload with explicit preview metadata

Viewer mode is derived server-side for every room response:

- `creator`
- `audience`
- `public`

Those capability flags determine whether the client may evolve, invite, toggle participation, or submit suggestions.

## Persistence Model

Preview persistence is libSQL-backed and uses:

- `rooms`
- `room_messages`
- `room_suggestions`
- `room_events`
- `invites`

Room detail is stored as structured JSON plus append-only child tables for the higher-churn surfaces.

## Build and Validation

```bash
npm run build -w @eno-machine/oblique-api
npm run lint -w @eno-machine/oblique-api
npm run test -w @eno-machine/oblique-api
```
