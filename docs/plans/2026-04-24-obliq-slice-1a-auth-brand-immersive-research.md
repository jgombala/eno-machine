<!-- /autoplan restore point: /Users/jeff/.gstack/projects/jgombala-eno-machine/jgombala-gstack-skills-autoplan-restore-20260424-103238.md -->
# Obliq Slice 1a: Auth, User Management, Brand Rename, And Interactive Surface Research

## Summary

Before moving to `Slice 2: Dashboard And Room UX`, we need one explicit planning slice for the
parts of the product that determine whether this becomes a real app or remains a staging wedge.

Those questions are:

- how users actually authenticate
- how creators, guests, and future collaborators are represented and managed
- how visible product language changes from `Oblique` to `Obliq`
- whether a richer interactive layer like Three.js belongs in the wedge now or later

This document is a research-backed planning slice, not an implementation plan yet.

## Goal

Choose a credible path from preview auth to real app auth and user management, while protecting
the core wedge and avoiding an expensive detour.

## Success Criteria

- one auth direction is chosen for the next real-app phase
- the repo has a clear answer to `Auth.js vs Cognito vs mix`
- the first federated sign-in requirement is explicit: `Google via Cognito`
- creator sign-up gating is explicit: `registration / invite code required`
- the first user-management model is defined
- the visible `Oblique -> Obliq` rename scope is enumerated
- Three.js is placed either:
  - in the near-term wedge
  - or in a later immersive track
- the output is specific enough to become a reviewed implementation plan

## Affected Packages

- `packages/oblique-web`
- `packages/oblique-api`
- `packages/oblique-contracts`
- `scripts/aws`
- `docs/deploy`
- `docs/plans`
- visible product copy across repo docs and staging surfaces

## Current-State Summary

### What the codebase is today

- `oblique-web` is a static vanilla-JS SPA published to Amplify
- `oblique-api` is a standalone Express service on ECS
- there is no SSR framework and no existing full auth stack
- staging currently uses a saved creator preview session
- audience access is invite-token based

### Important architectural reality

This is not currently a Next.js or React-server app.

That matters because many modern auth choices assume:

- a framework-owned routing layer
- server-rendered session helpers
- framework-specific middleware and adapters

Obliq does not have those today.

## What Already Exists

- `packages/oblique-web/src/app.js` already has a working entry flow, local session restore,
  invite propagation, and route handling that can be reused as the shell for a real sign-in
  transition.
- `packages/oblique-api/src/index.ts` already has creator-only and invite-based boundaries in
  concept, even though the current creator token is a preview token instead of a real identity.
- AWS staging already exists for the actual deployment shape:
  - `portal.obliq.so` on Amplify
  - `echo.obliq.so` on ECS/ALB
- Route53, ACM, ALB, Amplify, ECS, ECR, and staging deploy scripts are already proven, so
  `Slice 1a` does not need to invent a new hosting model.
- `DESIGN.md` already defines the room-first product model, minimal landing surface, and
  atmospheric shell rules. This plan should align to that instead of introducing a parallel
  visual language.

## Dream State Delta

```
CURRENT STATE                    THIS PLAN                         12-MONTH IDEAL
preview creator token     --->   real creator identity      --->  durable creator accounts,
invite-only guest access         via Cognito + Google             trusted collaborators,
visible Oblique/Obliq mix        visible Obliq rename             room ownership, rich portal UX,
static shell, prototype feel     immersive layer scoped           and a room experience that feels
                                  but non-blocking                authored rather than prototyped
```

## Research Questions

### 1. Auth system fit

- should real auth live inside the current AWS topology with Cognito?
- should auth be brokered through Auth.js in Express?
- should we mix Cognito identity with Auth.js session handling?

### 2. User-management scope

- what is the minimum real user model for the wedge?
- what roles exist first?
- what should remain invite-token-based vs account-based?

### 3. Brand transition

- what user-visible strings must change from `Oblique` to `Obliq` now?
- what internal package names can remain for the moment?

### 4. Immersive surface

- should Three.js be used in the wedge immediately?
- if yes, where?
- if not, what lower-risk motion/atmosphere path should be used first?

## Option Analysis

### Option A: Auth.js as the primary auth system

What it means:

- add `@auth/express` to the Express API
- own session, providers, callbacks, and adapters in-app
- build or host the UI ourselves

Pros:

- app-level flexibility
- custom sign-in experience from day one
- works with Express in principle

Cons:

