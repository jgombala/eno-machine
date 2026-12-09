# Portal Favicon And Console Triage

## Goal and Success Criteria

Goal: remove the app-owned favicon 404 from `portal.obliq.so` and confirm whether the remaining async listener console error belongs to the site or to the browser environment.

Success criteria:
- `portal.obliq.so` serves an explicit favicon asset instead of returning `404` for the browser favicon request
- the web package build stays green
- the deployed portal includes the favicon reference
- the async listener error is either fixed in app code or documented as external noise with evidence

## Affected Packages

- `packages/oblique-web`

## Current-State Summary

- The deployed SPA HTML has no `<link rel="icon">`, so Chrome falls back to requesting `/favicon.ico`, which currently returns `404`.
- The oblique web bundle does not use `chrome.runtime`, browser extension messaging, or any equivalent async listener API.
- The repeated `A listener indicated an asynchronous response by returning true...` error is therefore likely emitted by a browser extension rather than by site code.

## Interfaces and Files to Change

- `packages/oblique-web/src/index.html`
- `packages/oblique-web/src/favicon.svg`

## Test and Validation Plan

- run `npm run build -w @eno-machine/oblique-web`
- fetch deployed HTML and confirm it references the favicon asset
- fetch the deployed favicon asset and confirm it returns `200`

## Rollout or Deploy Impact

- requires a portal redeploy to Amplify so the asset and HTML change reach `portal.obliq.so`

## Failure Modes and Rollback Notes

- If the favicon path is wrong, the browser will continue requesting the fallback icon path and still show a `404`.
- Rollback is low risk: remove the favicon asset and HTML link, then redeploy the previous bundle.
