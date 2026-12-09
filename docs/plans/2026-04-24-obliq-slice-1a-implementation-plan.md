# Obliq Slice 1a Implementation Plan

## Summary

This plan turns the reviewed `Slice 1a` research into an implementation sequence for the
first real-auth phase of Obliq.

The work in this slice is not “all auth work forever.” It is the minimum implementation
that makes Obliq feel like a real app instead of a preview:

- real creator sign-in
- Google sign-in through Cognito
- registration / invite code gating for creator onboarding
- creator identity and room ownership tied to a real account
- visible `Oblique` -> `Obliq` rename on user-facing surfaces
- a narrow immersive threshold layer that improves first impression without becoming
  a dependency of core app controls

This slice intentionally preserves the current invite-based guest wedge. It does not
attempt to solve full collaboration, organizations, or a custom auth platform.

## Goal

Ship the first real-app entry layer for Obliq:

- creators can authenticate with Cognito, including Google federation
- creators can only activate access with a valid registration / invite code
- API mutations use real creator identity instead of preview tokens
- user-facing product language says `Obliq`
- the threshold experience feels intentional and branded

## Success Criteria

- creator sign-in works on staging using Cognito managed login and Google
- creator onboarding requires a valid registration / invite code
- a creator can sign in, re-enter later, and still see owned rooms
- creator-only API routes reject unauthenticated, invalid, and guest callers
- invite-based guest entry still works for the room wedge
- all visible entry/login/core-room branding says `Obliq`
- the portal entry experience feels authored, not generic managed-login glue
- preview login is no longer the primary path
- staging QA proves the end-to-end creator and guest flows

## Affected Packages

- `packages/oblique-web`
- `packages/oblique-api`
- `packages/oblique-contracts`
- `scripts/aws`
- `docs/deploy`
- `docs/plans`

## Current-State Summary

### What exists now

- `portal.obliq.so` is a static vanilla-JS SPA on Amplify
- `echo.obliq.so` is an Express API on ECS
- the SPA currently persists a preview creator session in local storage
- the API currently trusts a single preview bearer token for creator powers
- guest access already works via invite tokens
- room data already persists in Turso/libSQL

### What is not real enough yet

- creator identity is fake
- creator room ownership is effectively tied to `demoUser`
- preview login is still the main entry path
- visible branding still mixes `Oblique` and `Obliq`
- there is no registration-code gate for creator onboarding

## Architecture Decisions

### Auth system

- Use **Amazon Cognito user pools** as the auth and user-management system
- Use **authorization code + PKCE** for the SPA
- Use **Google** as the first federated identity provider through Cognito
- Do **not** add Auth.js in this slice

### Creator onboarding gate

- A creator must present a valid **registration / invite code** to activate Obliq access
- The gate is enforced at the **Obliq app-activation layer**, not by inventing a second
  identity system
- Cognito can authenticate identity; Obliq still controls who becomes an active creator

### Guest model

- Keep invite-link guest access in place for this slice
- Do not require guest accounts yet
- Do not allow invite guests to cross into creator capability

### Immersive scope

- Add a narrow threshold layer on entry/login
- Do not make Three.js or advanced WebGL a hard dependency for authentication,
  dashboard navigation, or room controls

## System Design

```text
  Creator Browser
      |
      | 1. enter registration code
      | 2. choose Google or email sign-in
      v
  Cognito Managed Login  <---->  Google
      |
      | 3. return with auth code
      v
  portal.obliq.so
      |
      | 4. PKCE token exchange
      | 5. activate Obliq creator access using registration code
      v
  echo.obliq.so
      |
      | 6. validate JWT
      | 7. redeem code / upsert creator / resolve room ownership
      v
  Turso/libSQL

  Guest Browser
      |
      | invite link
      v
  portal.obliq.so  ---- invite token ---->  echo.obliq.so
```

### Key rule

Once the JWT is issued, the API should not care whether the creator came through Google
or Cognito-native sign-in. It should only care about:

- valid issuer / audience / expiry
- creator activation exists in Obliq
- room ownership / capability checks pass

## Data Model Changes

Extend `oblique-api` persistence away from a single preview creator.

### New tables

- `creator_users`
  - `id`
  - `cognito_subject`
  - `email`
  - `display_name`
  - `auth_provider`
  - `activated_at`
  - `last_seen_at`
- `creator_registration_codes`
  - `id`
  - `code_hash`
  - `label`
  - `issued_by`
  - `issued_at`
  - `claimed_by_user_id`
  - `claimed_at`
  - `expires_at`
  - `revoked_at`
- `room_memberships` or equivalent ownership mapping
  - `room_id`
  - `user_id`
  - `role`

### Existing data migration

- stop assuming `demoUser.id` is the permanent creator
- existing seeded rooms on staging can be backfilled to the first activated creator
  or explicitly reseeded during rollout

## Interfaces And Files To Change

### Contracts

