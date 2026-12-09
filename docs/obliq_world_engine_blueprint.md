# Obliq multiplayer world engine

Proposed architecture · December 4, 2026

Obliq is a multiplayer audiovisual instrument. People enter a living 2D or 3D room, listen to music composed as it plays, and use prompts to steer the music and the world together. The music moves the room. The room’s rendered color and motion, in turn, shape the music.

The first playable room has **one generative composition, one playable rack, and one scene with 3D and layered 2D views**. It plays and develops even when nobody is typing. The multiplayer milestone lets two people shape that same room together. Keep the room, invitations, and prompt-led evolution from the original demo. Park the Drift port and SuperCollider/SuperDirt work for this prototype. Build the browser composer and DSP independently inside Obliq and respect the existing HTTP boundary for any future Drift integration.

**The interactive room is the MVP.** A fixed-camera spectator livestream is its first companion release. People inside look around and shape the room, while spectators watch one composed view and hear the same ongoing performance. Obliq can distribute that feed on its own watch page, on Twitch or YouTube, and through additional destinations with compatible live ingest.

**Drift** is the proposed product name for the new deterministic performance engine, from phrase composition through rack playback and telemetry. The new implementation’s provisional package path is `packages/oblique-engine`. The original GPL Drift service in `packages/drift` remains the legacy OSC/SuperDirt path.