- poor fit with the current static-SPA + separate-API topology
- pushes us toward building and owning more auth infrastructure sooner
- does not naturally unify with current AWS hosting and deploy decisions
- likely expands scope into session storage, token bridging, callback routing, provider plumbing, and custom auth UX all at once

Assessment:

- possible
- not the best first real-app move for this repo as it exists today

### Option B: Amazon Cognito as the primary auth and user system

What it means:

- create a Cognito user pool for Obliq
- use OAuth/OIDC authorization code flow with PKCE for the public SPA
- use Cognito managed login or Cognito-hosted auth endpoints first
- enable Google as the first federated identity provider through Cognito
- validate Cognito JWTs in `oblique-api`
- use groups and/or custom attributes for early role management

Pros:

- strong fit with current AWS topology
- works with a static SPA and separate API
- gives us real auth, sessions, and user lifecycle without introducing a new framework
- gives us Google sign-in without adding a second auth system
- supports custom scopes and resource-server style API authorization later
- gives a path to managed users, groups, and email verification

Cons:

- managed login UX can feel generic unless we intentionally style around it
- custom app-like auth UX is weaker at first than a fully custom flow
- Cognito complexity grows if we over-model tenants/roles too early

Assessment:

- best fit for the current architecture
- best default recommendation for Slice 1a

### Option C: Mix Cognito and Auth.js

What it means:

- use Cognito as the identity provider
- still run Auth.js in Express or another app layer for local session brokering

Pros:

- could enable more custom auth UX over time
- may help if the app later moves to a framework that benefits from Auth.js session helpers

Cons:

- adds two auth systems before the first one is even proven
- creates token and session boundary complexity we do not need yet
- gives us the operational cost of both systems without near-term wedge benefit

Assessment:

- not recommended for the current phase
- only worth revisiting if the frontend architecture changes materially

## Recommendation

Choose `Amazon Cognito` as the primary auth and user-management system for the first real-app auth slice.

Do **not** use Auth.js in the first real-auth implementation.

Reason:

- Cognito fits the current static SPA + Express API + AWS deploy model directly
- it gets us real users and real auth without forcing a framework migration
- it can federate Google sign-in while standardizing backend auth on Cognito-issued tokens
- it lets us protect the wedge instead of spending the next phase building auth plumbing

## CEO / Autoplan Decision

Autoplan reviewed this in `HOLD SCOPE`.

Reason:

- the research slice is already asking the right question
- the main risk is not lack of ambition, it is auth and UX sprawl before the core room wedge is truthful
- this plan should harden the migration path, not turn into a full product rewrite

## System Architecture

### Baseline target

```text
  Creator Browser
      |
      | 1. sign in / sign up
      v
  Cognito Managed Login  <---->  Google
      |
      | 2. PKCE code exchange
      v
  portal.obliq.so (SPA on Amplify)
      |
      | 3. Bearer access token
      v
  echo.obliq.so (oblique-api on ECS)
      |
      | 4. JWT validation + creator authorization
      v
  Turso / room data

  Guest Browser
      |
      | invite link
      v
  portal.obliq.so  ---- invite capability ---->  echo.obliq.so
```

### Auth boundary rules

- Cognito is the only issuer of real creator auth for this slice.
- Google is a federated entry path into Cognito, not a second backend auth system.
- `oblique-api` authorizes from Cognito claims plus room ownership/capability rules.
- invite capability remains a separate, explicit low-friction guest path during the transition.

## Data Flow And Shadow Paths

### Creator happy path

```text
  Open portal
    -> choose "Continue with Google" or Cognito login
    -> Cognito authenticates user
    -> SPA receives code, exchanges with PKCE
    -> SPA stores session
    -> API calls include access token
    -> API validates JWT, resolves creator identity
    -> creator opens or creates room
```

### Shadow paths

- `nil path`: callback is missing code/state -> clear session, route back to entry, show explicit auth failure copy
- `empty path`: Cognito returns valid user but missing display name -> derive safe fallback and force profile completion later
- `error path`: token expired / JWT invalid / Cognito unavailable -> clear local session, preserve intent, route back to login with recoverable message
- `guest coexistence path`: invite guest enters without creator auth and must never inherit creator capabilities

## State Machine

```text
  PREVIEW_ONLY
      |
      | ship Slice 1a implementation
      v
  CREATOR_AUTH_REAL / GUEST_INVITE_LEGACY
      |
      | optional later expansion
      v
  CREATOR_AUTH_REAL / GUEST_AUTH_OPTIONAL

  Invalid transition:
  PREVIEW_ONLY -> full multi-role account system in one slice
  Prevented by scope: creator + audience only, no org model, no collaborator console
```