Update [packages/oblique-contracts/src/index.ts](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-contracts/src/index.ts):

- replace preview-only auth response assumptions with real session and user shapes
- add schemas for:
  - `CurrentSessionResponse`
  - `ActivateCreatorAccessInput`
  - `ActivateCreatorAccessResponse`
  - `VerifyRegistrationCodeInput`
  - `VerifyRegistrationCodeResponse`
- update viewer / ownership-related types if room payloads need explicit owner identity

Update [packages/oblique-contracts/src/index.test.ts](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-contracts/src/index.test.ts)
to cover the new schemas.

### API

Update or add in `packages/oblique-api/src`:

- [index.ts](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-api/src/index.ts)
  - replace preview-token auth checks with Cognito JWT validation middleware
  - add auth/session endpoints
  - add creator-activation endpoint using registration code
- [store.ts](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-api/src/store.ts)
  - persist creators, registration codes, and room ownership
  - resolve viewer/creator from real identity
- [fixtures.ts](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-api/src/fixtures.ts)
  - remove preview-creator assumptions from the primary path
- likely new files:
  - `cognito.ts`
  - `auth-middleware.ts`
  - `registration-codes.ts`
  - `auth.test.ts` or route smoke tests

### Web

Update `packages/oblique-web/src`:

- [app.js](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-web/src/app.js)
  - remove preview login as the primary entry
  - add registration-code entry state
  - add Cognito PKCE start/callback/session boot
  - add creator activation flow after callback
  - preserve invite guest route behavior
- [index.html](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-web/src/index.html)
  - visible rename to `Obliq`
  - entry metadata and threshold structure
- [styles.css](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-web/src/styles.css)
  - Obliq entry/login threshold treatment
  - branded code-entry states
  - fallback path when immersive layer is disabled
- [config.js](/Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-web/src/config.js)
  - Cognito config injection
- likely new helper module:
  - `auth.js` or `cognito.js`
- tests:
  - update smoke coverage
  - add auth/entry flow tests

### AWS / Deploy

Update or add in `scripts/aws`:

- extend [bootstrap-staging.sh](/Users/jeff/conductor/workspaces/eno-machine/jackson/scripts/aws/bootstrap-staging.sh)
  or add `bootstrap-obliq-auth.sh`
- update [render-oblique-web-config.mjs](/Users/jeff/conductor/workspaces/eno-machine/jackson/scripts/aws/render-oblique-web-config.mjs)
  to inject Cognito config
- update API deploy docs and env expectations

Update [docs/deploy/aws-staging.md](/Users/jeff/conductor/workspaces/eno-machine/jackson/docs/deploy/aws-staging.md):

- Cognito bootstrap steps
- Google IdP setup
- registration code seeding / issuance procedure
- staging verification steps

## Planned Endpoints

### Keep

- existing room and invite endpoints, with creator authorization updated

### Add

- `GET /auth/session`
  - validates bearer token
  - returns current Obliq creator profile and activation state
- `POST /auth/registration-codes/verify`
  - preflight check for registration code validity
- `POST /auth/creator/activate`
  - validates bearer token
  - redeems registration code
  - upserts creator user
  - returns current creator profile

### Remove From Primary UX

- `POST /auth/demo-login`
  - keep only as a staging-only escape hatch if still needed during transition
  - remove from normal entry copy and default flows

## Implementation Slices

### Slice A: Auth And Onboarding Foundation

Goal:

- establish Cognito config, JWT validation, and creator/registration-code persistence

Deliverables:

- Cognito env/config plumbed into SPA and API
- JWT validation middleware in API
- new creator and registration-code tables
- seed/CLI path for generating registration codes

Exit criteria:

- API can validate a Cognito token and reject invalid claims
- registration codes can be issued and verified

### Slice B: Creator Activation Flow

Goal:

- creator enters a registration code, signs in, and becomes an activated Obliq creator

Deliverables:

- code-entry UI
- PKCE auth boot/callback in SPA
- activation endpoint in API
- session bootstrap that resolves current creator

Exit criteria:

- valid code + valid Cognito sign-in activates creator access
- invalid or used code fails loudly and safely

### Slice C: Real Ownership And Route Protection

Goal:

- convert creator-only room actions from preview token assumptions to real identity

Deliverables:

- room creation and creator-only actions use real creator identity
- guest invite flow still works
- creator/guest boundaries are covered by tests

Exit criteria:

- creator can create/manage room with real auth
- guest cannot call creator-only routes

### Slice D: Visible Obliq Rename

Goal:

- remove visible `Oblique` branding from entry and core user-facing surfaces

Deliverables:

- title, header, entry copy, core room shell copy updated
- docs/demo script aligned for staging use

Exit criteria:

- visible rename audit passes on staging

### Slice E: Threshold Polish

Goal:

- improve the first impression without creating a rendering dependency

Deliverables:

