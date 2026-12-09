# Plans

Store committed execution plans for non-trivial work in this directory.

## Naming

Use:

`YYYY-MM-DD-short-slug.md`

Example:

`2026-04-22-oblique-room-staging-flow.md`

## When to add a plan

Create a committed plan for:

- multi-file changes
- multi-package changes
- public interface changes
- service behavior changes
- deploy-impacting changes
- unclear bugs or regressions

## Required sections

Each plan should include:

- goal and success criteria
- affected packages
- current-state summary
- interfaces and files to change
- test and validation plan
- rollout or deploy impact
- failure modes and rollback notes

Use `.context/` only for temporary notes. Do not rely on `.context/` for durable execution plans.
