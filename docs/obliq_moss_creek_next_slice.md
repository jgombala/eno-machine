# Moss Creek next slice

Plan for review · December 4, 2026

**Target experience.** Enter Moss Creek, fill the browser with the scene, and optionally go fullscreen across a monitor. Shape the performance with the Creek Voices instrument panel or an interpreted text morph. Send a room invite, review a guest’s suggestion, and hear the approved change together.

[First playable room](obliq_first_playable_build_plan.md) · [World engine blueprint](obliq_world_engine_blueprint.md) · [Pre-build code walkthrough](obliq_codebase_walkthrough.md)

## What Moss Creek does today

The text field uses a local keyword matcher to select one of three authored moods. Typing “cold rain” selects Cold rain. The preview and apply flow sends that mood ID to the AudioWorklet. The Rust/WASM engine changes the rack texture on a bar boundary and the score on a phrase boundary. Its seeded composer is real and evolving, and its visual feedback uses live pixels. Text interpretation and music generation both run locally in this version. The browser makes no LLM request for a morph.

[Keyword matcher](../packages/oblique-web/src/room/room-view.js#L34) · [Preview and apply](../packages/oblique-web/src/room/room-view.js#L353) · [Engine scheduling](../packages/oblique-engine/src/lib.rs#L56)

## 1. Immersive room and controls

| Mode | Behavior |
| --- | --- |
| **Room** | The current stage with room navigation, prompt form, and Creek Voices panel. |
| **Immersive** | Fill the available browser viewport with the stage and hide Obliq’s navigation and panels. A small, summonable overlay offers Creek Voices, sound, fullscreen, and exit. Touch and keyboard users have explicit ways to reveal it. |
| **Fullscreen** | A distinct button asks the browser to put the same stage on the monitor using `requestFullscreen()`. Track `fullscreenchange` so the display reflects the actual state. Browser Escape returns to Immersive. If the browser or embed denies fullscreen, retain Immersive and offer opening the room in a standalone tab. Test the standalone browser and the Codex in-app browser separately. [Fullscreen API and Permissions Policy](https://fullscreen.spec.whatwg.org/) |

Keep the stage canvas, AudioContext, worklet, playhead, and shared connection mounted across display changes. Reuse the existing CSS + Fullscreen API pattern from the main demo. Keep a single small display-mode control for the playable room and put display-only state in that room’s view.

Proposed keyboard defaults while the stage has focus are **I** for Immersive, **F** for browser fullscreen, **M** for local mute, and **Esc** to dismiss the panel or leave Immersive. Use native focus and Escape behavior while the document is fullscreen. Arrow keys adjust the focused slider. Game-style shortcuts suspend while a text field, slider, or dialog has focus, and browser-level shortcuts remain available. Keep mouse look and parallax as they are. Start with pointer drag and touch on the dials. An explicit, optional **Shift-drag** performance gesture on the stage can map X/Y to Brightness and Space after the dials feel right.

**Acceptance.** Toggle Room → Immersive → Fullscreen → Immersive while listening. The same playhead and AudioContext continue, panels are reachable by keyboard and touch, and focus returns to the initiating control. Exercise a fullscreen denial in browser tests.

[Existing main demo fullscreen control](../packages/oblique-web/src/app.js#L564) · [Persistent audio adapter](../packages/oblique-web/src/room/audio.js#L4)

## 2. Creek Voices becomes a playable rack

Keep the waveform scope as feedback. Give the controls musical names and make the current value visible and keyboard-adjustable. Use one rack manifest with typed controls, units, ranges, defaults, and legal automation rates. Extend the existing rack and worklet interface. The rack remains the source of audible control values, which the panel reads back.

| Control | First behavior | Timing |
| --- | --- | --- |
| **Brightness** | Low-pass cutoff over the rack’s musical range. | Smoothed while dragging. |
| **Space** | Reverb wet/dry amount around the current preset. | Smoothed while dragging. |
| **Wave shape** | Scan the wavetable while displaying the selected shape. | Smoothed while dragging. |
| **LFO** | Depth dial and a tempo-synced division selector, including the existing dotted-quarter rhythm. | Depth is continuous. Division changes at a bar, preserving phase where practical. |
| **Groove** | Amount of seeded microtiming on eligible hits. | Next bar. Keep downbeats and note ordering intact. |
| **Instruments** | Enable and mute the rack’s existing layers, with one optional authored voice such as a bell. The room composer supplies the new layer’s notes. | Enter at a bar or phrase boundary and fade out tails naturally. |

Implement one validated control path for text, dials, and optional gestures. In a local room, send a bounded target to the worklet immediately. In a shared room, the host’s gestures become short, sequenced, timestamped updates, with an authoritative start frame and smoothed playback on every client. Coalesce pointer updates, allow one active writer per control in the first release, and commit the last value of each gesture. Keep local mute and camera controls individual to each listener. A manual setting owns its specific control until a later approved change explicitly updates it. Read back the effective value when the visual loop adds bounded modulation.

**Acceptance.** A drag changes timbre without clicks or restarts. A synchronized LFO shows and plays the selected division. Adding the optional voice enters musically and stays within voice, headroom, and callback budgets. The same recorded controls reproduce the same score and automation.

[Current rack and feedback mapping](../packages/oblique-engine/src/rack.rs#L350) · [Current worklet interface](../packages/oblique-web/src/room/audio-worklet.js)

## 3. Invite a guest and hear the same performance

Bring the host and one guest into a shared Moss Creek on an HTTPS preview that both devices can reach. The host creates a scoped, expiring, revocable invite. The guest opens it, joins the current piece on a scheduled bar, and can submit suggestions. The host can preview, apply, or dismiss. Apply changes the suggestion status and appends the corresponding cue in one transaction, scoped to the specific room and protected against duplicate clicks or retries.

Use one server-authoritative timeline with a pinned seed, engine and rack versions, canonical frame clock, cue revision, and replayable control and feedback inputs. Start with one Durable Object per room for persistence and WebSocket delivery as in the blueprint. Convert the engine’s local “next phrase” API into an explicit scheduled-cue input for this path. The coordinator supplies the future apply frame. Browsers render using the existing local audio engine. They exchange state and cues over the socket.

On join or reconnect, a snapshot and the required cue history establish the shared playhead. Prove bounded replay for the first short room sessions and carry checkpoints forward for longer sessions. For closed-loop visual feedback, accept readings from one leased measurement camera, timestamp and log them, and apply the same values on both clients. Start shared playback against the pinned feedback baseline until the shared feed passes replay and failover tests. User cameras and fullscreen mode are local view choices. [Cloudflare Durable Objects WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)

**Acceptance.** Two independent browsers open the same room, the guest suggests a morph, and the host applies it. Both derive the same note events and hear the change on the same musical boundary. Measure actual onset skew on agreed wired outputs with 20 ms p95 as the existing target. Test a guest joining mid-piece, reconnecting mid-morph, duplicate approval, revoked invite, and an unavailable measurement producer.

## 4. Add LLM interpretation to the same proposal flow

Run a small structured-output model on the server after the proposal and room-control contracts are stable. Give it the current scene recipe and musical state, the allowed device and voice IDs, and a few curated examples. Ask it for a short preview and a typed patch comprising scene and rack deltas, an optional musical action, and a request for an allowed asset change if supported. Validate every control and ID and resolve against the room revision before asking the host to apply. The model proposes changes. The existing engine still composes, schedules, and renders the result from a pinned cue. [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)

For example, *“Bring in silver bells but keep the rain and make the fog thinner”* should propose enabling the bell layer and reducing fog while preserving the rest of Cold rain. Today the keyword matcher can only choose a bundled mood. Show the concrete proposed changes in the preview, and return a clear unsupported state when the request exceeds the scene or rack. Keep the current authored presets available for instant changes and for sessions where the model is unavailable.

**Acceptance.** Evaluate paraphrases, mixed audio and scene requests, unknown instruments, and unavailable inference. A preview accurately represents its resolved patch. Approval commits exactly what the listener previewed. The room plays while inference is in flight.

## What can be reused from Jackson

| Reuse | Use in the next slice |
| --- | --- |
| **Slug routes, current room fetch, and share-link UI** | Preserve the room name and stable URL shape. Adapt the persisted room lookup and share interaction to the hosted preview. [Jackson room routes](</Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-web/src/app.js:277>) · [Share implementation](</Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-web/src/app.js:346>) |
| **Invite capabilities and viewer resolution** | Recover the hashed-token pattern, viewer flags, and existing invite-only tests. Add actual expiration, revocation handling, and room-scoped host checks. Jackson sets new invite expiry to null. Review creator identity integration against the chosen preview auth before adapting the Cognito adapter. [Viewer resolution](</Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-api/src/store.ts:278>) · [Invite storage](</Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-api/src/store.ts:488>) |
| **Participation and suggestion contracts** | Adapt guest suggest and host apply/dismiss UX, input schemas, pending states, and tests. Jackson records the applied status before calling evolution. The new room coordinator will commit status and cue together. [Shared schemas](</Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-contracts/src/index.ts:93>) · [Jackson approval route](</Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-api/src/index.ts:449>) |
| **Fixture and test patterns** | Recover room starter fixtures, permission tests, and expected revision behavior as migration and regression cases. Keep them scoped to the new room. [Store tests](</Users/jeff/conductor/workspaces/eno-machine/jackson/packages/oblique-api/src/store.test.ts:18>) |

Use Jackson for product behavior and test cases. Preserve the current Moss Creek player and newer Rust/WASM engine. The shared clock, scheduled engine input, sockets, source-of-truth storage, LLM router, and Creek Voices controls are new work. Leave the Jackson worktree, historical Drift HTTP bridge, and legacy Drift service parked.

## Release order

1. **Immersive room and Creek Voices.** Finish a playable local instrument through the existing route. Verify focus, display modes, and audio continuity.
2. **Shared Moss Creek.** Add invites, guest suggestions, approval, and two-browser playback while using the existing curated morphs. Once playback is proven, enable the shared visual feedback and live host automation.
3. **Text interpretation.** Turn on model-backed proposals behind the same validation and approval path. Test cross-modal requests before expanding the rack catalog or adding external broadcast.

Keep these as small changes to the room view, Rust/WASM control boundary, shared contracts, and a separate room coordinator. No implementation work is part of this planning pass.