## Proposed Auth Architecture

### Phase 1: First real auth slice

- Cognito user pool
- authorization code grant with PKCE for the SPA
- Cognito managed login or lightly branded hosted auth
- Google sign-up and sign-in enabled through Cognito federation from day one
- creator account creation gated by a registration / invite code
- `oblique-web` receives tokens and stores session state appropriately
- `oblique-api` validates JWT access tokens
- creator identity becomes a real user account, not a preview token
- preview login is removed from the primary path and retained only behind an explicit staging-only escape hatch if needed

### Phase 2: First real authorization model

- define API scopes for Obliq resource access
- use Cognito groups and claims for role checks
- begin replacing preview-only assumptions in `oblique-api`

### Phase 3: Expanded app UX

- decide whether custom auth UI is worth building beyond Cognito managed login
- only revisit Auth.js if the app architecture changes enough to justify it

## Proposed Minimum User Model

The first real user-management model should stay narrow.

### Roles

- `creator`
- `audience`

Not yet:

- collaborator
- moderator
- admin console user
- organization / tenant owner

### Entities

- `user`
  - Cognito-backed identity
  - stable user ID
  - display name
  - email
  - provider metadata sufficient to distinguish Cognito-native vs Google-federated sign-in
- `room membership` or `room capability`
  - creator-owned room
  - invited guest access

### Wedge rule

Only the creator needs a real account in the first real-app phase.

Creator sign-up should be code-gated in the first real-app phase. A valid registration /
invite code unlocks creator account creation, including Google-federated entry.

Audience can remain invite-link-first initially, with optional lightweight account creation later.

That keeps the wedge:

- creator has continuity and ownership
- guests still get low-friction entry

## API Authorization Direction

For the first real-app phase:

- `oblique-api` should validate Cognito JWT access tokens
- creator-only endpoints should require authenticated creator claims
- invite-based guest capabilities can coexist during the transition
- the API should not care whether the creator authenticated locally or through Google once Cognito has issued the token
- creator onboarding should additionally require a valid registration / invite code before first-use account activation completes

Later:

- add Cognito resource server scopes for protected API actions
- decide whether invite access eventually becomes token exchange or stays link-scoped

## Minimal Implementation Sequence

1. Provision Cognito user pool, app client, managed-login domain, and Google IdP config.
2. Add registration / invite code issuance and verification flow for creator onboarding.
3. Add SPA auth boot flow for Cognito PKCE and replace preview-login entry copy with real sign-in language.
4. Add JWT validation middleware to `oblique-api` and convert creator-only endpoints off the preview token.
5. Preserve invite-based guest flows during the migration.
6. Rename visible UI and staging copy from `Oblique` to `Obliq`.
7. Add a narrow immersive layer only after the real entry/auth path is working.

## Brand Rename Plan

Visible user-facing language should move from `Oblique` to `Obliq` now.

### Rename now

- login / entry copy
- dashboard / room labels
- page titles
- README and deploy docs where the product name is user-facing
- staging-facing docs and demo script

### Rename later

- npm package names
- internal class names like `ObliqueStore`
- repo paths such as `packages/oblique-*`
- environment variables like `OBLIQUE_CREATOR_TOKEN`

Reason:

- visible brand consistency matters now
- internal package renames are broader repo churn and do not improve the wedge directly

## Three.js Recommendation

Three.js should be treated as an **immersive layer**, not as a prerequisite for real auth or basic app credibility.

### Recommended near-term use

Use Three.js only in narrow, high-leverage places:

- marketing / landing atmosphere
- login / threshold scene treatment
- room portal transitions

Do not make Three.js load-bearing for:

- authentication
- dashboard usability
- core room controls
- accessibility-critical state presentation

### Why

Three.js can create strong threshold and portal effects, but it also introduces:

- rendering complexity
- mobile performance risk
- fallback requirements for unsupported or weak devices

This repo has not yet proven the basic real-app auth and user model. That work is more foundational than immersive rendering.

### Recommended stance

- yes to exploring Three.js
- no to making it part of the auth/user-management slice itself
- treat it as a separate immersive track that enhances the wedge after the auth direction is locked

## Design Scope Assessment

- Initial design completeness: `5/10`
- Target after this review: `9/10`

Biggest gaps the initial draft had:

