# Eno Machine Agent Workflow

This file is the canonical SDLC contract for Codex and other `AGENTS.md`-aware agents working in this repository.

`CLAUDE.md` is a compatibility shim for Claude-family agents.
`DESIGN.md` is the canonical source for visual and UI decisions.

## Repository Overview

- This repo is a brownfield npm workspaces monorepo.
- Canonical base branch: `main`.
- Real source of truth for new work: `origin/main`.
- Ceremony level: medium.
- Publish target: service deploy.

### Primary Packages

- `packages/drift` - Drift engine, a GPL-3.0 JSON/HTTP microservice that schedules patterns and emits OSC to SuperDirt.
- `packages/oblique-api` - Oblique API service package.
- `packages/oblique-contracts` - Shared Oblique contracts and schemas.
- `packages/oblique-web` - Oblique web prototype and user-facing surface.
- `packages/oblique` - Placeholder only. Do not put new runtime code here.

### Licensing

- The root repository is license-split.
- `packages/drift` is GPL-3.0 and must preserve attribution, provenance, and clean-room discipline.
- When changing `drift`, keep GPL headers, NOTICE expectations, and Tidal-informed provenance intact.

## Workflow Entrypoint

For trivial single-file or clearly bounded fixes:

1. Inspect the affected package and existing implementation.
2. Implement directly.
3. Run package-local validation.
4. Escalate to the full review flow if the change turns out to be riskier than expected.

For any of the following, create a committed plan first:

- multi-file change
- multi-package change
- public interface change
- service behavior change
- deploy-impacting change
- unclear bug or root-cause situation

### Planning Order

Preferred planning order:

1. Use the `create-plan` skill if it is installed locally.
2. Otherwise use native Codex Plan Mode.
3. Save the resulting plan to `docs/plans/YYYY-MM-DD-slug.md`.
4. For multi-package, deploy-impacting, risky, or user-facing work, run the committed plan through the relevant gstack plan-review skill before implementation:
   - `gstack /plan-eng-review` for architecture, execution, and test rigor
   - `gstack /plan-design-review` for UI, UX, and visual direction
   - `gstack /plan-ceo-review` when scope, ambition, or product framing should be challenged

Default fallback when `create-plan` is unavailable:

1. Draft the first-pass plan in native Codex Plan Mode.
2. Commit the plan to `docs/plans/`.
3. Use the relevant gstack plan-review skill as the heavier review layer when the work justifies it.

The workflow must remain usable if `create-plan` is unavailable. gstack plan-review skills are a fallback and review layer, not a requirement for every small task.

## Plan Artifact Contract

Every committed plan in `docs/plans/` must include:

- goal and success criteria
- affected packages
- current-state summary
- interfaces and files to change
- test and validation plan
- rollout or deploy impact
- failure modes and rollback notes

Use committed `docs/plans/*` for durable execution plans.
Use `.context/` only for temporary session notes.

## Brownfield Rules

- Search existing code before introducing new abstractions.
- Preserve package boundaries unless the plan explicitly calls for crossing them.
- Prefer extending current scripts, contracts, and package surfaces over inventing parallel ones.
- Do not put new code in placeholder paths such as `packages/oblique/`.
- Avoid repo-wide refactors unless they are separately planned and justified.
- For `drift`, favor behavioral compatibility and parity over aesthetic rewrites.

## Validation Gates

### Root Commands

Repo-wide validation commands:

```bash
npm run build
npm run test
npm run lint
```

### Package-Local Examples

```bash
npm run build -w @eno-machine/drift
npm run test -w @eno-machine/drift
npm run lint -w @eno-machine/drift

npm run build -w @eno-machine/oblique-api
npm run build -w @eno-machine/oblique-contracts
npm run build -w @eno-machine/oblique-web
```

### Package Maturity Policy

`packages/drift`

- strict gates required
- `build`, `test`, and `lint` are mandatory before review or ship
- behavior-sensitive or parity-sensitive changes must run targeted benchmark or parity checks when relevant

`packages/oblique-contracts`

- `build` is mandatory
- add tests whenever schema or contract behavior becomes non-trivial
- if downstream packages depend on the changed contract, validate them too

`packages/oblique-api`

- `build` is mandatory
- placeholder test scripts are not durable evidence of safety
- real feature work should add at least route or schema smoke tests

`packages/oblique-web`

- respect `DESIGN.md`
- static smoke or build validation is required
- user-facing changes require staging QA before ship

## gstack Usage Policy

Use `gstack /investigate` when:

- the bug cause is unclear
- a fix has already failed once
- the behavior looks regressive or stateful

Use `gstack /review` when:

- any `drift` code changes
- any multi-package change
- any release or deploy-impacting change
- any non-trivial API or contract change

Use `gstack /qa` when:

- `oblique-web` changes are user-visible
- API and UI behavior needs staging verification

Use `gstack /ship` when:

- local validation is green
- the required review is complete
- the branch is ready for PR creation

Use `gstack /setup-deploy` once deployment details are known and stable.

Use `gstack /land-and-deploy` only after deploy config exists.

Use `gstack /document-release` when shipped behavior changes docs, API usage, or package operation.

## Publish Definition

Because the publish target is service deploy, "published" means:

- merged to `main`
- deployed to the service runtime
- health-checked after deploy

"Published" does not mean npm publication by default.

## Day-to-Day Workflow

### Small Single-Package Fix

1. Start from a fresh branch off `origin/main`.
2. Inspect the affected package.
3. Implement directly.
4. Run package-local validation.
5. If the change touches `drift` or is otherwise risky, run `gstack /review`.
6. Run `gstack /ship`.

### Multi-File or Multi-Package Feature

1. Create a committed plan in `docs/plans/`.
2. Implement in slices, package by package.
3. Run root validation.
4. Run `gstack /review`.
5. If UI is involved, deploy to staging and run `gstack /qa`.
6. Run `gstack /ship`.

### Unclear Regression

1. Run `gstack /investigate`.
2. Confirm root cause.
3. Create a committed plan if scope is non-trivial.
4. Implement the fix.
5. Run affected package checks.
6. Run `gstack /review`.
7. Ship normally.

### User-Facing Oblique Change

1. Plan first if the work is cross-file or cross-package.
2. Follow `DESIGN.md`.
3. Implement.
4. Run root and package checks.
5. Deploy to staging.
6. Run `gstack /qa`.
7. Fix findings.
8. Run `gstack /ship`.

## Enforcement Scenarios

`drift` pattern engine change

- requires strict `build` / `test` / `lint`
- requires `gstack /review`
- requires parity or behavior checks when semantics change

`oblique-contracts` schema change

- requires `build`
- requires downstream impact validation
- requires `gstack /review` if API or web depends on it

`oblique-api` endpoint change

- requires `build`
- should add or expand smoke tests
- requires `gstack /review`

`oblique-web` UI change

- requires `DESIGN.md` compliance
- requires staging QA with `gstack /qa`

full release

- local checks green
- required gstack gates complete
- PR created via `gstack /ship`
- deploy plus post-deploy verification after deploy config exists

## Immediate Repo Hardening Priorities

1. Rebase or recreate new workspaces from `origin/main`.
2. Add real CI for root `build`, `test`, and `lint`.
3. Replace placeholder `test` and `lint` scripts in `oblique-*` with real checks.
4. Configure deploy with `gstack /setup-deploy`.
5. Keep this `AGENTS.md` file as the standard operating contract for future sessions.