- atmospheric entry treatment
- optional lightweight immersive layer
- clear non-WebGL fallback

Exit criteria:

- threshold feels intentional on desktop and mobile
- auth still works cleanly with immersive layer disabled

## Registration / Invite Code Plan

This is part of the implementation slice, not a follow-up.

### First version

- codes are issued manually or via a small admin/bootstrap script
- each code can be:
  - single-use
  - optional expiry
  - labeled for tracking
- code must be redeemed during creator activation

### Enforcement model

For this slice, Obliq access is gated at activation time:

- user can authenticate identity with Cognito
- user cannot become an active creator in Obliq without a valid code
- API creator endpoints require both:
  - valid JWT
  - activated creator record

This is the right first step because it preserves the current static-SPA architecture while
giving us real controlled onboarding.

## UI / UX Plan

### Entry flow

1. User lands on `portal.obliq.so`
2. User sees `Obliq` threshold surface
3. User enters registration code or opens invite flow
4. Creator chooses:
   - `Continue with Google`
   - `Continue with email`
5. After callback, creator is either:
   - activated and admitted
   - or returned to the code-gate flow with an explicit error

### State coverage

- loading: code verification, callback, activation, session restore
- empty: no rooms yet after first activation
- error:
  - invalid code
  - expired/used code
  - bad callback state
  - expired token
  - unauthorized creator route
- success: creator lands in rooms shell
- partial: auth valid but activation incomplete

## Test And Validation Plan

### Contracts

- build + tests for `oblique-contracts`
- cover new auth and activation schemas

### API

- build for `oblique-api`
- add route smoke tests for:
  - session bootstrap
  - creator activation
  - invalid JWT
  - wrong issuer/audience
  - guest blocked from creator-only routes
  - invalid/used/expired registration code

### Web

- build + smoke tests for `oblique-web`
- add flow tests for:
  - code entry
  - Cognito callback handling
  - creator session restore
  - expired session recovery
  - guest invite coexistence
  - visible Obliq copy

### Staging

- verify `portal.obliq.so` creator flow end to end
- verify Google sign-in path
- verify code-gated activation path
- verify guest invite path still works
- verify creator room ownership persists after reload and redeploy

### Required commands

```bash
npm run build -w @eno-machine/oblique-contracts
npm run test -w @eno-machine/oblique-contracts
npm run lint -w @eno-machine/oblique-contracts

npm run build -w @eno-machine/oblique-api
npm run test -w @eno-machine/oblique-api
npm run lint -w @eno-machine/oblique-api

npm run build -w @eno-machine/oblique-web
npm run test -w @eno-machine/oblique-web
npm run lint -w @eno-machine/oblique-web
```

After staging deploy:

- run `gstack /qa`
- run `gstack /review`

## Deploy And Rollout Impact

### New AWS resources/config

- Cognito user pool
- Cognito app client
- Cognito managed-login domain
- Google IdP credentials in Cognito
- SPA runtime config for Cognito
- API env vars for Cognito issuer/audience

### Secrets / config

- Google client ID / secret for Cognito federation
- Cognito user-pool identifiers and domain config
- registration-code issuance procedure for staging

### Rollout order

1. provision Cognito and Google federation
2. deploy API support for JWT validation + activation
3. seed at least one registration code
4. deploy SPA entry/auth changes
5. QA creator and guest flows on staging

## Failure Modes

| Area | Failure | Mitigation |
|---|---|---|
| Cognito callback | missing or invalid PKCE state | clear auth state and restart sign-in |
| JWT validation | wrong issuer/audience/env mismatch | reject loudly, log context, block creator access |
| Creator activation | code missing / invalid / used / revoked | explicit activation failure state, no silent fallback |
| Guest coexistence | guest inherits creator permissions | route-level authorization tests and explicit viewer capability checks |
| Ownership migration | seeded rooms remain tied to preview identity | backfill or reseed staging data during rollout |
| Visible rename | mixed `Oblique`/`Obliq` strings survive | staging rename audit before ship |
| Immersive layer | WebGL/performance issues block login | keep immersive layer optional and degradable |

## Rollback Notes

- if Cognito setup blocks progress, keep the reviewed plan but pause implementation before cutting partial auth UI
- if creator activation logic is unstable, fall back to staging-only preview login temporarily while keeping new code behind non-default paths
- if the immersive threshold causes regressions, disable it without rolling back auth
- if seeded room ownership migration is risky, reseed staging instead of forcing in-place repair

## Not In Scope

- full guest account system
- collaborator accounts and permissions
- organizations / teams / tenants
- custom-built auth UI replacing Cognito managed login in this slice
- full internal package/path rename from `oblique-*` to `obliq-*`
- making Three.js the primary room renderer
- moving the frontend to a new framework

## Recommended Next Step

Run the plan review stack on this implementation plan before coding:

- `gstack /plan-ceo-review`
- `gstack /plan-eng-review`
- `gstack /plan-design-review`