[Pre-build code walkthrough](obliq_codebase_walkthrough.md) · [Obliq product design](../DESIGN.md#product-model) · [Original room demo](oblique_room_demo_plan.md) · [Project licensing and service boundaries](../AGENTS.md#scope--architecture)

## 1. Recommended stack and generative music architecture

| Layer | Proposed choice |
| --- | --- |
| Browser shell | Vite and TypeScript inside `oblique-web`. Adapt the current room route around a persistent player. React is suitable for the shell once the room UI needs it. Keep the audio clock and render loop independent of the UI framework. |
| Graphics and type | Three.js `WebGLRenderer`, GLSL, and `troika-three-text` for the first playable room. Use the same scene and feedback contracts for a later WebGPU/TSL renderer. Troika’s upstream WebGPU port was still open at the research date, so test a released build before choosing that renderer for production. [Three.js renderer guide](https://threejs.org/manual/pages/webgpurenderer) · [Troika WebGPU PR](https://github.com/protectwise/troika/pull/393) |
| Composition and DSP | An original Rust core compiled to WASM, run as two instances from the same pinned build. A dedicated Worker runs composition ahead of the playhead. One Web Audio `AudioWorklet` runs the deterministic rack with preallocated voices and buffers. The same core runs in a headless test harness. [Web Audio specification](https://www.w3.org/TR/webaudio/) |
| Room coordination | TypeScript Worker routes to one SQLite-backed Cloudflare Durable Object per room. Hibernating WebSockets carry presence, clock probes, prompt status, committed cues, and compact feedback blocks. Use the historical `portal.obliq.so` hostname once its current ownership and routing are verified. [WebSockets and hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) · [Durable storage](https://developers.cloudflare.com/durable-objects/best-practices/access-durable-objects-storage/) |
| Intent and catalog | Retrieve curated examples and allowed candidates first. Benchmark a small structured-output model such as GPT-5 mini with a strict schema and server-side Zod validation. Use PostgreSQL and pgvector for rack and composition versions, search, and publishable room metadata. [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) · [GPT-5 mini](https://developers.openai.com/api/docs/models/gpt-5-mini) · [pgvector](https://github.com/pgvector/pgvector) |
| Slow asset creation | Curated art first. Use a queue-backed fal API or a pinned ComfyUI workflow behind a provider adapter for panorama, depth, and parallax jobs. Validate outputs, then publish versioned assets in R2. [fal asynchronous API](https://fal.ai/docs/documentation/model-apis/inference/queue) · [ComfyUI server routes](https://docs.comfy.org/development/comfyui-server/comms_routes) · [Cloudflare Queues](https://developers.cloudflare.com/queues/reference/delivery-guarantees/) · [R2](https://developers.cloudflare.com/r2/) |
| Spectator distribution | A dedicated broadcast renderer follows the room timeline and encodes a fixed scene view with the room mix. Serve an HLS watch page and send compatible renditions through destination adapters. Twitch documents RTMP ingest. YouTube supports RTMP and recommends RTMPS. [Apple HLS](https://developer.apple.com/documentation/HTTP-Live-Streaming) · [Twitch ingest](https://dev.twitch.tv/docs/video-broadcast/) · [YouTube encoder settings](https://support.google.com/youtube/answer/2853702?hl=en) |

### The composer makes a piece. The rack plays it.

| Contract | Responsibility |
| --- | --- |
| Composition | Motifs, variation rules, harmony and voicing, rhythmic grammar, voice roles, section transitions, and density limits. A versioned composition manifest pins those rules and compatible racks. |
| Rack | The playable instrument. A versioned rack manifest pins its graph, voice roles, macro ranges, wavetables, samples, effects, feedback limits, and supported clock divisions. |
| Performance | The room’s seed, transport, pinned versions, accepted prompt cues, visual feedback inputs, and phrase/DSP checkpoints. This is enough to replay the piece without asking the model to reconstruct it. |

**One generator across rooms.** A room supplies its setup prompt, a structured reading of its scene or generated artwork, and any explicit musical constraints. The semantic router resolves these inputs against a shared catalog of composition profiles, instruments, and effects. The composer consumes the resulting versioned profile and seed through the same entry point for every room. Prompts can establish tempo, groove, tonal center, or texture. Live pixel and scene motion enter through approved modulation routes with bounded ranges. For instance, an acid profile can lock the kick grid and route scene motion to filter cutoff and gate depth.

Moss Creek and Red Desert Relay currently prove two sounds with separate prototype score rules on a shared scheduler and audio engine. Treat those rules as examples for extracting composition profiles. The first cross-room acceptance test should load both profiles through the same generator call and verify that a new room can select either profile through room data and a prompt alone.

Start with a four-bar phrase generator at 96 BPM in 4/4. Author a small motif grammar for introduction, development, break, and return. Carry motif identity, harmonic position, density, and recent variation into the next phrase. Generate notes, gates, accents, and automation for a bass, a wavetable pad, and percussion. Use independently keyed random draws per phrase, voice role, and musical decision so a new percussion voice does not change the bass’s choices. Exact event identity and ordering are part of the engine contract. [Salmon et al., counter-based random numbers](https://www.cs.tufts.edu/~nr/cs257/archive/john-salmon/parallel-random.pdf)

Generate structural events ahead of time. Address events by integer frame at a canonical 48 kHz sample rate and round absolute musical positions from the transport. Keep the downbeat anchored. Add seeded, bounded, role-specific microtiming to other hits and preserve event order. Use bar boundaries for density and groove changes and phrase boundaries for form and harmony. Let the worklet apply continuous sound controls between those changes. A prompt such as *“The forest is waking up”* can thin the percussion for a phrase, bring a motif back in a higher register, and add a counter-rhythm as the light spreads through the room.

Before a bar, latch the most recent committed motion value at a fixed musical deadline (initially 24,000 frames before the downbeat). Use it to scale the seeded timing deviations for that bar. The base phrase keeps its harmonic and rhythmic structure. Every client reads the same latched value, and already sealed hits retain their timestamps.

The DSP core uses a canonical 48 kHz timeline regardless of device sample rate and resamples for output. Pin the core, asset hashes, PRNG, numeric behavior, and compiled program. Test exact event frames and quantized control values. Measure canonical PCM against a reference before the output resampler and test audible sync independently on supported devices. Air-interface latency, sound-card buffers, and display timing still vary between devices. The product promise is **the same composition and groove, generated on each guest’s device**. [Web Audio output timestamps](https://www.w3.org/TR/webaudio/#dom-audiocontext-getoutputtimestamp)

### Authoring and scaling to 5,000+ racks

Use Ableton Live for sound design and auditioning. Export approved source material such as one-shots, impulse responses, and MIDI motif sketches where useful, then author the equivalent playable Obliq rack from bounded primitives. Evaluate Faust for compile-time instrument or effect modules, RNBO for designs already authored in Max, and Elementary Audio for rapid graph auditioning. For any candidate module, test serialization, control taps, render budget, and replay before admitting it to the shared engine. The first rack uses a wavetable oscillator, filters, envelopes, a seeded rhythm layer, and a bounded algorithmic reverb. [Ableton file and export manual](https://www.ableton.com/en/live-manual/12/managing-files-and-sets/) · [Faust web deployment](https://faustdoc.grame.fr/manual/deploying/) · [RNBO web export](https://rnbo.cycling74.com/learn/exporting-to-the-web-export-target) · [Elementary Audio web renderer](https://www.elementary.audio/docs/packages/web-renderer)

1. Curate a small set of instrument graph families and composition grammars. Publish versioned presets with voice roles, register, tempo range, timbral tags, cost class, licensed dependencies, and morph compatibility. Publish generated variants after they pass range, headroom, and variation checks.
2. Embed the authored descriptions and tags separately from the payload. Filter the two catalogs by roles, register, tempo, tonal compatibility, and runtime budget. Rank eligible composition/rack pairs using semantic similarity and musical compatibility. Benchmark exact cosine search at 5,000 records before adopting HNSW. Return a short allowlisted candidate set to the router. [pgvector search, filtering, and indexing](https://github.com/pgvector/pgvector)
3. Interpolate same-family rack macros in musical units, for example cutoff on a log scale and gain in dB. For a different topology, preload the destination, keep both racks on the shared score and transport where compatible, and level-match a bounded crossfade. If two graphs exceed the client’s budget, transition with an authored fade through one rack at a time. Admit a new composition at an authored phrase or section boundary.
4. Cache manifests by content hash. Load the active pair and an incoming pair only when scheduled. The room server handles authority and delivery. Each client performs local phrase generation and synthesis. Model usage follows human prompts and future agent suggestions, while phrase generation follows the local score clock.

**An openDAW authoring path.** Use openDAW to audition stock instruments and effects, licensed SoundFonts, Apparat prototypes, and WebCLAP devices. Its AI-to-WebCLAP workflow produces a versioned plugin bundle with automatable controls. That belongs in authoring and qualification. At performance time, an interpreted prompt chooses approved rack revisions and sends parameter changes through the shared room timeline. Keep `.odb` bundles as editable source and reference projects. The shared catalog owns the portable rack manifest, including its layer graph, device and asset hashes, note roles, macro schemas, approved modulation routes, renderer compatibility, resource costs, and fallback. Record openDAW, plugin, and sample-library licensing for every published revision. [Create a WebCLAP with AI](https://opendaw.studio/manuals/create-webclap-with-ai) · [WebCLAP devices and project bundles](https://opendaw.studio/manuals/devices/audio/wclap) · [SoundFont memory behavior](https://opendaw.studio/manuals/devices/instruments/soundfont)

Expose each layer's key controls with units and an indication of its modulation source. An acid layer can give the operator Cutoff, Resonance, Accent and Slide. A metallic texture can accept a bounded Scene Motion-to-Gate route. A stereo return can map Fog Density to its send level. Prompts and knobs use the same parameter IDs and schedule changes on the same clock. The composer chooses among these reusable profiles for any room.

For hundreds of rooms, the primary cost boundary is active rendering, not the number of room definitions. Publish immutable assets to the shared cache or CDN. The room coordinator pins versions and synchronizes cues, while qualified browser clients render locally. Use pooled headless renderers for audition, offline asset jobs, and rooms that explicitly need a hosted mix or a spectator broadcast. Each hosted performance renders once and uses a delivery layer to serve listeners. Set budgets for decoded memory, voice count, DSP headroom, and warm-up per rack. Load-test 100 and 300 concurrent rooms with realistic guest counts and cue bursts, and separately measure active hosted renderers. The isolated Cubed spike demonstrates playback, cutoff automation, and note articulation. It does not establish that capacity. [Cubed headless results](obliq_magenta_spike/cubed/README.md)

## 2. Room state and TelemetryBus

The timeline carries approved musical, visual, and feedback inputs. The browser derives the continuous rack-to-shader signal from those inputs. The shared sampler produces numeric visual inputs through that same timeline. A replay uses everything that entered the musical performance, including the visual samples that were committed live.

Version 1 has **40 normalized channels**. Slots 0–31 retain the 12 macro and 20 audio channels from the initial blueprint. Slots 32–37 add the scene’s RGBA, luminance, and motion, and slots 38–39 add explicit rhythm phases. Reserve room for 64 in a future layout and negotiate the layout version at join. The phases wrap at one, so interpolate them on a circle. Triggers have their own IDs and frame positions.

```ts
const macroChannels = [
  "spatial_depth", "harmonic_tension", "groove_drunkness", "biome_temperature",
  "energy", "rhythmic_density", "brightness", "texture",
  "reverb_amount", "fog_density", "wind_strength", "scene_motion",
] as const;

const audioChannels = [
  "sub_envelope", "kick_envelope", "snare_envelope", "hat_envelope",
  "pad_envelope", "lead_envelope", "master_envelope", "beat_phase",
  "bar_phase", "phrase_phase", "lfo_1_drift", "lfo_2_sway",
  "lfo_3_shimmer", "filter_cutoff_mod", "filter_resonance_mod", "wavetable_position",
  "reverb_tail_energy", "delay_feedback_energy", "stereo_width", "transient_energy",
] as const;

const visualFeedbackChannels = [
  "scene_red", "scene_green", "scene_blue", "scene_alpha", "scene_luminance",
  "scene_motion_delta",
] as const;

const rhythmChannels = ["lfo_3_8_phase", "jittered_pulse_phase"] as const;
const channelLayoutV1 = [
  ...macroChannels, ...audioChannels, ...visualFeedbackChannels, ...rhythmChannels,
] as const;

type Unit = number;   // Finite in [0, 1].
type Byte = number;   // Integer in [0, 255].
type Frame = number;  // Nonnegative safe integer at 48 kHz.
type Macro = (typeof macroChannels)[number];
type Values<Names extends readonly string[], Value> = {
  readonly [Index in keyof Names]: Value;
};
type FeedbackSample = Values<typeof visualFeedbackChannels, Byte>;

interface ContentRef {
  id: string;
  sha256: string;
}

interface TelemetryBus {
  layoutVersion: 1;
  epochId: string;
  sampleFrame: Frame;
  values: Values<typeof channelLayoutV1, Unit>;
}

interface TelemetryTrigger {
  id: string;
  sampleFrame: Frame;
  kind: "bar_start" | "phrase_start" | "pulse" | "scene_accent";
  microOffsetFrames?: number; // Signed event displacement from the straight grid.
}

interface FeedbackCaptureBatch {
  epochId: string;
  leaseId: string;
  captureBlockIndex: number;
  slots: readonly [
    FeedbackSample | null, FeedbackSample | null, FeedbackSample | null,
    FeedbackSample | null, FeedbackSample | null,
  ]; // A null slot requests the canonical fallback.
}

interface FeedbackBlock {
  epochId: string;
  index: number; // Contiguous index within the performance epoch while enabled.
  firstApplyFrame: Frame;
  stepFrames: 4800; // 10 Hz shared input at 48 kHz.
  samples: readonly [
    FeedbackSample, FeedbackSample, FeedbackSample, FeedbackSample, FeedbackSample,
  ];
  sourceMask: number; // One bit per sample. 1 = camera, 0 = coordinator fallback.
}

interface PromptIntent {
  macroDelta: Partial<Record<Macro, number>>; // Signed, constrained to [-1, 1].
  compositionCandidateId: string | null;
  rackCandidateId: string | null;
  sceneRecipeId: string | null;
  musicalAction: "hold" | "thin" | "develop_motif" | "introduce_counterpoint" | "release";
  assetRequest: {
    kind: "panorama_depth" | "parallax_layers";
    description: string;
  } | null;
}

interface PromptEntry {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
  basedOnRevision: number;
  status: "submitted" | "proposed" | "committed" | "rejected" | "failed";
  intent?: PromptIntent;
  committedRevision?: number;
}

interface RoomTarget {
  macros: Record<Macro, Unit>;
  composition: ContentRef;
  rack: ContentRef;
  sceneRecipe: ContentRef;
  sceneAssets: ContentRef;
}

interface RoomCue {
  id: string;
  revision: number;
  cause: { kind: "prompt"; promptId: string } | { kind: "asset_ready"; jobId: string };
  applyFrame: Frame;
  durationFrames: Frame;
  curve: "linear" | "smoothstep";
  from: RoomTarget;
  to: RoomTarget;
  musicalAction: PromptIntent["musicalAction"];
}

interface RoomStateV1 {
  schemaVersion: 1;
  channelLayoutVersion: 1;
  roomId: string;
  specimenNumber: number;
  revision: number;
  transport: {
    epochId: string;
    epochUnixMs: number; // Server time at canonical frame zero.
    sampleRate: 48000;
    bpmMilli: number; // Fixed during the v1 epoch.
    beatsPerBar: 4;
    barsPerPhrase: number;
    seedHex: string; // 16 hex digits.
    engine: ContentRef;
  };
  feedback: {
    policy: ContentRef;
    activation?: { firstBlockIndex: number; firstApplyFrame: Frame; endFrame: Frame };
    sealedThroughFrame: Frame; // Exclusive end of the committed input horizon.
    nextBlockIndex: number;
  };
  anchor: {
    sampleFrame: Frame;
    target: RoomTarget;
    compositionCheckpoint?: ContentRef;
    dspCheckpoint?: ContentRef;
  };
  cues: RoomCue[];
  recentPrompts: PromptEntry[]; // Full history is paginated.
}
```

Create strict Zod schemas and derive production TypeScript types from them. Enforce finite values, tuple lengths, nonnegative safe integer frames, hash format, beat and sample alignment, and cue/feedback continuity. `TelemetryBus` and `TelemetryTrigger` stay local during normal playback. Serialize `FeedbackBlock` losslessly for the shared timeline and decode bytes as `value / 255`. The bus’s visual channels show the accepted input after the engine’s smoothing. The HUD can show the producer’s raw readings on a separate trace.

Store `room_snapshot`, `room_cue`, `prompt`, `feedback_block`, and `asset_job` in room SQLite. Advance cue revisions independently of the continuous feedback-block index. Store cue revision, resolved target, and client request ID atomically before fanout. Use the same persist-before-fanout rule for feedback. Store long-term library and published-room indexes in PostgreSQL. Retain a bounded replay window locally and compact completed ranges into immutable replay chunks. Include the cue and feedback cursors with each checkpoint so a client knows exactly which inputs to replay.

A draft or a proposed cue keeps its originating revision. The host approves its preview. If the timeline has advanced, resolve against the latest target and refresh the preview. At commit time, pin IDs, hashes, final values, and transition timing. One proposal can commit a bar-aligned timbre cue and a separate phrase-aligned musical cue. Keep transitions to the same control in frame order. The scene recipe binds approved controls to the shader uniforms and editable geometry of the room. Store scene generation jobs with stable request IDs and the desired scene generation key. Only publish completed artifacts that still match that key. A retry receives the current committed result or schedules the same action once.

Store broadcast sessions alongside the room timeline. A session references `roomId`, `epochId`, the start frame, and a versioned spectator camera preset. Its status and each destination’s status are independent of room revisions. The browser receives public status and playback links for destinations it may see. Destination credentials stay in the publishing service.

## 3. End-to-end flow and audiovisual feedback

```mermaid
flowchart LR
    A["Invitee suggests a morph"] --> B["Worker retrieves curated examples and compatible candidates"]
    B --> C["Model proposes musical intent, macros, rack, and scene"]
    C --> D["Zod validation and host preview"]
    D --> E["Room coordinator commits future-dated cues"]
    E --> F["Each client schedules the seeded composition"]
    F --> G["AudioWorklet plays the rack"]
    G --> H["Local audio and 60 Hz modulation"]
    H --> I["Renderer drives glass, fog, geometry and prompt text"]
    H --> J["Producer renders fixed room camera at 16 × 16 or 32 × 32"]
    J --> K["Asynchronous readback, reduction and quantization"]
    K --> L["Coordinator seals 10 Hz feedback on the same timeline"]
    L --> F
    L --> G
    E --> M["Queue generates panorama, depth map or parallax layers"]
    M --> N["Validate, publish and preload immutable assets"]
    N --> E
    E --> O["Broadcast renderer joins the same performance"]
    L --> O
    O --> P["Fixed spectator camera and room mix"]
    P --> Q["Obliq watch page and external live destinations"]
```

### LAB/017 “Telemetry” · Close the loop with rendered pixels

**One live camera supplies the shared musical input.** In the prototype, the host’s visible client can hold a short-lived producer lease. Render a fixed room camera into a pooled 16 × 16 RGBA8 target at 30 Hz. Try 32 × 32 and 60 Hz only if the render budget supports it. Include live light, atmosphere, and deliberate audio-driven movement. Keep camera orbit, prompt glyphs, HUD, exposure adaptation, bloom, and overlays outside the measurement pass. This gives everyone the same feedback from the room’s composition even while each guest looks around independently.

Use linear-light, straight RGBA for the measurement target with fixed exposure, a stable camera, and an explicitly versioned scene-to-measurement transform. Average R, G, and B over the same pixel grid. Define alpha as mean authored coverage, which reads one for a fully opaque scene. Compute luminance as `0.2126·R + 0.7152·G + 0.0722·B`. Compute motion as the mean absolute per-pixel luminance difference from the prior accepted raw sample, normalized for elapsed capture time to a 30 Hz baseline and clamped to `[0, 1]`. After a scene cut, camera reset, or long gap, prime the previous frame again and emit zero motion for the first sample. [W3C relative luminance](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance)

Take the measurement after the scene update and before display post-processing and text. Use Three.js `readRenderTargetPixelsAsync` with a small pool of targets and WebGL readback buffers. Stamp the capture frame when submitting the GPU work and discard results that are late or older than the newest accepted result. Skip samples under backpressure. In a WebGPU adapter use the renderer’s asynchronous readback or staged texture-to-buffer copies and `mapAsync`. GPU readback runs on the render side. The worklet consumes small values from buffers. [Three.js WebGL readback](https://threejs.org/docs/pages/WebGLRenderer.html#readRenderTargetPixelsAsync) · [Three.js renderer readback](https://threejs.org/docs/pages/Renderer.html#readRenderTargetPixelsAsync) · [Khronos WebGL 2](https://registry.khronos.org/webgl/specs/latest/2.0/) · [WebGPU buffer mapping](https://www.w3.org/TR/webgpu/#buffer-mapping)

**Shared feedback is delayed on purpose.** For each 100 ms capture slot, reduce valid frames by channel median. Preserve five ordered samples in each 500 ms block. The coordinator verifies the sender’s lease and epoch, validates the slots and capture deadline, and schedules the block on the canonical grid. With a 1,000 ms lead from the end of the capture window to the block’s first apply frame, each capture reaches its matching slot about 1.4–1.5 seconds later, before smoothing. Keep the 30–60 Hz capture trace local. Transmit the six quantized values per slot and the block metadata.

During an activation interval, the coordinator seals each block on capture arrival or at the input deadline, filling missing slots with the policy’s documented hold and return-to-baseline sequence. Persist the deadline and use a room alarm to wake for fallback when capture stops. Give each activation a committed end frame and extend it while feedback is in use. A replacement producer takes over at a block boundary under a new lease. A follower that reaches the sealed input horizon before receiving the required block requests replay, fades out, and rejoins on a future shared boundary. The composer continues from canonical checkpoints and feedback. This lets the producer move between devices without changing earlier music.

| Sample | Proposed route | Control behavior |
| --- | --- | --- |
| Red | Filter resonance | Move within the rack’s tested resonance band. Start with a narrow range around the authored value. |
| Green | Meter and palette inspection | Record it now. Give it a rack route only when the patch calls for one. |
| Blue | Reverb wetness | Modulate wet/dry mix within a bounded range. Keep tank feedback at its authored setting. |
| Alpha | Coverage meter | Inspect authored layers or fog coverage. An opaque scene reads full. |
| Luminance | Wavetable scan | Move around the preset position with a bounded range and slew. |
| Motion delta | Seeded groove intensity | Latch on the shared deadline for the next bar. Keep downbeats and event order stable. |

For continuous routes, use a versioned one-pole filter and clamp the actuator. With a 100 ms input step and a 250 ms time constant, `alpha = 1 - exp(-0.100 / 0.250)` is about 0.33. Then use `smooth += alpha * (input - smooth)` and apply `clamp(base + gain * (smooth - neutral), min, max)`. Pin the coefficients and harmonic controls in the WASM program. Smooth again across audio frames as needed to avoid parameter zippering. [Web Audio exponential approach and time constants](https://www.w3.org/TR/webaudio/#dom-audioparam-settargetattime)

The one-pole filter reduces noise. Bounded route gains, actuator limits, headroom, and explicit delay control the feedback loop. Start with a small per-route gain, preserve the preset’s master gain and tempo, and add an independent master limiter. Sweep step changes, sustained extremes, alternating pulses, different delays, and re-entry in the offline harness. Check for audible pumping, oscillation, clipping, and changes in event order before raising a route’s gain. A feedback-off room cue returns the rack to its authored controls.

### LAB/018 “Wobbles” and “Latency” · Make the groove visible in glass and fog

Publish local worklet telemetry every 800 canonical samples, or 60 times per second. Derive phases from the shared transport and audio engine. A **3/8-note duration** is three eighth notes, or 1.5 quarter-note beats. A **dotted eighth** is 3/16, or 0.75 beats. Model each as a rational duration so scene recipes can distinguish the two. Expose the 3/8 phase alongside straight beat and bar phases, and derive `jittered_pulse_phase` from the interval between the actual displaced pulse events. Stamp discrete pulses with their true frame and signed offset.

For the first scene, place a narrow pane of reeded glass inside a misted forest chamber. Use a periodic cylindrical ridge profile to generate oriented surface normals and offset the screen-space sample of the rendered scene. Offset the color samples by slightly different amounts for restrained chromatic dispersion. Start with a bounded single-pass offset on mobile. Evaluate physical transmission and dispersion on the desktop tier, where they earn their render cost. Let the glass wobble in a different division from the fog, so their alignment cycles naturally through the bar. [Three.js transmission and dispersion](https://threejs.org/docs/pages/MeshPhysicalMaterial.html)

| Audio source | Visual behavior |
| --- | --- |
| 3/8 LFO phase | Sweep the ridge normal or refraction strength along a fixed axis. |
| Jittered pulse phase and pulse trigger | Apply a short, localized fold to the pane’s vertices at the actual swing offset. |
| Pad envelope and reverb tail | Blend near and far fog layers. Linger on the tail after a musical phrase resolves. |
| Filter and wavetable movement | Shift a slim band of light and its color separation along the reeds. |
| Slow LFO and depth map | Warp parallax depth in the 2D tier. Protect the horizon and give foreground layers more travel. |

Map device output time back into canonical frames using Web Audio’s output timestamp and the resampler mapping. The renderer interpolates surrounding telemetry at the audible frame. Treat one-frame local A/V alignment at the 60 Hz reference tier as a test target. With simplified graphics, retain the divisions, phase, and scene meaning.

### LAB/008 “Last Week In…” · Give the room a specimen frame and let prompts appear inside it

Show a stable specimen label such as `ROOM // 017` alongside the room’s name. It identifies the room in the gallery, in the player, and on a shared replay. Use a quiet instrument panel at the stage edge. Show live LFO traces, RGBA plus luminance and motion meters, room seed, active rack/version, and a small set of named musical macros. Give captured and applied values distinct marks in the detailed view so the loop’s delay is visible. Keep the high-rate traces in one Canvas 2D view with a bounded ring buffer. Update accessible values and status outside the frame loop.

Render the accepted morph text as world-space `troika-three-text`. Position the line in a stable, readable depth plane. On the cue frame, fade the line up, let phrase phases gently bend the baseline or shift word groups, then fade it into the fog. Sync Troika’s glyph layout before reveal. Reuse a small pool of text meshes, debounce repeated glyph layout, and dispose meshes on room exit. Host-only previews can enter the scene as a preview layer. Shared text comes from the accepted, authorized prompt cue. Preserve a keyboard-accessible prompt composer, text history, and reduced-motion mode. [Troika 3D Text](https://protectwise.github.io/troika/troika-three-text/) · [WCAG animation from interactions](https://www.w3.org/TR/WCAG22/#animation-from-interactions)

### Clock, reconnection, and assets

- Estimate server offset with low-RTT timestamped probes and track it against a monotonic clock. Quantize transition times to the musical grid beyond the scheduling and preload horizon. Apply small drift correction at the device output boundary. Resume on a safe shared boundary after suspension or a large error.
- On join, request a snapshot, checkpoint references, and the contiguous cue and feedback range needed to reach the target join frame. For the first test room, replay from frame zero over a bounded session. For long-running rooms, checkpoint the composer’s motif and form state and the DSP’s oscillator, filter, effect, and smoothing memory. Generate and verify checkpoints by running the pinned core and event log in a trusted headless worker. Schedule a shared reset boundary if a client cannot restore the required state in time.
- Apply musical and palette changes immediately at the scheduled cue using the current scene assets. Generate panorama, depth, and layer updates asynchronously. Check aspect ratio, seam, depth alignment, filesize, and desired generation key. Preload by hash and crossfade on a later cue. If an individual renderer is late, carry its previous art until the replacement is ready. Shared audio continues from the committed timeline. A producer missing required scene assets relinquishes its lease.

### Fixed-camera spectator livestream

- **One performance, two ways to experience it.** The room operator and authorized collaborators use the existing morph controls. The broadcast renderer joins as a subscriber and follows the same composition, rack, scene versions, approved cues, and committed telemetry as room participants. Start on a scheduled boundary after restoring state. Timestamp fixed-camera video and the room music mix against the same canonical playhead so each morph lands at the same musical moment in both experiences. A spectator platform may buffer the feed and deliver that moment later in wall-clock time.
- **One composed view.** Choose a stable, full-stage framing per scene, with room for approved public prompt text and the specimen label. The spectator camera produces the video. The low-resolution telemetry camera measures color and motion for the music, on its existing path. The broadcast is an explicit operator action and shows the public stage and room music. Participant microphones, private chat, and host previews stay in the interactive experience.
- **Publish the program to multiple destinations.** Render once and fan out through a media relay. Start with an Obliq watch page and qualify one external destination first. Add Twitch, YouTube, or other supported ingest endpoints as destination adapters, with separate health and reconnect state. Reuse a compatible encode where possible and transcode when an endpoint requires a different profile. For simultaneous Twitch distribution, keep the Twitch viewer experience at least as good, keep cross-platform chat and activity out of the Twitch feed, and follow Twitch’s rules on directing viewers to other live destinations. External chat stays with its platform in this release. [Twitch broadcast reference](https://dev.twitch.tv/docs/video-broadcast/) · [Twitch simulcasting terms](https://legal.twitch.com/en/legal/terms-of-service#11-simulcasting) · [YouTube live encoder setup](https://support.google.com/youtube/answer/2907883?hl=en)
- **Keep playback independent of publishing.** The broadcast renderer and media relay run alongside the interactive room. Encoder and destination failures affect publication status. The room keeps playing. A renderer recovering from a failure catches up from the room checkpoint and rejoins at a safe boundary. Spectators use the media player, which keeps audience distribution off the room’s interactive WebSocket path.

## 4. MVP phases, code hooks, and scale tests

### Three build phases

| Phase | Build | Acceptance |
| --- | --- | --- |
| **1. First playable room** | One original rack and one phrase composer, one forest chamber with 3D and parallax views, a local live pixel loop, reeded-glass wobble, specimen HUD, and kinetic text. Use three authored morph cues and a visible feedback toggle to isolate the loop. | The room develops audibly for ten minutes without input. The same seed and recorded inputs reproduce exact event counts, frames, and quantized controls. Different seeds produce distinct versions of the motif. A color shift changes the defined rack parameters. A burst of motion changes the next bar while preserving its downbeat. Measure a 15-minute run with no audio underruns on the reference devices and a 60 FPS target on the desktop tier. |
| **2. Play together** | Implement invites, host approval, revisioned cue scheduling, checkpoint/rejoin, one producer lease per room, durable feedback blocks, and playback clock correction. Keep the same composition and rack while testing transport. | Two separate browsers play the same event sequence and shared feedback automation. Target under 20 ms p95 estimated onset skew on the agreed test network with wired outputs. Test lost, delayed, and duplicate blocks, producer replacement, suspended tabs, reconnect mid-morph, and room process restart. Measure the local A/V offset with a controlled visual and audio marker. |
| **3. Prompt it and expand the catalog** | Add the semantic router, curated rack and composition candidates, semantic search, preview, and one asynchronous art generation pipeline. Pilot the preset authoring and DSP qualification workflow. | A guest proposes a musical direction, the host approves it, and both hear the same evolving result while watching it appear in the scene. Rejoining from an invite restores the current performance. Swapping materials keeps the audio playable, and a stale artwork result leaves the newer choice active. |

**Spectator companion release.** Start once shared playback is stable in phase 2. Ship a fixed scene view with the live room mix, then validate one external destination before adding simultaneous distribution. Check that an approved morph appears on the watch page at the same musical boundary as in the interactive room, with audio and video aligned in the recording. Pause or disconnect a destination and confirm that the room and other destinations keep playing. Track spectator delay separately from interactive sync.

Evaluate the piece by listening for motif recognition, development, pacing, and how easily people can hear what their prompt changed. Keep automated golden fixtures for score, DSP, and telemetry behavior. Test the optical and sonic feedback loop together with real browser/GPU measurements.

### Hook into the current codebase

| Existing entry point | Proposed hook |
| --- | --- |
| [Room stage in `oblique-web/src/app.js`](../packages/oblique-web/src/app.js#L397) | Mount a stable stage canvas and player controller inside `.room-stage`. The current route uses `innerHTML` to replace the shell. Keep the canvas and AudioContext mounted across prompt updates and UI mode changes. Dispose listeners, GPU resources, and the transport on room exit. |
| [Room layout styles](../packages/oblique-web/src/styles.css#L389) | Position the specimen label and telemetry panel inside the existing stage. Mount an HTML HUD for labels, controls, and accessibility and a Canvas 2D view for high-rate traces. Keep the text mesh inside the room renderer. |
| Proposed `packages/oblique-web/src/room/scene/room-renderer.ts` | Own the scene, camera, glass and fog materials, text meshes, and render passes. Give the main view and measurement view the same scene state. Run the measurement pass before display effects and text. |
| Proposed `packages/oblique-web/src/room/scene/rgba-sampler.ts` | Own target and readback pooling, capture stamps, reduction, and the local meter trace. Expose a producer adapter that submits measurements only while the lease is active. |
| Proposed `packages/oblique-web/src/room/audio/` and `packages/oblique-engine/` | Put the composition Worker and AudioWorklet wiring in the browser package. Put original deterministic composition, instrument DSP, serializable state, and headless fixtures in the engine package. Deliver approved inputs ahead of time and keep unbounded work outside the worklet. |
| [Existing Zod contracts](../packages/oblique-contracts/src/index.ts#L47) | Add versioned performance, telemetry, prompt intent, cue, and feedback schemas. Map the current prototype’s scene/music fields into starter recipes and an initial rack for migration. |
| [Existing evolve endpoint](../packages/oblique-api/src/index.ts#L387) | Use the current route as the integration seam for prompt intake. Replace its immediate demo-state mutation with proposal and approval commands for the room coordinator. Give the shared timeline a single writer. Put feedback ingestion, deduplication, lease, and commit logic in the same room Durable Object. |
| [Existing stream target contract](../packages/oblique-contracts/src/index.ts#L70) | Extend target status for the watch page and external outlets. Use an operator-authorized command to start or stop a session. Put rendering and publishing in a separate broadcast process that reuses the scene and engine packages. |

### Test scale explicitly

These are proposed load-test scenarios and budgets. Set measured ceilings before committing to a capacity or cost claim.

| Dimension | Scenario and measurements |
| --- | --- |
| Musical breadth | Generate hundreds of long performances across a seed corpus and curated intent changes. Check exact event timing on replay, invalid notes and voice allocation, phrase and motif recurrence, clipping, and excessive repetition. Audition a representative subset for continuity and expressive prompt response. |
| Catalog | Search 5,000+ racks with realistic compatibility filters and composition pairings. Measure p95 lookup, suggested-pair compatibility, cache size and hit rate, preload delay, and quality of the top candidates before adding an approximate index. |
| Client DSP and graphics | Run on named desktop and mobile references. Measure audio underruns and callback p99 during a two-rack crossfade and scene rendering. A 128-frame block at 48 kHz represents about 2.67 ms. Reserve substantial callback headroom. Measure frame times, readback latency, dropped captures, GPU loss, and feedback stability separately. A degraded capture tier keeps the score running. |
| Multiplayer fanout | Start at 1,000 active rooms × 10 listeners, or 10,000 sockets. One prompt per room per minute is about 17 intake requests per second before retries. At two feedback blocks per room per second, all rooms sampling would produce about 2,000 durable block commits and 20,000 listener deliveries per second across the fleet. At a provisional 100–300 payload bytes per block, that is roughly 2–6 MB/s of listener payload before framing. Measure actual encoded bytes, persistence costs, delivered-ahead margins, prompt lead time, and reconnect backlog. Test larger single-room events independently. [Durable Object limits](https://developers.cloudflare.com/durable-objects/platform/limits/) |
| Idle rooms and failures | Exercise active and idle mixes, sleep/wake cycles, dropped asset jobs, and a producer going offline at a window boundary. Only keep the feedback stream active while it is being used. Test atomic cue and block writes, retention and compaction, and restore from checkpoints. |
| Spectator distribution | Measure encoder resources per broadcast room, shared-output bitrate, platform delay, audio/video alignment, and reconnect time per destination. Verify that audience growth uses the media delivery path and that destination failures leave the interactive room healthy. |

## 5. Future horizons and research basis

- **Spatial audio.** Add positionable musical stems and local listener-relative rendering. Keep the shared musical clock and pre-listener telemetry. Give optional WebRTC conversation its own transport.
- **Creator rack marketplace.** Let creators publish signed, versioned preset and composition bundles from approved primitives, with rights metadata, processor and voice limits, dependency hashes, and deterministic fixtures. Existing rooms pin the exact release they play.
- **AI co-performers.** Give room agents a set of musical and scene actions with host-defined frequency and intensity limits. Agents can make proposals at phrase or section boundaries through the same cue path as people.
- **XR and portable rooms.** Add a WebXR view over the same score, scene recipes and bus. Export glTF assets with an Obliq manifest for transport, rack references, feedback policy, and shader bindings. [WebXR](https://www.w3.org/TR/webxr/) · [glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)

### Creative and technical references

| Reference | What it informs in Obliq |
| --- | --- |
| **Yanick Dusseault / Duss.o Labs** | The brief supplies LAB/017 “Telemetry,” LAB/018 “Wobbles,” “Latency,” and LAB/008 “Last Week In…” as references for feedback, rhythmic optics, and framing. A public index preserves the Wobbles caption and points to the artist’s post. The original Instagram posts were inaccessible during research, so the proposed pixel loop, clock mapping, glass shader, and typography are Obliq’s interpretations of the brief. [Artist profile](https://raynault.com/fr/notre-equipe/yanick-dusseault) · [LAB account](https://www.instagram.com/d__u__s__s__o_____l__a__b__s/) · [Wobbles original link](https://www.instagram.com/p/Deo3kxCzNfi/) · [Indexed Wobbles caption](https://dejaviewed.dev/e/Deo3kxCzNfi) |
| **Gordon Pask, Musicolour** | Pask describes an adaptive relationship among sound, light, and the performer. The design lesson for Obliq is to make room motion an input to how a performance evolves. [Pask’s Musicolour case history](https://pangaro.com/pask/Pask%20Cybernetic%20Serendipity%20Musicolour%20and%20Colloquy%20of%20Mobiles.pdf) |
| **Brian Eno and Peter Chilvers, Bloom** | An instrument that can be played or left to play itself is a useful bar for the room’s idle experience. [Original developers’ Bloom demonstration](https://www.youtube.com/watch?v=uwfudk4jftI) |
| **Lopez Duarte, Hutchings and McCormack, and Engels et al.** | These adaptive scoring and real-time generation systems give precedents for connecting composition to changes in an interactive world. Obliq’s design puts long-term musical memory in motif and section state and handles short-term reactions through scheduled cues and bounded rack feedback. [Modular adaptive scoring](https://doi.org/10.7146/se.v9i1.118245) · [Adaptive Music Composition for Games](https://doi.org/10.1109/TG.2019.2921979) · [Automatic Real-Time Music Generation for Games](https://cdn.aaai.org/ojs/12775/12775-52-16292-1-2-20201228.pdf) |
| **Audiokinetic interactive music authoring** | Authored transitions can maintain musical continuity. Use that pattern for phrase and section boundaries while Obliq produces the notes through its own generative grammar. [Wwise interactive transition guide](https://www.audiokinetic.com/download/documents/WwiseProjectAdventure_en.pdf#page=168) |
