import { createRoomAudio, loadGlassChamberPattern } from "./audio.js";
import { createRoomScene, sampleRoomImage } from "./scene.js?stage=still";
import { CONTROL_IDS } from "./room-config.js?stage=still";
import { proposeRoomMorph } from "./morph-controls.js";

const BASELINE_FEEDBACK = { red: 0.5, green: 0.5, blue: 0.5, alpha: 1, luma: 0.5, motion: 0 };
const SECTIONS = ["Opening", "Development", "Break", "Return"];
const INITIAL_TELEMETRY = {
  frame: 0,
  sampleRate: 48000,
  lfo: 0,
  envelope: 0,
  warmth: 0.42,
  fog: 0.48,
  phase: 0,
  mood: 0,
  section: 0,
  resonance: 0.2,
  space: 0.42,
  wavetableScan: 0.45,
};

const unit = (value) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

function formatTime(frame, sampleRate) {
  const seconds = Math.max(0, Math.floor(frame / sampleRate));
  return [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");
}

function controlMarkup({ id, label, initial, options }) {
  const track = options
    ? `<select data-control="${id}">${options.map(({ value, label: name }) =>
        `<option value="${value}" ${value === initial ? "selected" : ""}>${name}</option>`).join("")}</select>`
    : `<input type="range" min="0" max="100" value="${initial}" data-control="${id}">
       <output aria-hidden="true">${initial}%</output>`;
  return `<label class="room-knob"><span>${label}</span>${track}</label>`;
}

function rackControlsMarkup(groups) {
  return groups.map(({ label, knobs }) =>
    `<fieldset class="room-voice-controls"><legend>${label}</legend>
      ${knobs.map(controlMarkup).join("")}
    </fieldset>`).join("");
}

function directionMarkup(direction, index) {
  return `<button type="button" data-direction="${index}" aria-pressed="false">${direction.name}</button>`;
}

function roomMarkup(exitHref, room) {
  const backLabel = exitHref === "#/rooms" ? "Rooms" : "Lobby";
  return `
    <main class="moss-room${room.theme ? ` ${room.theme}` : ""}" aria-labelledby="moss-title">
      <header class="moss-topbar">
        <a class="moss-exit" href="${exitHref}"><span aria-hidden="true">←</span> ${backLabel}</a>
        <span class="moss-wordmark">OBLIQ</span>
        <span class="moss-number">Room 0${room.number}</span>
      </header>

      <section class="moss-stage" aria-label="${room.scene.label}">
        ${room.scene.image
          ? `<img class="moss-scene" src="${new URL(room.scene.image, import.meta.url).href}" alt="" draggable="false">`
          : `<canvas class="moss-scene" aria-hidden="true"></canvas>`}
        <div class="moss-shade" aria-hidden="true"></div>
        <div class="moss-time" aria-hidden="true"><span class="moss-dot"></span><span data-time>00:00</span></div>
        <div class="moss-verse" aria-hidden="true" hidden></div>
        <div class="moss-stage-content">
          <div>
            <h1 id="moss-title" tabindex="-1">${room.title}</h1>
            <p data-playback-status role="status">Enter to hear the room compose in real time.</p>
          </div>
          <button type="button" class="moss-transport" data-transport>Enter room</button>
        </div>
      </section>

      <div class="moss-details">
        <section class="moss-panel" aria-labelledby="moss-morph">
          <h2 id="moss-morph">Morph the room</h2>
          <form data-cue-form>
            <label for="room-prompt">Direction</label>
            <div class="moss-prompt-row">
              <input id="room-prompt" type="text" name="prompt" placeholder="${room.placeholder}" maxlength="120" required autocomplete="off">
              <button type="submit">Preview morph</button>
            </div>
            <div class="moss-directions" aria-label="Preset directions" role="group">
              ${room.presets.map(directionMarkup).join("")}
            </div>
            <div class="moss-preview" data-preview hidden>
              <div>
                <strong data-preview-title></strong>
                <p data-preview-copy></p>
              </div>
              <button type="button" data-apply disabled>Apply morph</button>
            </div>
            <p class="moss-cue-status" data-cue-status role="status"></p>
          </form>
        </section>

        <section class="moss-panel moss-rack" aria-labelledby="moss-rack">
          <div class="moss-rack-heading">
            <div>
              <h2 id="moss-rack">${room.rackName}</h2>
              <p>Rack ${room.number} <span aria-hidden="true">·</span> ${room.bpm} BPM${room.pattern ? "" : ` <span aria-hidden="true">·</span> Seed ${room.seed.toString(16).toUpperCase()}`} <span data-renderer></span></p>
            </div>
            <label class="moss-feedback"><input type="checkbox" data-feedback ${room.visualFeedback === false ? "" : "checked"}> Visual feedback</label>
          </div>
          <div class="room-rack-controls">${rackControlsMarkup(room.controls)}</div>
          ${room.pattern ? `<div class="room-pattern" data-pattern aria-label="Step pattern">
            <div class="room-pattern-heading"><h3>Step pattern</h3>
              <div class="room-pattern-navigation">
                <label><input type="checkbox" data-pattern-follow checked> Follow playback</label>
                <label>Bar <select data-pattern-bar aria-label="Pattern bar"></select></label>
              </div>
            </div>
            <div class="room-pattern-transport" data-pattern-transport hidden>
              <span data-pattern-playing></span>
              <div class="room-pattern-playhead" data-pattern-playhead aria-hidden="true" hidden></div>
            </div>
            <div data-pattern-lanes></div>
            <p class="moss-cue-status" data-pattern-status role="status"></p>
          </div>` : ""}
          <p class="moss-cue-status room-parameter-status" data-parameter-status role="status"></p>
          ${room.listeningLab ? `<a href="${room.listeningLab}" target="_blank" rel="noopener">Listening Lab</a>` : ""}
          ${room.alternate ? `<a class="room-alternate" href="${room.alternate.href}">${room.alternate.label}</a>` : ""}
          <canvas class="moss-scope" width="448" height="70" aria-hidden="true"></canvas>
          <div class="moss-signals">
            <div class="moss-scope-key" aria-hidden="true"><span>Phase</span><span>Envelope</span></div>
            <div class="moss-spectrum" aria-label="Feedback color channels" role="group">
              <meter min="0" max="1" value="0" data-channel="red" aria-label="Red"></meter>
              <meter min="0" max="1" value="0" data-channel="green" aria-label="Green"></meter>
              <meter min="0" max="1" value="0" data-channel="blue" aria-label="Blue"></meter>
              <meter min="0" max="1" value="0" data-channel="alpha" aria-label="Opacity"></meter>
            </div>
          </div>
          <dl class="moss-readings">
            <div><dt>Section</dt><dd data-section>Opening</dd></div>
            <div><dt>Direction</dt><dd data-mood>${room.presets[0].name}</dd></div>
            <div><dt>Luminance</dt><dd data-light>—</dd></div>
            <div><dt>Motion</dt><dd data-motion>—</dd></div>
          </dl>
        </section>
      </div>
    </main>
  `;
}

function makeScope(canvas) {
  const context = canvas.getContext("2d");
  const phases = new Float32Array(96);
  const envelopes = new Float32Array(96);
  let cursor = 0;
  let available = 0;

  function trace(values, color, width, height) {
    context.beginPath();
    context.strokeStyle = color;
    context.lineWidth = 1.5;
    for (let index = 0; index < available; index += 1) {
      const position = (cursor - available + index + values.length) % values.length;
      const x = width - 2 - (available - index - 1) * (width - 4) / (values.length - 1);
      const y = 7 + (1 - values[position]) * (height - 14);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }

  function draw() {
    if (!context) return;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    context.beginPath();
    context.strokeStyle = "rgba(203, 220, 192, 0.14)";
    context.lineWidth = 1;
    for (let step = 1; step <= 3; step += 1) {
      context.moveTo(0, height * step / 4);
      context.lineTo(width, height * step / 4);
    }
    context.stroke();
    trace(phases, "#c3d9ae", width, height);
    trace(envelopes, "#b9a17d", width, height);
  }

  draw();
  return {
    reset() {
      cursor = 0;
      available = 0;
      draw();
    },
    push(telemetry) {
      phases[cursor] = unit(telemetry.lfo);
      envelopes[cursor] = unit(telemetry.envelope);
      cursor = (cursor + 1) % phases.length;
      available = Math.min(phases.length, available + 1);
      draw();
    },
  };
}

export function mountPlayableRoom(app, { room: definition, exitHref = "#/login" }) {
  const seed = definition.seed ^ crypto.getRandomValues(new Uint32Array(1))[0];
  const room = { ...definition, seed: seed >>> 0 };
  const { presets } = room;
  app.innerHTML = roomMarkup(exitHref === "#/rooms" ? "#/rooms" : "#/login", room);
  const root = app.querySelector(".moss-room");
  const read = (selector) => root.querySelector(selector);
  const transport = read("[data-transport]");
  const playbackStatus = read("[data-playback-status]");
  const cueStatus = read("[data-cue-status]");
  const prompt = read("#room-prompt");
  const preview = read("[data-preview]");
  const apply = read("[data-apply]");
  const verse = read(".moss-verse");
  const feedback = read("[data-feedback]");
  const scope = makeScope(read(".moss-scope"));
  const time = read("[data-time]");
  const section = read("[data-section]");
  const moodLabel = read("[data-mood]");
  const light = read("[data-light]");
  const motion = read("[data-motion]");
  const directions = [...root.querySelectorAll("[data-direction]")];
  const channels = [...root.querySelectorAll("[data-channel]")];
  const parameters = new Map(room.controls.flatMap(({ knobs }) => knobs.map((knob) => [knob.id, knob])));
  const knobs = new Map([...root.querySelectorAll("[data-control]")].map((element) => [element.dataset.control, element]));
  const listeners = new AbortController();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let latest = INITIAL_TELEMETRY;
  let didStart = false;
  let playing = false;
  let pending = false;
  let disposed = false;
  let selected = null;
  let caption = "";
  let nextCaption;
  let verseEndFrame = 0;
  let raf = 0;
  let playbackVersion = 0;
  let clockSecond = -1;
  let meterFrame = 0;
  let shownMood = 0;
  let shownSection = 0;
  let updatePatternPlayhead;
  let stillImageFeedback = BASELINE_FEEDBACK;

  function refreshApply() {
    apply.disabled = selected === null || !playing || pending;
    apply.textContent = pending ? "Morph queued" : "Apply morph";
  }

  const audio = createRoomAudio({
    seed: room.seed,
    profile: room.profile,
    bpm: room.bpm,
    renderer: room.renderer,
    texturePitch: room.texturePitch,
    onRenderer(renderer) {
      const label = { "glass-chamber": "openDAW", opendaw: "openDAW Cubed", open303: "Open303", native: "Native" }[renderer];
      read("[data-renderer]").textContent = `· ${label}`;
      const echo = knobs.get("voice.echo");
      if (echo) echo.disabled = renderer !== "open303";
      const synthGate = knobs.get("voice.motion");
      if (synthGate) synthGate.disabled = renderer === "opendaw";
      for (const id of ["voice.lowMids", "voice.drive", "voice.grit"]) {
        const knob = knobs.get(id);
        if (knob) knob.disabled = renderer === "opendaw";
      }
      const longKick = knobs.get("drums.kit")?.querySelector('option[value="0.5"]');
      if (longKick) longKick.disabled = renderer === "opendaw";
    },
    onParameter(event) {
      if (event.id !== CONTROL_IDS["drums.kit"]) return;
      const target = read("[data-parameter-status]");
      const bars = event.frame / ((240 * event.sampleRate) / room.bpm);
      target.textContent = event.state === "scheduled"
        ? `Kit change queued for bar ${Math.round(bars) + 1}.`
        : "Drum kit changed.";
    },
    onTelemetry(sample) {
      if (disposed) return;
      latest = sample;
      const sampleRate = sample.sampleRate ?? INITIAL_TELEMETRY.sampleRate;
      const elapsed = Math.floor(sample.frame / sampleRate);
      if (elapsed !== clockSecond) {
        clockSecond = elapsed;
        time.textContent = formatTime(sample.frame, sampleRate);
      }
      if (sample.section !== shownSection) {
        shownSection = sample.section;
        section.textContent = SECTIONS[shownSection] ?? "Opening";
      }
      if (sample.mood !== shownMood) {
        shownMood = sample.mood;
        moodLabel.textContent = presets[shownMood]?.name ?? presets[0].name;
      }
      if (sample.frame >= meterFrame) {
        scope.push(sample);
        meterFrame = sample.frame + sampleRate / 30;
      }
      updatePatternPlayhead?.(sample.bar, sample.step);
      if (!verse.hidden && sample.frame >= verseEndFrame) verse.hidden = true;
    },
    onCue(event) {
      if (disposed) return;
      const direction = presets[event.mood]?.name;
      if (!direction) return;
      const sampleRate = event.sampleRate ?? latest.sampleRate ?? INITIAL_TELEMETRY.sampleRate;
      if (event.state === "scheduled") {
        cueStatus.textContent = `${direction} joins the score at ${formatTime(event.frame, sampleRate)}.`;
      } else if (event.state === "applied") {
        pending = false;
        const appliedCaption = nextCaption || direction;
        cueStatus.textContent = appliedCaption === direction
          ? `${direction} is now playing.`
          : `“${appliedCaption}” is now playing as ${direction.toLowerCase()}.`;
        verse.textContent = appliedCaption;
        verse.hidden = false;
        verseEndFrame = event.frame + 4 * sampleRate;
        refreshApply();
      }
    },
    onError(error) {
      if (disposed) return;
      playbackVersion += 1;
      if (pending) cueStatus.textContent = "The queued morph was cleared.";
      pending = false;
      didStart = false;
      playing = false;
      root.classList.remove("is-playing");
      transport.textContent = "Enter room";
      latest = INITIAL_TELEMETRY;
      clockSecond = -1;
      meterFrame = 0;
      shownMood = 0;
      shownSection = 0;
      time.textContent = "00:00";
      moodLabel.textContent = presets[0].name;
      section.textContent = SECTIONS[0];
      verse.hidden = true;
      scope.reset();
      updatePatternPlayhead?.();
      playbackStatus.textContent = error?.message || "The room audio could not start.";
      refreshApply();
    },
  });

  function showFeedback(sample) {
    if (disposed) return;
    for (const meter of channels) meter.value = unit(sample[meter.dataset.channel]);
    light.textContent = `${Math.round(unit(sample.luma) * 100)}%`;
    motion.textContent = `${Math.round(unit(sample.motion) * 100)}%`;
    if (playing && feedback.checked) audio.setFeedback(sample);
  }

  const sceneElement = read(".moss-scene");
  const scene = room.scene.image ? null : createRoomScene(sceneElement, { reducedMotion, onFeedback: showFeedback });
  if (room.scene.image) {
    const sampleStillImage = () => sampleRoomImage(sceneElement, (sample) => {
      stillImageFeedback = sample;
      showFeedback(sample);
    });
    if (sceneElement.complete) sampleStillImage();
    else listen(sceneElement, "load", sampleStillImage);
  }

  function draw() {
    scene.update(latest);
    raf = requestAnimationFrame(draw);
  }

  function choose(index, text) {
    selected = index;
    caption = text;
    preview.hidden = index === null;
    directions.forEach((button, direction) => button.setAttribute("aria-pressed", String(direction === index?.mood)));
    if (index !== null) {
      const direction = presets[index.mood];
      read("[data-preview-title]").textContent = direction?.name ?? "Texture";
      read("[data-preview-copy]").textContent = direction?.detail ?? index.updates.map(({ id, value }) =>
        `${parameters.get(id).label} ${value}%`).join(" · ");
    }
    refreshApply();
  }

  function listen(target, event, handler) {
    target.addEventListener(event, handler, { signal: listeners.signal });
  }

  if (room.pattern) {
    const picker = read("[data-pattern-bar]");
    const follow = read("[data-pattern-follow]");
    const playback = read("[data-pattern-transport]");
    const playingLabel = read("[data-pattern-playing]");
    const playhead = read("[data-pattern-playhead]");
    const laneList = read("[data-pattern-lanes]");
    const status = read("[data-pattern-status]");
    picker.disabled = true;
    status.textContent = "Loading pattern…";
    void loadGlassChamberPattern().then((pattern) => {
      if (disposed) return;
      const active = new Map(pattern.lanes.map(({ id, active: steps }) => [id, new Set(steps)]));
      const names = new Map(pattern.lanes.map(({ id, label }) => [id, label]));
      const mutedTracks = new Set();
      for (let bar = 0; bar < pattern.bars; bar += 1) picker.add(new Option(String(bar + 1), String(bar)));
      picker.disabled = false;
      status.textContent = "Step edits apply to the selected bar. Use the speaker to mute a track for all bars.";
      laneList.innerHTML = pattern.lanes.map(({ id, label }) =>
        `<div class="room-pattern-lane">
          <div class="room-pattern-lane-heading">
            <button type="button" class="room-track-mute" data-track-mute="${id}" aria-label="Mute ${label}"
              title="Mute ${label}" aria-pressed="false">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M11 4 5 9H2v6h3l6 5Z"/>
                <path class="room-track-waves" d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>
                <path class="room-track-muted-mark" d="m16 9 6 6m0-6-6 6"/>
              </svg>
            </button>
            <span>${label}</span>
          </div>
          <div class="room-pattern-steps" role="group" aria-label="${label}">
            ${Array.from({ length: pattern.steps }, (_, step) =>
              `<button type="button" data-pattern-lane="${id}" data-pattern-step="${step}"
                aria-label="${label}, step ${step + 1}" aria-pressed="false">${step + 1}</button>`).join("")}
          </div></div>`).join("");
      playhead.innerHTML = Array.from({ length: pattern.steps }, () => "<span></span>").join("");
      const buttons = [...laneList.querySelectorAll("[data-pattern-step]")];
      const indicators = [...playhead.children];
      let highlightedButtons = [];
      let highlightedIndicator;
      let liveBar;
      let liveStep;
      function paintPlayhead() {
        const isPlaying = Number.isInteger(liveBar) && Number.isInteger(liveStep);
        playback.hidden = !isPlaying;
        const editingLiveBar = liveBar === Number(picker.value);
        playhead.hidden = !isPlaying || editingLiveBar;
        playingLabel.textContent = isPlaying ? `Playing bar ${liveBar + 1} · Step ${liveStep + 1}` : "";
        for (const button of highlightedButtons) button.classList.remove("is-current");
        highlightedButtons = isPlaying && editingLiveBar
          ? buttons.filter((button) => Number(button.dataset.patternStep) === liveStep) : [];
        for (const button of highlightedButtons) button.classList.add("is-current");
        highlightedIndicator?.classList.remove("is-current");
        highlightedIndicator = playhead.hidden ? undefined : indicators[liveStep];
        highlightedIndicator?.classList.add("is-current");
      }
      function paintSteps() {
        const offset = Number(picker.value) * pattern.steps;
        for (const button of buttons) {
          const { patternLane, patternStep } = button.dataset;
          button.setAttribute("aria-pressed", String(active.get(patternLane).has(offset + Number(patternStep))));
        }
      }
      function followBar() {
        if (follow.checked && Number.isInteger(liveBar) && Number(picker.value) !== liveBar) {
          picker.value = String(liveBar);
          paintSteps();
        }
      }
      updatePatternPlayhead = (bar, step) => {
        if (liveBar === bar && liveStep === step) return;
        liveBar = bar;
        liveStep = step;
        followBar();
        paintPlayhead();
      };
      listen(picker, "change", () => {
        follow.checked = false;
        paintSteps();
        paintPlayhead();
      });
      listen(follow, "change", () => {
        followBar();
        paintPlayhead();
      });
      listen(laneList, "click", (event) => {
        const mute = event.target.closest("[data-track-mute]");
        if (mute) {
          const lane = mute.dataset.trackMute;
          const muted = !mutedTracks.has(lane);
          audio.setTrackMute(lane, muted);
          if (muted) mutedTracks.add(lane);
          else mutedTracks.delete(lane);
          mute.setAttribute("aria-pressed", String(muted));
          mute.title = `${muted ? "Unmute" : "Mute"} ${names.get(lane)}`;
          mute.closest(".room-pattern-lane").classList.toggle("is-muted", muted);
          status.textContent = muted
            ? `${names.get(lane)} muted across all bars. Existing reverb tails can still fade out.`
            : `${names.get(lane)} unmuted.`;
          return;
        }
        const button = event.target.closest("[data-pattern-step]");
        if (!button) return;
        const { patternLane } = button.dataset;
        const step = Number(button.dataset.patternStep);
        const bar = Number(picker.value);
        const key = bar * pattern.steps + step;
        const steps = active.get(patternLane);
        const enabled = !steps.has(key);
        audio.setPatternStep(patternLane, bar, step, enabled);
        if (enabled) steps.add(key);
        else steps.delete(key);
        button.setAttribute("aria-pressed", String(enabled));
        status.textContent = `${names.get(patternLane)}, bar ${bar + 1}, step ${step + 1} ${enabled ? "on" : "off"}.`;
      });
      paintSteps();
      if (playing) updatePatternPlayhead(latest.bar, latest.step);
    }).catch((error) => {
      if (!disposed) status.textContent = error.message;
    });
  }

  function adjust(parameter, value) {
    const control = knobs.get(parameter);
    if (!control) return;
    control.value = String(value);
    const label = control.closest("label").querySelector("output");
    if (label) label.textContent = `${value}%`;
    audio.setParameter(parameter, parameters.get(parameter).options ? value : value / 100);
  }

  for (const [parameter, control] of knobs) {
    listen(control, "input", () => adjust(parameter, Number(control.value)));
  }

  listen(transport, "click", async () => {
    const version = playbackVersion;
    transport.disabled = true;
    try {
      if (playing) {
        await audio.pause();
        if (disposed || version !== playbackVersion) return;
        playing = false;
        updatePatternPlayhead?.();
        root.classList.remove("is-playing");
        playbackStatus.textContent = "Room paused";
        transport.textContent = "Resume";
      } else {
        await audio.start();
        if (disposed || version !== playbackVersion) return;
        didStart = true;
        playing = true;
        if (!feedback.checked || room.scene.image) {
          audio.setFeedback(feedback.checked ? stillImageFeedback : BASELINE_FEEDBACK);
        }
        root.classList.add("is-playing");
        playbackStatus.textContent = "The room is composing";
        transport.textContent = "Pause";
      }
    } catch (error) {
      if (disposed || version !== playbackVersion) return;
      playbackStatus.textContent = error?.message || "The room audio could not start.";
      transport.textContent = playing ? "Pause" : didStart ? "Resume" : "Enter room";
    } finally {
      if (!disposed) {
        transport.disabled = false;
        refreshApply();
      }
    }
  });

  listen(prompt, "input", () => choose(null, ""));
  listen(read("[data-cue-form]"), "submit", (event) => {
    event.preventDefault();
    const value = prompt.value.trim();
    const proposal = proposeRoomMorph(value, room.directions, (id) => knobs.has(id) && !knobs.get(id).disabled);
    const supported = proposal.mood !== null || proposal.updates.length > 0;
    choose(supported ? proposal : null, value);
    cueStatus.textContent = supported ? "" : `Try “${room.placeholder}” or ${presets[0].name.toLowerCase()}.`;
  });
  directions.forEach((button, index) => listen(button, "click", () => {
    const text = presets[index].name;
    prompt.value = text;
    choose({ mood: index, updates: [] }, text);
    cueStatus.textContent = "";
  }));
  listen(apply, "click", () => {
    if (apply.disabled) return;
    pending = true;
    nextCaption = caption;
    refreshApply();
    cueStatus.textContent = "Scheduling the morph…";
    try {
      for (const { id, value } of selected.updates) adjust(id, value);
      if (selected.mood !== null) {
        audio.setMood(selected.mood);
      } else {
        pending = false;
        cueStatus.textContent = "Morph controls updated.";
        verse.textContent = caption;
        verse.hidden = false;
        verseEndFrame = latest.frame + 4 * latest.sampleRate;
        refreshApply();
      }
    } catch (error) {
      pending = false;
      cueStatus.textContent = error?.message || "The morph could not be scheduled.";
      refreshApply();
    }
  });

  listen(feedback, "change", () => {
    if (didStart && (!feedback.checked || room.scene.image)) {
      audio.setFeedback(feedback.checked ? stillImageFeedback : BASELINE_FEEDBACK);
    }
  });

  read("#moss-title").focus({ preventScroll: true });
  if (scene) raf = requestAnimationFrame(draw);

  return {
    dispose() {
      disposed = true;
      listeners.abort();
      cancelAnimationFrame(raf);
      try {
        scene?.dispose();
      } finally {
        audio.dispose();
      }
    },
  };
}
