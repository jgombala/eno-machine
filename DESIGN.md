# Design System — Eno Machine

## Product Context
- **What this is:** Eno Machine is a research-grade generative music system composed of Oblique and Drift. Oblique generates evolving musical structures and room intent; Drift is the headless runtime that turns structured notation into time-accurate event streams for SuperDirt.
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