- it chose an auth provider but did not define the user-visible entry sequence
- it did not specify how real auth coexists with invite-based guest participation
- it mentioned Three.js without clearly keeping it off the critical path
- it did not explicitly convert the visible brand from `Oblique` to `Obliq`

## Interaction State Coverage

| Feature | Loading | Empty | Error | Success | Partial |
|---|---|---|---|---|---|
| Entry / login | threshold copy and progress state | no remembered session, clean entry CTA | auth failed, expired callback, provider unavailable | creator lands in owned room shell | auth valid but profile display name incomplete |
| Creator room list | shell loads rooms with calm skeleton | no rooms yet, prompt to create first room | token invalid or API unavailable | rooms render as doors / portals | rooms load but one room is stale or inaccessible |
| Invite guest room entry | route resolves invite state | invite no longer valid | invite token rejected or room missing | guest enters room with lightweight participation | guest can view room but suggestions disabled |
| Session restore | soft restore indicator | nothing to restore | stale token or revoked session | creator restored into prior context | restore succeeds but intent route must be replayed |

## User Journey And Emotional Arc

| Step | User Does | User Feels | Plan Response |
|---|---|---|---|
| 1 | Lands on `portal.obliq.so` | curious, slightly uncertain | minimal threshold surface, clear identity, no fake demo framing |
| 2 | Chooses Google or email sign-in | trust check | real auth language, explicit continuity and ownership |
| 3 | Returns from Cognito | momentary vulnerability | clear loading / rescue states, no ambiguous spinner limbo |
| 4 | Sees rooms / creates first room | agency | room-first shell, doors not dashboard cards |
| 5 | Invites guest | generosity / authorship | invite stays lightweight and creator-controlled |
| 6 | Re-enters later | confidence | real continuity across sessions, not preview fakery |

## Responsive And Accessibility Requirements

- auth threshold must remain usable without WebGL or advanced motion
- primary sign-in actions must remain obvious on mobile without hidden hover-only affordances
- touch targets minimum `44px`
- room/door navigation must support keyboard traversal and visible focus states
- auth and invite failures must render text, not only color or animation
- immersive layer must degrade gracefully on low-power or unsupported devices

## Error And Rescue Registry

| Method / Codepath | What can go wrong | Rescued? | Rescue action | User sees |
|---|---|---:|---|---|
| creator sign-up gating | registration code missing / invalid / already used | Y | reject onboarding and return to gated entry | explicit access-code required message |
| SPA auth callback | missing `code` or `state` | Y | clear transient auth state and restart login | explicit sign-in failed message |
| SPA token exchange | Cognito token exchange fails | Y | clear local auth state, preserve intent, retry from entry | recoverable auth error |
| API JWT validation | token expired / invalid audience / bad issuer | Y | reject request, force sign-out on client | session expired |
| Google federation | Google provider unavailable | Y | fall back to Cognito-native login | alternate sign-in path |
| guest invite resolve | invite token missing / invalid / revoked | Y | return explicit guest authorization error | invite no longer valid |
| brand rename rollout | mixed `Oblique` and `Obliq` strings remain visible | Y | visible rename audit before ship | consistent visible brand |

## Failure Modes Registry

| Codepath | Failure mode | Rescued? | Test? | User sees? | Logged? |
|---|---|---:|---:|---|---:|
| creator onboarding | valid Google sign-in but missing registration code | Y | Y | gated access message | Y |
| SPA auth boot | stale PKCE verifier | Y | Y | restart login with message | Y |
| API creator auth | JWT from wrong client or env | Y | Y | authorization failed | Y |
| invite coexistence | guest path accidentally allowed creator-only action | N | N | possible silent privilege bug | N |
| Google federation | provider returns email with incomplete mapped attrs | Y | Y | profile fallback path | Y |
| visible rename | one surface still says `Oblique` | Y | Y | visible inconsistency only | Y |

Critical note:

- `invite coexistence` is the highest-risk gap in this slice and must be covered by route-level authorization tests before implementation is considered complete.

## Proposed Slice 1a Deliverables

### Decision deliverables

- auth decision record: `Cognito first`
- user-model decision record
- visible `Oblique -> Obliq` rename inventory
- Three.js placement decision

### Technical planning deliverables

- Cognito integration architecture
- token validation plan for `oblique-api`
- migration plan from preview session to real creator auth
- phased invite coexistence plan

### UX/design deliverables

- login flow truth model
- post-auth room entry flow
- Obliq rename style and copy rules for visible surfaces
- immersive-surface scope definition for potential Three.js work

