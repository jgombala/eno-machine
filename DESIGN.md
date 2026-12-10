# Design System — Eno Machine

## Product Context
- **What this is:** Obliq is a web app of generative audiovisual rooms. A creator prompts a world and its musical intent, the room plays and evolves forever, and guests join, suggest morphs, and watch or stream it. The repository is still named `eno-machine`.
- **Names:**
  - **Obliq** is the product: the shell, the rooms, the API and the shared contracts (`oblique-web`, `oblique-api`, `oblique-contracts`).
  - **Drift** is the music engine inside each room. It keeps the clock, composes the score, plays every sound source and mixes the result, identically on every guest's device. It lives in `packages/drift`.
  - **Lumen** is the picture engine inside each room. It renders the generated world and the procedural art presets, which follow Drift's telemetry. Its pixels feed back into Drift as motion and light. Today it lives in `oblique-web/src/room/` (`scene.js`, `scene-shaders.js`).
  - **The legacy Drift runtime** (`packages/drift-legacy`, GPL, TypeScript to SuperDirt) is set aside. It is kept intact but is not part of Obliq.
- **Who it's for:** The primary users are composers, tinkerers, collaborators, and curious listeners who want to open, shape, and inhabit long-running generative music rooms.
- **Space/industry:** Generative music, creative tooling, collaborative ambient systems, live streaming.
- **Project type:** Web app first, mobile companion later, with room publishing to endpoints such as YouTube and Twitch.

## Aesthetic Direction
- **Direction:** Atmospheric architectural minimalism
- **Decoration level:** Intentional
- **Mood:** The product should feel like a quiet vessel around living worlds. The shell stays disciplined and legible while each room carries its own atmosphere through generated imagery, motion, and sound.
- **Reference sites:** https://about.suno.com/, https://www.udio.com/home, https://endel.io/, https://mubert.com/, https://tidalcycles.org/, https://strudel.cc/learn/getting-started/

## Product Model
- **Primary object:** A room, not a track or project file
- **Core promise:** Users open a room, prompt a world and its musical intent, invite others inside, and evolve the room over time.
- **Shell principle:** The shell is stable, restrained, and architectural.
- **Room principle:** The room is atmospheric, mutable, and emotionally specific.

## System Map
Three zones. Design surfaces and copy should keep them distinct.

| Zone | What lives there | Runs where |
|------|------------------|------------|
| **In the room** | The shell and HUD; **Drift** (clock, composer, sources, mixer); **Lumen** (generated world, procedural art presets, visual FX) | Every guest's browser, from one shared timeline |
| **Around the room** | Room coordinator (timeline, cues, invites, suggestions); intent router (words to allowed changes); catalog and asset store; **world image generator**; **MRT3 stem generator**; broadcast renderer | Hosted services; they make assets or order cues, and never render the room for a guest |
| **Outside the room** | openDAW workbench, sound design, device builds (Ambient Town, Faust, RNBO), qualification, model work | Authoring only; only approved builds reach the catalog. openDAW is AGPL and never ships |

- **Sound:** Drift composes and plays. Ambient Town devices, ambient beds and MRT3 stems are sources inside Drift. Audio FX sit on Drift's mixer.
- **Picture:** the world image generator makes images, depth and morph frames around the room. The images are saved by hash, and Lumen renders them in the room. Procedural art presets are shader passes in Lumen's own WebGL2 chain, such as pixelate, dither, outlines, shift and afterimage. They are visual FX, separate from Drift's audio FX.
- **The loop:** Drift sends meters and phases to Lumen. Lumen sends light and motion back to Drift as bounded modulation.
- **Licenses:** permissive only in anything that ships to the room.

## Surface Principles
- **Landing page:** Nearly empty. Present the identity, a one-line promise, and sign in or sign up actions. Do not clutter it with generic marketing sections.
- **Dashboard:** Rooms should appear as portals or doors, not tiles or analytics cards. Entering a room should feel like crossing a threshold.
- **Room view:** The generated visual world dominates. Controls should recede to edges and corners, behaving like an instrument panel inside a vessel rather than a dashboard pasted over wallpaper.

