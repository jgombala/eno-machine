import { ROOM_CONFIGS } from "./room/room-config.js?stage=still";
const API_BASE = "http://localhost:3101";

const state = {
  user: null,
  rooms: [],
  activeRoom: null,
  error: null,
  roomViewMode: "default",
  chatPosition: "right",
  ephemeralMessages: {},
  chatTimerId: null,
};

const seededChatBacklog = {};

const app = document.getElementById("app");
const DEMO_AUTH_STORAGE_KEY = "kyso.demoUser";
const PLAYABLE_ROOM_PATH = "/rooms/moss-creek";
const RELAY_ROOM_PATH = "/rooms/red-desert-relay";
let playableRoom = null;
let playablePath = null;
let renderVersion = 0;

const escapeHtml = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const route = () => window.location.hash.replace(/^#/, "") || "/login";
const creatorProfile = {
  name: "Kyso Studio",
  handle: "@kyso",
  subscribers: "18.4K subscribers",
  avatar: "KS",
};

const api = async (path, options = {}) => {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
    },
    ...options,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error ?? `Request failed: ${response.status}`);
  }

  return response.json();
};

const persistDemoUser = (user) => {
  if (!user) {
    window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(DEMO_AUTH_STORAGE_KEY, JSON.stringify(user));
};

const restoreDemoUser = () => {
  try {
    const raw = window.localStorage.getItem(DEMO_AUTH_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    window.localStorage.removeItem(DEMO_AUTH_STORAGE_KEY);
    return null;
  }
};

const login = async () => {
  const payload = await api("/auth/demo-login", { method: "POST" });
  state.user = payload.user;
  persistDemoUser(payload.user);
  window.location.hash = "/rooms";
};

const loadRooms = async () => {
  const payload = await api("/rooms");
  state.rooms = payload.rooms;
};

const loadRoom = async (roomId) => {
  const payload = await api(`/rooms/${roomId}`);
  state.activeRoom = payload.room;
};

const createRoom = async (form) => {
  const payload = await api("/rooms", {
    method: "POST",
    body: JSON.stringify({
      name: form.get("name"),
      scenePrompt: form.get("scenePrompt"),
      musicPrompt: form.get("musicPrompt"),
      privacy: form.get("privacy"),
    }),
  });
  await loadRooms();
  window.location.hash = `/rooms/${payload.room.summary.id}`;
};

const evolveRoom = async (roomId, prompt) => {
  const payload = await api(`/rooms/${roomId}/evolve`, {
    method: "POST",
    body: JSON.stringify({ prompt }),
  });
  state.activeRoom = payload.room;
};

const sendMessage = async (roomId, author, text, kind = "collaborator") => {
  await api(`/rooms/${roomId}/messages`, {
    method: "POST",
    body: JSON.stringify({ author, text, kind }),
  });
  await loadRoom(roomId);
};

const roomBadge = (room) => (room.isStreaming ? `${room.status} / streaming` : room.status);
const creatorActionLabel = (room) => (room.summary.status === "draft" ? "+ Create" : "+ Remix");
const authorInitials = (author) =>
  author
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "•";

const randomChatAuthors = [
  "@heshdavild",
  "@lynx-rot",
  "@coda-1t",
  "@sarah-hf6ty",
  "@ghostyy33",
  "@lyaKhuruma",
];

const randomChatLines = [
  "this room feels colder now",
  "the station hum is working",
  "push it darker",
  "more air in the reverb tail",
  "keep the windows empty",
  "this feels like orbit at 3am",
  "this one needs a longer drift before the next change lands because the current texture is finally breathing in the right way",
  "the creek motion is right now, do not rush the next evolution or it will flatten the room and make it feel like a wallpaper instead of a place",
  "can we let the low end hang for another minute and keep the top end soft because the room is getting close to that late-night window energy",
];

const buildSeededChatBacklog = (room) => {
  if (!room?.summary?.id) return [];
  if (seededChatBacklog[room.summary.id]) return seededChatBacklog[room.summary.id];

  const templates = [
    "this room is landing now",
    "leave it here for a while",
    "the image is carrying the music well",
    "this feels like the right amount of motion",
    "the atmosphere is getting stronger",
    "can we let this breathe before another evolve",
    "this one feels like a stream people could stay in for hours",
    "the room is finally starting to feel inhabited instead of generated",
    "the last shift worked because it changed the light without breaking the temperature of the music",
    "please do not over-steer it, the slow changes are the whole point here",
  ];

  const authors = [
    "@heshdavild",
    "@nisa_123-f5x",
    "@Shpirt_tdua-l5g",
    "@ghostyy33-z7r",
    "@coda-1t",
    "@Sarah-hf6ty",
    "@ManuelaFernandezB",
    "@ELDEUSXD",
    "@lyaKhuruma",
    "@JeffGombala",
  ];

  const backlog = Array.from({ length: 140 }, (_, index) => {
    const author = authors[index % authors.length];
    const template = templates[index % templates.length];
    const roomFlavor =
      room.summary.name === "Moss Creek"
        ? ["the mist is right", "the water tone is carrying it", "the greens still feel alive"][index % 3]
        : room.summary.name === "Station Zero"
          ? ["the hull reverb is perfect", "the station should stay cold", "this still feels like deep orbit"][index % 3]
          : ["the room is opening up", "the texture is getting warmer", "this should stay sparse"][index % 3];

    const variants = [
      `${template}`,
      `${template} ${roomFlavor}.`,
      `${template} ${roomFlavor}, and the last evolve finally gave the space enough depth to feel like something you could actually step into.`,
      `${template} ${roomFlavor}, but I would still keep the next move subtle so the room keeps its slow-burning tension instead of turning into noise.`,
    ];

    return {
      id: `seeded-chat-${room.summary.id}-${index}`,
      author,
      kind: "audience",
      text: variants[index % variants.length],
    };
  });

  seededChatBacklog[room.summary.id] = backlog;
  return backlog;
};

const streamStatus = (targets) => {
  if (!targets?.length) return "No stream target";
  return targets.map((target) => `${target.label} · ${target.status}`).join(" / ");
};

const roomMessages = (room) => [
  ...buildSeededChatBacklog(room),
  ...(room?.messages ?? []),
  ...(state.ephemeralMessages[room?.summary?.id ?? ""] ?? []),
];

const normalizeHandle = (author) => (author.startsWith("@") ? author : `@${author}`);

const renderChatMessages = (room) =>
  roomMessages(room)
    .map(
      (message) => `
        <div class="message-row message-${escapeHtml(message.kind)}">
          <div class="message-avatar">${escapeHtml(authorInitials(message.author))}</div>
          <div class="message-copy">
            <div class="message-inline">
              <strong>${escapeHtml(normalizeHandle(message.author))}</strong>
              <span>${escapeHtml(message.text)}</span>
            </div>
          </div>
        </div>
      `,
    )
    .join("");

const isChatFeedNearBottom = (feed) => feed.scrollHeight - feed.scrollTop - feed.clientHeight < 48;

const syncJumpToLatestButton = () => {
  const feed = document.querySelector(".messages");
  const button = document.querySelector('[data-action="jump-to-latest"]');
  if (!feed || !button) return;
  button.hidden = isChatFeedNearBottom(feed);
};

const scrollChatFeedToBottom = (behavior = "auto") => {
  const feed = document.querySelector(".messages");
  if (!feed) return;
  feed.scrollTo({ top: feed.scrollHeight, behavior });
  syncJumpToLatestButton();
};

const refreshLiveChatFeed = () => {
  if (!state.activeRoom || !route().startsWith("/rooms/")) return;
  const feed = document.querySelector(".messages");
  if (feed) {
    const shouldStickToBottom = isChatFeedNearBottom(feed);
    feed.innerHTML = renderChatMessages(state.activeRoom);
    if (shouldStickToBottom) {
      feed.scrollTop = feed.scrollHeight;
    }
    syncJumpToLatestButton();
  }
};

const pushEphemeralMessage = (roomId, message) => {
  state.ephemeralMessages[roomId] = [...(state.ephemeralMessages[roomId] ?? []), message].slice(-28);
};

const ensureChatStream = () => {
  if (!state.activeRoom || state.chatTimerId) return;

  state.chatTimerId = window.setInterval(() => {
    const roomId = state.activeRoom?.summary?.id;
    if (!roomId) return;

    pushEphemeralMessage(roomId, {
      id: `ephemeral-${Date.now()}`,
      author: randomChatAuthors[Math.floor(Math.random() * randomChatAuthors.length)],
      kind: "audience",
      text: randomChatLines[Math.floor(Math.random() * randomChatLines.length)],
    });

    if (route().startsWith("/rooms/") && state.activeRoom?.summary?.id === roomId) {
      refreshLiveChatFeed();
    }
  }, 4200);
};

const stopChatStream = () => {
  if (state.chatTimerId) {
    window.clearInterval(state.chatTimerId);
    state.chatTimerId = null;
  }
};

const renderHeader = (actionLabel = "+ Create") => `
  <header class="app-header">
    <div class="header-left">
      <button class="icon-button" type="button" aria-label="Menu">☰</button>
      <div class="brand brand-header">
        <div class="brand-mark"></div>
        <div class="brand-copy">
          <strong>ky.so</strong>
        </div>
      </div>
    </div>
    <div class="header-search">
      <input class="search-input" type="search" placeholder="Search rooms" value="lofi" />
    </div>
    <div class="header-right">
      <button class="button">${actionLabel}</button>
      <div class="profile-pill" title="${escapeHtml(state.user?.name ?? "Jeff")}">${escapeHtml(state.user?.initials ?? "JG")}</div>
    </div>
  </header>
`;

const renderLogin = () => `
  <div class="shell login">
    <section class="panel login-card">
      <span class="eyebrow">Oblique</span>
      <h1>Open a room. Shape an endless world of sound.</h1>
      <p class="lede">
        Rooms can be magical worlds or literal places: a misted forest chamber, a cold station, a cozy coffee bar.
      </p>
      <div class="button-row">
        <a class="button primary" href="#${PLAYABLE_ROOM_PATH}">Play Moss Creek</a>
        <a class="button" href="#${RELAY_ROOM_PATH}">Play Red Desert Relay</a>
        <button data-action="demo-login">Demo sign in</button>
      </div>
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
    </section>
  </div>
`;

const renderDashboard = () => `
  <div class="shell">
    ${renderHeader("+ Create")}
    <div class="dashboard-layout">
      <section class="panel section">
        <span class="eyebrow">Dashboard</span>
        <h2 class="hero-title">Rooms are doors, not files.</h2>
        <p class="muted">Seeded by the API for now, but shaped like the product we actually want to build.</p>
        <div class="doors-grid">
          <a class="door" href="#${PLAYABLE_ROOM_PATH}" style="--accent:#a9ce9a;">
            <div class="door-frame"></div>
            <span class="badge">Playable</span>
            <div>
              <h3>Moss Creek</h3>
              <p>An evolving score in a misted forest chamber.</p>
            </div>
            <div class="door-footer">
              <span>Enter room</span>
            </div>
          </a>
          <a class="door" href="#${RELAY_ROOM_PATH}" style="--accent:#e7aa78;">
            <div class="door-frame"></div>
            <span class="badge">Playable</span>
            <div>
              <h3>Red Desert Relay</h3>
              <p>A desert station with a driving acid rack and motion-controlled synths.</p>
            </div>
            <div class="door-footer"><span>Enter room</span></div>
          </a>
          ${state.rooms
            .filter((room) => room.id !== "room-red-desert-relay")
            .map(
              (room) => `
                <a class="door" href="#/rooms/${room.id}" style="--accent:${escapeHtml(room.accentColor)};">
                  <div class="door-frame"></div>
                  <span class="badge">${escapeHtml(roomBadge(room))}</span>
                  <div>
                    <h3>${escapeHtml(room.name)}</h3>
                    <p>${escapeHtml(room.mood)}</p>
                  </div>
                  <div class="door-footer">
                    <span>${escapeHtml(room.privacy)}</span>
                    <span>${room.presenceCount} present</span>
                  </div>
                </a>
              `,
            )
            .join("")}
        </div>
      </section>
      <section class="panel section">
        <span class="eyebrow">New Room</span>
        <h2 class="hero-title">Open a new threshold.</h2>
        <form id="create-room-form" class="stack">
          <div>
            <label class="label" for="name">Room name</label>
            <input class="field" id="name" name="name" placeholder="Moss Creek" required />
          </div>
          <div>
            <label class="label" for="scenePrompt">Scene prompt</label>
            <textarea id="scenePrompt" name="scenePrompt" placeholder="A cozy coffee bar at night with rain on the windows." required></textarea>
          </div>
          <div>
            <label class="label" for="musicPrompt">Music prompt</label>
            <textarea id="musicPrompt" name="musicPrompt" placeholder="Warm tape hiss, soft keys, and low conversation energy." required></textarea>
          </div>
          <div>
            <label class="label" for="privacy">Privacy</label>
            <select id="privacy" name="privacy">
              <option value="private">Private</option>
              <option value="invite_only" selected>Invite only</option>
              <option value="public">Public</option>
            </select>
          </div>
          <div class="button-row">
            <button class="primary" type="submit">Create room</button>
          </div>
        </form>
      </section>
    </div>
  </div>
`;

const renderRoom = (room) => `
  <div class="shell room-page room-shell-${escapeHtml(state.roomViewMode)}">
    ${renderHeader(creatorActionLabel(room))}
    <div class="player-layout ${state.roomViewMode === "theater" ? "chat-below" : `chat-${escapeHtml(state.chatPosition)}`}">
      <section class="panel room-shell room-stage-panel">
        <div class="room-backdrop" style="background-image:url('${escapeHtml(room.sceneState.backdropImageUrl)}');"></div>
        <div class="room-stage">
          <div class="player-controls-bottom">
            <div class="player-chiprow player-viewdock">
              <button class="icon-button view-mode ${state.roomViewMode === "default" ? "active" : ""}" type="button" data-view-mode="default" aria-label="Default view">◫</button>
              <button class="icon-button view-mode ${state.roomViewMode === "theater" ? "active" : ""}" type="button" data-view-mode="theater" aria-label="Theater mode">▭</button>
              <button class="icon-button" type="button" data-action="fullscreen-room" aria-label="Fullscreen">⛶</button>
            </div>
          </div>
        </div>
      </section>

      <aside class="panel room-chatrail ${state.roomViewMode === "theater" ? "chatrail-theater" : ""}">
        <div class="chat-head">
          <div>
            <strong>Live Chat</strong>
          </div>
          <div class="chat-head-right">
            <div class="chat-toggle">
              <button class="icon-button chat-toggle-button ${state.chatPosition === "right" ? "active" : ""}" type="button" data-chat-position="right" aria-label="Chat on right">↗</button>
              <button class="icon-button chat-toggle-button ${state.chatPosition === "below" ? "active" : ""}" type="button" data-chat-position="below" aria-label="Chat below">↧</button>
            </div>
            <span class="chat-presence">● ${room.participants.length}</span>
          </div>
        </div>
        <div class="chat-pinned">
          <div class="chat-pinned-avatar">KS</div>
          <div class="chat-pinned-copy">
            <strong>${escapeHtml(creatorProfile.name)}</strong>
            <span>New drift drop! ${escapeHtml(room.summary.name)} is live.</span>
          </div>
          <button class="chat-more" type="button" aria-label="More">⋮</button>
        </div>
        <div class="messages">
          ${renderChatMessages(room)}
        </div>
        <button class="jump-latest" type="button" data-action="jump-to-latest" aria-label="Jump to latest messages" hidden>↓</button>
        <form id="message-form" class="chat-form">
          <div class="chat-inputrow">
            <input class="chat-textinput" name="text" placeholder="Chat..." />
            <button class="chat-iconbutton" type="button" aria-label="Emoji">☺</button>
            <button class="chat-sendbutton" type="submit" aria-label="Send">➤</button>
          </div>
        </form>
      </aside>

      <section class="room-below">
        <div class="room-below-main">
          <h1 class="room-title below-title">${escapeHtml(room.summary.name)}</h1>
          <p class="room-statusline">${escapeHtml(room.musicState.statusLine)}</p>
          <div class="creator-row">
            <div class="creator-block">
              <div class="profile-pill large">${escapeHtml(creatorProfile.avatar)}</div>
              <div class="creator-copy">
                <strong>${escapeHtml(creatorProfile.name)}</strong>
                <span>${escapeHtml(creatorProfile.subscribers)}</span>
              </div>
              <button class="button">Join</button>
              <button class="button primary">Subscribe</button>
            </div>
            <div class="action-row room-actions">
              <button class="button">👍 3.3K</button>
              <button class="button">👎</button>
              <button class="button">Share</button>
              <button class="button">Save</button>
            </div>
          </div>
          <div class="room-description">
            <p>${escapeHtml(room.summary.scenePrompt)}</p>
            <p>${escapeHtml(streamStatus(room.streamTargets))}</p>
          </div>
          <section class="panel-strip evolve-drawer">
            <div class="dock-head">
              <span class="label">Evolve room</span>
              <div class="participants">
                ${room.participants
                  .map((participant) => `<div class="avatar" title="${escapeHtml(participant.name)}">${escapeHtml(participant.initials)}</div>`)
                  .join("")}
              </div>
            </div>
            <form id="evolve-form" class="dock-form">
              <textarea name="prompt" placeholder="Change the room gently without breaking the mood." required></textarea>
              <div class="button-row">
                <button class="primary" type="submit">Evolve room</button>
              </div>
            </form>
          </section>
        </div>
      </section>
    </div>
  </div>
`;

const bindEvents = () => {
  document.querySelector('[data-action="demo-login"]')?.addEventListener("click", async () => {
    try {
      state.error = null;
      await login();
      await render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.getElementById("create-room-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await createRoom(form);
    await loadRoom(route().split("/")[2]);
    render();
  });

  document.getElementById("evolve-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await evolveRoom(state.activeRoom.summary.id, form.get("prompt"));
    render();
  });

  document.getElementById("message-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await sendMessage(state.activeRoom.summary.id, state.user?.initials ?? "JG", form.get("text"));
    render();
  });

  document.querySelectorAll("[data-view-mode]").forEach((button) => {
    button.addEventListener("click", (event) => {
      state.roomViewMode = event.currentTarget.getAttribute("data-view-mode");
      render();
    });
  });

  document.querySelectorAll("[data-chat-position]").forEach((button) => {
    button.addEventListener("click", (event) => {
      state.chatPosition = event.currentTarget.getAttribute("data-chat-position");
      render();
    });
  });

  document.querySelector(".messages")?.addEventListener("scroll", syncJumpToLatestButton);

  document.querySelector('[data-action="jump-to-latest"]')?.addEventListener("click", () => {
    scrollChatFeedToBottom("smooth");
  });

  document.querySelector('[data-action="fullscreen-room"]')?.addEventListener("click", async () => {
    const layout = document.querySelector(".player-layout");
    if (!layout) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    await layout.requestFullscreen();
  });
};

const render = async () => {
  const version = ++renderVersion;
  const path = route();

  const room = Object.hasOwn(ROOM_CONFIGS, path) ? ROOM_CONFIGS[path] : undefined;
  if (room) {
    stopChatStream();
    if (playableRoom && playablePath === path) return;
    playableRoom?.dispose();
    playableRoom = null;
    playablePath = null;
    try {
      const { mountPlayableRoom } = await import("./room/room-view.js?stage=still");
      if (version !== renderVersion || route() !== path) return;
      playableRoom = mountPlayableRoom(app, {
        exitHref: state.user || restoreDemoUser() ? "#/rooms" : "#/login",
        room,
      });
      playablePath = path;
    } catch (error) {
      if (version !== renderVersion || route() !== path) return;
      app.innerHTML = `<div class="shell login"><section class="panel login-card">
        <h1>${room.title}</h1>
        <p role="status"></p>
        <a class="button" href="#/login">Back to the lobby</a>
      </section></div>`;
      app.querySelector("[role=status]").textContent = error.message || "The room could not load.";
    }
    return;
  }

  playableRoom?.dispose();
  playableRoom = null;
  playablePath = null;
  state.error = null;

  try {
    if (!state.user) {
      state.user = restoreDemoUser();
    }

    if (path === "/login" || !state.user) {
      stopChatStream();
      app.innerHTML = renderLogin();
      bindEvents();
      return;
    }

    if (path === "/rooms") {
      stopChatStream();
      await loadRooms();
      if (version !== renderVersion || route() !== path) return;
      app.innerHTML = renderDashboard();
      bindEvents();
      return;
    }

    if (path.startsWith("/rooms/")) {
      const roomId = path.split("/")[2];
      await loadRoom(roomId);
      if (version !== renderVersion || route() !== path) return;
      app.innerHTML = renderRoom(state.activeRoom);
      bindEvents();
      ensureChatStream();
      requestAnimationFrame(() => {
        scrollChatFeedToBottom();
      });
      return;
    }

    window.location.hash = "/rooms";
  } catch (error) {
    if (version !== renderVersion || route() !== path) return;
    state.error = error.message;
    persistDemoUser(null);
    state.user = null;
    app.innerHTML = renderLogin();
    bindEvents();
  }
};

window.addEventListener("hashchange", render);
render();