## Test And Validation Addendum

- contract tests for auth/session response shape once preview auth is replaced
- SPA flow tests for:
  - creator registration / invite code entry
  - creator Google sign-in initiation
  - creator session restore
  - expired session recovery
  - guest invite coexistence
- API smoke tests for:
  - creator-only endpoints reject unauthenticated and guest callers
  - valid Cognito creator token is accepted
  - invalid issuer / audience is rejected
- visible rename audit across:
  - page title
  - login / entry copy
  - room shell labels
  - staging docs and demo script
- manual staging proof on `portal.obliq.so` and `echo.obliq.so`

## Interfaces And Files Likely To Change In The Next Implementation Plan

- `packages/oblique-web/src/app.js`
- `packages/oblique-web/src/index.html`
- `packages/oblique-web/src/styles.css`
- `packages/oblique-api/src/index.ts`
- `packages/oblique-api/src/store.ts`
- `packages/oblique-contracts/src/index.ts`
- AWS deploy scripts and docs for Cognito-related config

Likely new infrastructure/config:

- Cognito user pool
- app client
- domain / managed login config
- Google IdP configuration in Cognito
- API token validation configuration

## Validation Plan

For the eventual implementation plan, validation must include:

- local auth flow proof
- staging auth flow proof
- creator continuity across sessions
- creator-only API protection
- invite-based audience continuity where still intended
- explicit fallback behavior when auth is unavailable or expired
- rename audit on visible surfaces

## Rollout And Deploy Impact

- new AWS auth infrastructure will be required
- `portal.obliq.so` login flow will change materially
- `echo.obliq.so` authorization checks will change materially
- staging docs must add Cognito bootstrap, callback, and token-validation details

## Failure Modes

| Area | Failure | Mitigation |
|---|---|---|
| Auth direction | choose a system that fights the current architecture | prefer Cognito because it fits static SPA + Express + AWS |
| User model | over-model roles too early | creator + audience only at first |
| Brand rename | mix `Oblique` and `Obliq` visibly | separate visible rename now from internal rename later |
| Three.js | burn sprint time on spectacle before basics | keep Three.js out of the auth-critical path |
| Authorization | collapse invite flow while adding real auth | explicitly support coexistence during the transition |

## Rollback Notes

- if Cognito integration scope expands too far, fall back to a narrower creator-only auth slice
- if managed login UX is too generic for the wedge, keep Cognito as the identity system and revisit a custom UI later
- if Three.js threatens core delivery, defer it to a separate immersive track

## NOT In Scope

- collaborator accounts or multi-user workspace management
- organization / tenant modeling
- custom-built auth UI that replaces Cognito managed login in this slice
- guest account creation as a requirement for first ship
- moving the frontend to Next.js or another SSR framework
- making Three.js the primary room renderer or a dependency of core room controls
- internal package/path/env-var rename from `oblique-*` to `obliq-*`

## Sources

Primary sources used for this research:

- Auth.js overview and Express support: https://authjs.dev/
- Amazon Cognito PKCE for authorization code grant: https://docs.aws.amazon.com/cognito/latest/developerguide/using-pkce-in-authorization-code.html
- Amazon Cognito authorization models: https://docs.aws.amazon.com/cognito/latest/developerguide/authentication-flows-public-server-side.html
- Amazon Cognito managed login: https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-app-integration.html
- Amazon Cognito social identity providers: https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-social-idp.html
- Amazon Cognito scopes and resource servers: https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-define-resource-servers.html
- Amazon Cognito user management: https://docs.aws.amazon.com/cognito/latest/developerguide/managing-users.html
- Amazon Cognito groups: https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-user-groups.html
- Amazon Cognito custom attributes: https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-attributes.html
- Amazon Cognito user-pool overview: https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools.html
- Configuring a Cognito domain: https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-assign-domain.html
- Three.js fundamentals: https://threejs.org/manual/en/fundamentals.html
- Three.js WebGL capability checks: https://threejs.org/docs/pages/WebGL.html

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 4 | CLEAR | mode: `HOLD_SCOPE`, 0 critical gaps |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | — | — |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 4 | CLEAR | 4 issues, 0 critical gaps |
| Design Review | `/plan-design-review` | UI/UX gaps | 4 | CLEAR | score: 5/10 -> 9/10, 6 decisions |

**UNRESOLVED:** 0
**VERDICT:** CEO + ENG + DESIGN CLEARED via `/autoplan` — ready to turn into the implementation plan for `Slice 1a`.