## Typography
- **Display/Hero:** Instrument Serif — gives room names, hero copy, and world titles a poetic, authored tone.
- **Body:** Geist — keeps interface text clean and contemporary without feeling like generic SaaS.
- **UI/Labels:** Geist Medium — use for navigation, badges, buttons, and compact controls.
- **Data/Tables:** IBM Plex Mono — use for timing, prompts, room state, logs, counters, and any notation-adjacent readout. Supports tabular-style system presentation.
- **Code:** IBM Plex Mono
- **Loading:** Google Fonts for preview/prototyping; self-hosted fonts preferred in production if licensing and app delivery needs require it.
- **Scale:** 12, 14, 16, 18, 20, 24, 32, 48, 64, 88 px. Use serif only for high-emphasis display moments, not for dense UI.

## Color
- **Approach:** Restrained shell with room-driven accents
- **Primary:** #C7FF45 — reserved for activation, important confirmations, live system energy, and sparing emphasis
- **Secondary:** #84C7FF — use for spatial, cold, atmospheric, and informational cues
- **Neutrals:** #0B0D0E, #121619, #23292F, #C9D0CF, #ECE8DE
- **Semantic:** success #C7FF45, warning #FF7A5C, error #FF7A5C, info #84C7FF
- **Dark mode:** Default mode for the app shell. Use dark mineral neutrals with low-glare surfaces and subtle structure lines. Let rooms introduce their own atmospheric accent colors without changing the shell rules.
- **Light mode:** Supported, but secondary. Use Bone and Fog surfaces, preserve contrast, and mute accent saturation slightly so the product keeps its disciplined tone.

## Spacing
- **Base unit:** 8px
- **Density:** Spacious with controlled compression
- **Scale:** 2xs(4) xs(8) sm(12) md(16) lg(24) xl(32) 2xl(48) 3xl(64)

## Layout
- **Approach:** Portal-based hybrid
- **Grid:** 12 columns on desktop, 8 on tablet, 4 on mobile
- **Max content width:** 1280px for app shells, with rooms allowed to break wider where immersion benefits
- **Border radius:** sm 12px, md 18px, lg 24px, xl 28px, full 9999px
- **Dashboard object model:** Prefer tall vertical room doors over flat cards. A room is entered, not opened.

## Motion
- **Approach:** Intentional environmental motion
- **Easing:** enter(ease-out) exit(ease-in) move(ease-in-out)
- **Duration:** micro(80-120ms) short(160-240ms) medium(260-420ms) long(500-900ms)
- **Rule:** UI motion should stay subtle. The expressive layer belongs to the room itself: drifting haze, slow shimmer, faint parallax, seam light, and looped environmental animation.

## Components
- **Buttons:** Rounded pill buttons are acceptable, but primary actions should be sparse and consequential. Avoid colorful gradient CTA treatments.
- **Inputs:** Use quiet, structural fields that feel embedded into the shell. Prompt inputs can be more spacious and cinematic than standard form controls.
- **Badges:** Use compact uppercase badges for room state such as Live, Invite Only, Public, or Scheduled.
- **HUD panels:** Use translucent or low-contrast vessel panels at edges and corners of a room. Controls should never dominate the artwork.

## Safe Choices
- **Dark architectural shell:** Supports long listening sessions and makes generated rooms feel primary.
- **Minimal landing page:** The product concept is unusual enough that excess marketing will weaken it.
- **Stable shell typography and neutrals:** Room variation should come from generated worlds, not from random shell restyling.

## Risks Worth Taking
- **Door metaphor for rooms:** This gives the product a memorable object model and distinguishes it from AI media tools that rely on standard cards.
- **Serif display voice:** This positions the project as cultural and authored rather than purely technical.
- **Acid-lime activation color:** This creates a distinct signal language and avoids default blue or purple AI branding.

## Anti-Patterns
- Do not make the dashboard look like generic SaaS analytics.
- Do not use purple/violet gradients as the default emotional treatment.
- Do not over-animate buttons, chips, or navigation.
- Do not let every room restyle the product shell; mood belongs inside the room, not in the global frame.
- Do not rely on stock “AI music generator” marketing tropes.

## Decisions Log
| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-03-26 | Initial design system created | Created by /design-consultation based on repo context, user product framing, and adjacent product research |
| 2026-03-26 | Rooms established as the core product object | A room unifies scene, music, collaboration, and streaming in a way a track or dashboard object cannot |
| 2026-03-26 | Dashboard defined as a gallery of doors | Thresholds reinforce the room metaphor and avoid generic app card patterns |
| 2026-12-09 | Names and system map updated: Obliq = product, Drift = music engine (`packages/drift`), Lumen = picture engine; legacy Drift runtime moved to `packages/drift-legacy` | The March split (Oblique composes, Drift plays to SuperDirt) no longer matches the code or the station design |
