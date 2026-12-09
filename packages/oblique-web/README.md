# Oblique Web

`@eno-machine/oblique-web` is the creator-facing SPA for the current Oblique milestone. It is intentionally simple:

- vanilla JavaScript
- hash routing
- static build output
- runtime config injected before the app boots

The current flow is:

- creator preview entry
- room dashboard
- room creation from starters or freeform prompts
- slug-based room routes
- creator evolve / message / invite actions
- audience invite entry
- creator-controlled suggestion review

Important staging note:

- the current entry flow is a **creator preview session**, not full account auth
- the browser stores that preview session locally so the creator can leave and re-enter the staged app
- guests still enter directly via invite links

## Local Development

From the repo root:

```bash
npm run dev:oblique:web
```

This serves `src/` at `http://localhost:4173`.

Run the API separately:

```bash
npm run dev:oblique:api
```

## Runtime Config

The app reads `window.__OBLIQUE_CONFIG__` from `src/config.js` before loading `app.js`.

Default local config:

```js
window.__OBLIQUE_CONFIG__ = {
  apiBase: "http://localhost:3001",
  appBaseUrl: "http://localhost:4173",
};
```

For staging, publish a config file with the hosted values instead of rebuilding the app bundle.

## Routes

Current route contract:

- `#/login`
- `#/rooms`
- `#/rooms/<slug>`

Invite/share links use:

- `#/rooms/<slug>?invite=<inviteId>`

## Build and Validation

```bash
npm run build -w @eno-machine/oblique-web
npm run lint -w @eno-machine/oblique-web
npm run test -w @eno-machine/oblique-web
```

`npm run build` copies the static app into `dist/`.
