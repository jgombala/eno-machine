const runtimeConfig = window.__OBLIQ_CONFIG__ ?? window.__OBLIQUE_CONFIG__ ?? {
  apiBase: "http://localhost:3001",
  appBaseUrl: "http://localhost:4173",
  auth: {
    cognitoDomain: "",
    clientId: "",
    redirectUri: "http://localhost:4173",
    scopes: ["openid", "email", "profile"],
    previewFallbackEnabled: true,
  },
};

const state = {
  user: null,
  session: null,
  sessionValidated: false,
  rooms: [],
  starters: [],
  activeRoom: null,
  viewer: null,
  notice: null,
  error: null,
};

const app = document.getElementById("app");
const STORAGE_KEY = "oblique.demoSession";
const REGISTRATION_CODE_KEY = "obliq.registrationCode";
const PKCE_STATE_KEY = "obliq.pkce.state";
const PKCE_VERIFIER_KEY = "obliq.pkce.verifier";

const PREVIEW_SESSION_DEFAULTS = {
  authMode: "preview",
  label: "Creator preview",
  issuedAt: null,
  expiresAt: null,
};

const authConfig = runtimeConfig.auth ?? {};
const hasCognitoConfig = Boolean(authConfig.cognitoDomain && authConfig.clientId);

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const parseRoute = () => {
  const raw = window.location.hash.replace(/^#/, "") || "/login";
  const [path, queryString = ""] = raw.split("?");
  return {
    path,
    params: new URLSearchParams(queryString),
  };
};

const persistSession = () => {
  if (!state.user || !state.session) {
    window.localStorage.removeItem(STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      user: state.user,
      session: state.session,
    }),
  );
};

const restoreSession = () => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    state.user = parsed.user ?? null;
    state.session = parsed.session
      ? {
          ...PREVIEW_SESSION_DEFAULTS,
          ...parsed.session,
        }
      : null;
    state.sessionValidated = false;
  } catch {
    window.localStorage.removeItem(STORAGE_KEY);
  }
};

const previewSessionLabel = () => state.session?.label ?? PREVIEW_SESSION_DEFAULTS.label;

const storedRegistrationCode = () => window.localStorage.getItem(REGISTRATION_CODE_KEY) ?? "";

const persistRegistrationCode = (code) => {
  const next = String(code ?? "").trim().toUpperCase();
  if (!next) {
    window.localStorage.removeItem(REGISTRATION_CODE_KEY);
    return;
  }
  window.localStorage.setItem(REGISTRATION_CODE_KEY, next);
};

const clearSession = () => {
  state.user = null;
  state.session = null;
  state.sessionValidated = false;
  persistSession();
};

const clearAuthTransition = () => {
  window.localStorage.removeItem(PKCE_STATE_KEY);
  window.localStorage.removeItem(PKCE_VERIFIER_KEY);
};

const api = async (path, options = {}, extraHeaders = {}) => {
  const headers = {
    "Content-Type": "application/json",
    ...extraHeaders,
  };

  if (state.session?.token) {
    headers.Authorization = `Bearer ${state.session.token}`;
  }

  const response = await fetch(`${runtimeConfig.apiBase}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error ?? `Request failed: ${response.status}`);
  }

  return response.json();
};

const verifyRegistrationCode = async (code) =>
  api("/auth/registration-codes/verify", {
    method: "POST",
    body: JSON.stringify({ code }),
  });

const loadCurrentSession = async () => api("/auth/session");

const base64Url = (input) =>
  btoa(String.fromCharCode(...input))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

const randomString = (size = 32) => {
  const bytes = new Uint8Array(size);
  window.crypto.getRandomValues(bytes);
  return base64Url(bytes);
};

const sha256 = async (value) => {
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return new Uint8Array(digest);
};

const startCreatorLogin = async (provider = "COGNITO") => {
  if (!hasCognitoConfig) {
    throw new Error("Real creator sign-in is not configured in this environment yet.");
  }

  const code = storedRegistrationCode();
  if (!code) {
    throw new Error("Registration code required.");
  }

  const verification = await verifyRegistrationCode(code);
  if (!verification.valid) {
    throw new Error("Registration code is invalid, expired, or already used.");
  }

  const verifier = randomString(48);
  const stateToken = randomString(24);
  const challenge = base64Url(await sha256(verifier));
  window.localStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  window.localStorage.setItem(PKCE_STATE_KEY, stateToken);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: authConfig.clientId,
    redirect_uri: authConfig.redirectUri || runtimeConfig.appBaseUrl,
    scope: (authConfig.scopes ?? ["openid", "email", "profile"]).join(" "),
    code_challenge_method: "S256",
    code_challenge: challenge,
    state: stateToken,
  });

  if (provider === "Google") {
    params.set("identity_provider", "Google");
  }

  window.location.assign(`https://${authConfig.cognitoDomain}/oauth2/authorize?${params.toString()}`);
};

const activateCreatorAccess = async (idToken, code) =>
  api(
    "/auth/creator/activate",
    {
      method: "POST",
      body: JSON.stringify({ code }),
    },
    {
      Authorization: `Bearer ${idToken}`,
    },
  );

const handleAuthCallback = async () => {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (!code) {
    return false;
  }

  if (!hasCognitoConfig) {
    throw new Error("Cognito callback received, but auth is not configured in this environment.");
  }

  const returnedState = params.get("state");
  const storedState = window.localStorage.getItem(PKCE_STATE_KEY);
  const verifier = window.localStorage.getItem(PKCE_VERIFIER_KEY);
  const registrationCode = storedRegistrationCode();

  if (!returnedState || !storedState || returnedState !== storedState || !verifier) {
    clearAuthTransition();
    throw new Error("Sign-in could not be completed safely. Please try again.");
  }

  if (!registrationCode) {
    clearAuthTransition();
    throw new Error("Registration code required before creator activation can complete.");
  }

  const tokenResponse = await fetch(`https://${authConfig.cognitoDomain}/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: authConfig.clientId,
      code,
      redirect_uri: authConfig.redirectUri || runtimeConfig.appBaseUrl,
      code_verifier: verifier,
    }),
  });

  if (!tokenResponse.ok) {
    clearAuthTransition();
    throw new Error("Sign-in token exchange failed.");
  }

  const tokenPayload = await tokenResponse.json();
  const activation = await activateCreatorAccess(tokenPayload.id_token, registrationCode);
  state.user = activation.user;
  state.session = activation.session;
  state.sessionValidated = false;
  persistSession();
  clearAuthTransition();
  window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.hash || ""}`);
  state.notice = `Creator access activated${activation.registrationCode.label ? ` · ${activation.registrationCode.label}` : ""}.`;
  routeTo("/rooms");
  return true;
};

const routeTo = (path, params = null) => {
  const next = params ? `${path}?${params.toString()}` : path;
  window.location.hash = next;
};

const loadRooms = async () => {
  const payload = await api("/rooms");
  state.rooms = payload.rooms;
  state.starters = payload.starters;
};

const loadRoom = async () => {
  const { path, params } = parseRoute();
  const slug = path.split("/")[2];
  const headers = {};
  if (params.get("invite")) {
    headers["X-Oblique-Invite"] = params.get("invite");
  }
  const payload = await api(`/rooms/by-slug/${slug}`, {}, headers);
  state.activeRoom = payload.room;
  state.viewer = payload.viewer;
};

const demoLogin = async () => {
  const payload = await api("/auth/demo-login", { method: "POST" });
  state.user = payload.user;
  state.session = {
    ...PREVIEW_SESSION_DEFAULTS,
    ...payload.session,
  };
  state.sessionValidated = true;
  persistSession();
  state.notice = `${previewSessionLabel()} active on this browser.`;
  routeTo("/rooms");
};

const createRoom = async (form) => {
  const payload = await api("/rooms", {
    method: "POST",
    body: JSON.stringify({
      starterId: form.get("starterId") || undefined,
      name: form.get("name"),
      scenePrompt: form.get("scenePrompt"),
      musicPrompt: form.get("musicPrompt"),
      privacy: form.get("privacy"),
      participationMode: form.get("participationMode"),
    }),
  });
  state.notice = "Room created and ready to share.";
  routeTo(`/rooms/${payload.room.summary.slug}`);
};

const evolveRoom = async (prompt) => {
  const payload = await api(`/rooms/${state.activeRoom.summary.id}/evolve`, {
    method: "POST",
    body: JSON.stringify({ prompt }),
  });
  state.activeRoom = payload.room;
  state.viewer = payload.viewer;
  state.notice = state.activeRoom.driftState.lastEvent;
};

const sendMessage = async (text) => {
  await api(`/rooms/${state.activeRoom.summary.id}/messages`, {
    method: "POST",
    body: JSON.stringify({
      author: state.user?.initials ?? "JG",
      kind: "collaborator",
      text,
    }),
  });
  await loadRoom();
};

const issueInvite = async (inviteeLabel) => {
  const payload = await api(`/rooms/${state.activeRoom.summary.id}/invite`, {
    method: "POST",
    body: JSON.stringify({
      invitedBy: state.user?.name ?? "Jeff",
      inviteeLabel,
    }),
  });
  await navigator.clipboard.writeText(payload.invite.inviteUrl);
  state.notice = `Invite copied for ${payload.invite.inviteeLabel}.`;
};

const setParticipationMode = async (mode) => {
  const payload = await api(`/rooms/${state.activeRoom.summary.id}/participation-mode`, {
    method: "POST",
    body: JSON.stringify({ mode }),
  });
  state.activeRoom = payload.room;
  state.viewer = payload.viewer;
  state.notice = mode === "suggestions" ? "Audience suggestions enabled." : "Audience suggestions disabled.";
};

const submitSuggestion = async (text) => {
  const invite = parseRoute().params.get("invite");
  await api(
    `/rooms/${state.activeRoom.summary.id}/suggestions`,
    {
      method: "POST",
      body: JSON.stringify({
        author: state.viewer?.inviteLabel ?? "Guest",
        text,
      }),
    },
    invite ? { "X-Oblique-Invite": invite } : {},
  );
  await loadRoom();
  state.notice = "Suggestion sent to the creator.";
};

const applySuggestion = async (suggestionId) => {
  const payload = await api(`/rooms/${state.activeRoom.summary.id}/suggestions/${suggestionId}/apply`, {
    method: "POST",
  });
  state.activeRoom = payload.room;
  state.viewer = payload.viewer;
  state.notice = payload.room.driftState.lastEvent;
};

const dismissSuggestion = async (suggestionId) => {
  await api(`/rooms/${state.activeRoom.summary.id}/suggestions/${suggestionId}/dismiss`, {
    method: "POST",
  });
  await loadRoom();
  state.notice = "Suggestion dismissed.";
};

const noticeBanner = () =>
  state.notice
    ? `<div class="notice-banner" role="status">${escapeHtml(state.notice)}</div>`
    : "";

const errorBlock = () =>
  state.error
    ? `<p class="error-block" role="alert">${escapeHtml(state.error)}</p>`
    : "";

const roomBadge = (room) => `${room.status} · ${room.privacy.replaceAll("_", " ")}`;

const header = () => `
  <header class="app-header">
    <div class="header-left">
      <div class="brand brand-header">
        <div class="brand-mark"></div>
        <div class="brand-copy">
          <small>Obliq</small>
          <strong>Eno Machine</strong>
        </div>
      </div>
    </div>
    <div class="header-search">
      <input class="search-input" type="search" value="ambient room operator" aria-label="Search" disabled />
    </div>
    <div class="header-right">
      ${state.session ? `<span class="badge">${escapeHtml(previewSessionLabel())}</span>` : ""}
      ${state.user ? `<div class="profile-pill" title="${escapeHtml(state.user.name)}">${escapeHtml(state.user.initials)}</div>` : ""}
      ${state.session ? `<button type="button" data-action="leave-preview">${state.session.authMode === "preview" ? "Leave preview" : "Sign out"}</button>` : ""}
    </div>
  </header>
`;

const renderLogin = () => `
  <div class="shell login">
    ${noticeBanner()}
    <section class="panel login-card">
      <span class="eyebrow">Obliq</span>
      <h1>Enter the room as a real creator.</h1>
      <p class="lede">
        Obliq creator access is gated. Enter a registration code, then continue with Google or email
        sign-in to activate your creator session.
      </p>
      <p class="muted login-note">
        Guests still enter directly from invite links. The immersive threshold stays optional while
        the real auth path is coming online.
      </p>
      <form id="registration-code-form" class="stack">
        <div>
          <label class="label" for="registrationCode">Registration code</label>
          <input class="field" id="registrationCode" name="registrationCode" placeholder="FOUNDING-01" value="${escapeHtml(storedRegistrationCode())}" required />
        </div>
        <div class="button-row">
          <button class="primary" type="submit">Save code</button>
        </div>
      </form>
      <div class="button-row">
        <button class="primary" data-action="login-google"${hasCognitoConfig ? "" : " disabled"}>Continue with Google</button>
        <button type="button" data-action="login-email"${hasCognitoConfig ? "" : " disabled"}>Continue with email</button>
      </div>
      ${
        !hasCognitoConfig && authConfig.previewFallbackEnabled !== false
          ? `
            <p class="muted login-note">
              Real creator auth is not configured in this environment yet. Preview remains available as a staging escape hatch.
            </p>
            <div class="button-row">
              <button type="button" data-action="demo-login">Enter creator preview</button>
            </div>
          `
          : ""
      }
      <div class="button-row">
        <a href="#/rooms/moss-creek" class="button-secondary">Enter as invited guest</a>
      </div>
      ${errorBlock()}
    </section>
  </div>
`;

const renderDashboard = () => `
  <div class="shell">
    ${header()}
    ${noticeBanner()}
    <div class="dashboard-layout">
      <section class="panel section">
        <span class="eyebrow">Rooms</span>
        <h2 class="hero-title">Rooms are doors, not files.</h2>
        <p class="muted">Enter an existing room or open a new threshold.</p>
        <div class="doors-grid">
          ${state.rooms
            .map(
              (room) => `
                <a class="door" href="#/rooms/${room.slug}" style="--accent:${escapeHtml(room.accentColor)};">
                  <div class="door-frame"></div>
                  <span class="badge">${escapeHtml(roomBadge(room))}</span>
                  <div>
                    <h3>${escapeHtml(room.name)}</h3>
                    <p>${escapeHtml(room.mood)}</p>
                  </div>
                  <div class="door-footer">
                    <span>${room.presenceCount} present</span>
                    <span>${room.isStreaming ? "streaming" : "preview"}</span>
                  </div>
                </a>
              `,
            )
            .join("")}
        </div>
      </section>
      <section class="panel section">
        <span class="eyebrow">Create</span>
        <h2 class="hero-title">Open a new threshold.</h2>
        <form id="create-room-form" class="stack">
          <label class="label" for="starterId">Starter</label>
          <select id="starterId" name="starterId">
            <option value="">Start from scratch</option>
            ${state.starters
              .map(
                (starter) => `
                  <option value="${escapeHtml(starter.id)}">${escapeHtml(starter.name)} · ${escapeHtml(starter.tagline)}</option>
                `,
              )
              .join("")}
          </select>
          <div>
            <label class="label" for="name">Room name</label>
            <input class="field" id="name" name="name" placeholder="Night Cafe" required />
          </div>
          <div>
            <label class="label" for="scenePrompt">Scene prompt</label>
            <textarea id="scenePrompt" name="scenePrompt" placeholder="A late-night cafe with rain on the windows." required></textarea>
          </div>
          <div>
            <label class="label" for="musicPrompt">Music prompt</label>
            <textarea id="musicPrompt" name="musicPrompt" placeholder="Warm hiss, soft keys, and patient nocturne pulses." required></textarea>
          </div>
          <div class="form-row">
            <div>
              <label class="label" for="privacy">Privacy</label>
              <select id="privacy" name="privacy">
                <option value="private">Private</option>
                <option value="invite_only" selected>Invite only</option>
                <option value="public">Public</option>
              </select>
            </div>
            <div>
              <label class="label" for="participationMode">Audience</label>
              <select id="participationMode" name="participationMode">
                <option value="off" selected>Watch only</option>
                <option value="suggestions">Suggestions</option>
              </select>
            </div>
          </div>
          <div class="button-row">
            <button class="primary" type="submit">Create room</button>
          </div>
        </form>
      </section>
    </div>
  </div>
`;

const suggestionActions = (room) => {
  if (!room.suggestions.length) {
    return `<p class="muted">No audience suggestions yet.</p>`;
  }

  if (state.viewer?.mode !== "creator") {
    return room.suggestions
      .map(
        (suggestion) => `
          <div class="suggestion-card">
            <strong>${escapeHtml(suggestion.author)}</strong>
            <p>${escapeHtml(suggestion.text)}</p>
            <span class="badge">${escapeHtml(suggestion.status)}</span>
          </div>
        `,
      )
      .join("");
  }

  return room.suggestions
    .map(
      (suggestion) => `
        <div class="suggestion-card">
          <strong>${escapeHtml(suggestion.author)}</strong>
          <p>${escapeHtml(suggestion.text)}</p>
          ${
            suggestion.status === "pending"
              ? `
                <div class="button-row">
                  <button type="button" class="primary" data-action="apply-suggestion" data-suggestion-id="${escapeHtml(suggestion.id)}">Apply</button>
                  <button type="button" data-action="dismiss-suggestion" data-suggestion-id="${escapeHtml(suggestion.id)}">Dismiss</button>
                </div>
              `
              : `<span class="badge">${escapeHtml(suggestion.status)}</span>`
          }
        </div>
      `,
    )
    .join("");
};

const messageFeed = (room) =>
  room.messages.length
    ? room.messages
        .map(
          (message) => `
            <div class="message-row message-${escapeHtml(message.kind)}">
              <div class="message-avatar">${escapeHtml((message.author || "?").slice(0, 2))}</div>
              <div class="message-copy">
                <div class="message-inline">
                  <strong>${escapeHtml(message.author)}</strong>
                  <span>${escapeHtml(message.text)}</span>
                </div>
              </div>
            </div>
          `,
        )
        .join("")
    : `<p class="muted">No room activity yet.</p>`;

const renderRoom = (room) => `
  <div class="shell room-page">
    ${header()}
    ${noticeBanner()}
    <div class="player-layout chat-right">
      <section class="panel room-shell room-stage-panel">
        <div class="room-backdrop" style="background-image:url('${escapeHtml(room.sceneState.backdropImageUrl)}');"></div>
        <div class="room-stage room-stage-copy">
          <span class="badge">${escapeHtml(roomBadge(room.summary))}</span>
          <h1 class="room-title">${escapeHtml(room.summary.name)}</h1>
          <p class="room-statusline">${escapeHtml(room.musicState.statusLine)}</p>
          <div class="room-meta-row">
            <span class="room-meta-pill">Viewer: ${escapeHtml(state.viewer.mode)}</span>
            <span class="room-meta-pill">Participation: ${escapeHtml(room.participationMode)}</span>
            <span class="room-meta-pill">Drift: ${escapeHtml(room.driftState.status)} / ${escapeHtml(room.driftState.runtimeMode)}</span>
          </div>
          <p class="room-description">${escapeHtml(room.summary.scenePrompt)}</p>
          <p class="muted">${escapeHtml(room.driftState.lastEvent)}</p>
        </div>
      </section>

      <aside class="panel room-chatrail">
        <div class="chat-head">
          <div>
            <strong>Room activity</strong>
            <div class="muted">Creator-first control, audience stays light.</div>
          </div>
        </div>
        <div class="messages">${messageFeed(room)}</div>
        ${
          state.viewer.mode === "creator"
            ? `
              <form id="message-form" class="chat-form">
                <div class="chat-inputrow">
                  <input class="chat-textinput" name="text" placeholder="Leave a collaborator note" />
                  <button class="chat-sendbutton" type="submit">➤</button>
                </div>
              </form>
            `
            : ""
        }
      </aside>

      <section class="room-below">
        <div class="room-below-main">
          <div class="creator-row">
            <div class="creator-block">
              <div class="profile-pill large">${escapeHtml(state.user?.initials ?? "OB")}</div>
              <div class="creator-copy">
                <strong>${escapeHtml(state.viewer.mode === "creator" ? state.user?.name ?? "Jeff" : state.viewer.actorName)}</strong>
                <span>${escapeHtml(state.viewer.mode === "creator" ? "Room operator" : "Audience guest")}</span>
              </div>
            </div>
            <div class="action-row room-actions">
              ${
                state.viewer.mode === "creator"
                  ? `
                    <button class="button" type="button" data-action="enable-suggestions">Suggestions on</button>
                    <button class="button" type="button" data-action="disable-suggestions">Suggestions off</button>
                    <button class="button primary" type="button" data-action="share-room">Copy invite</button>
                  `
                  : `<span class="badge">Invite: ${escapeHtml(state.viewer.inviteLabel ?? "guest")}</span>`
              }
            </div>
          </div>

          ${
            state.viewer.mode === "creator"
              ? `
                <section class="panel-strip evolve-drawer">
                  <div class="dock-head">
                    <span class="label">Evolve room</span>
                    <span class="chat-presence">Drift bridge ${escapeHtml(room.driftState.runtimeMode)}</span>
                  </div>
                  <form id="evolve-form" class="dock-form">
                    <textarea name="prompt" placeholder="Change the room gently without breaking its mood." required></textarea>
                    <div class="button-row">
                      <button class="primary" type="submit">Evolve room</button>
                    </div>
                  </form>
                </section>
              `
              : ""
          }

          ${
            state.viewer.canSuggest
              ? `
                <section class="panel-strip evolve-drawer">
                  <div class="dock-head">
                    <span class="label">Audience suggestion</span>
                    <span class="chat-presence">creator review only</span>
                  </div>
                  <form id="suggestion-form" class="dock-form">
                    <textarea name="text" placeholder="Suggest one subtle shift to the room." required></textarea>
                    <div class="button-row">
                      <button class="primary" type="submit">Send suggestion</button>
                    </div>
                  </form>
                </section>
              `
              : ""
          }

          <section class="panel-strip evolve-drawer">
            <div class="dock-head">
              <span class="label">Suggestion tray</span>
              <span class="chat-presence">${room.suggestions.length} items</span>
            </div>
            <div class="suggestions-grid">${suggestionActions(room)}</div>
          </section>
        </div>
      </section>
    </div>
  </div>
`;

const bindEvents = () => {
  document.getElementById("registration-code-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const code = String(form.get("registrationCode") ?? "").trim().toUpperCase();
    try {
      state.error = null;
      const verification = await verifyRegistrationCode(code);
      if (!verification.valid) {
        throw new Error("Registration code is invalid, expired, or already used.");
      }
      persistRegistrationCode(code);
      state.notice = verification.label ? `Registration code saved · ${verification.label}.` : "Registration code saved.";
      render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.querySelector('[data-action="login-google"]')?.addEventListener("click", async () => {
    try {
      state.error = null;
      await startCreatorLogin("Google");
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.querySelector('[data-action="login-email"]')?.addEventListener("click", async () => {
    try {
      state.error = null;
      await startCreatorLogin("COGNITO");
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.querySelector('[data-action="demo-login"]')?.addEventListener("click", async () => {
    try {
      state.error = null;
      await demoLogin();
      await render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.querySelector('[data-action="leave-preview"]')?.addEventListener("click", () => {
    clearSession();
    state.notice = "Creator session cleared from this browser.";
    state.error = null;
    routeTo("/login");
    render();
  });

  document.getElementById("create-room-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      state.error = null;
      await createRoom(new FormData(event.currentTarget));
      await render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.getElementById("message-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await sendMessage(form.get("text"));
      state.notice = "Message added to the room log.";
      render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.getElementById("evolve-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await evolveRoom(form.get("prompt"));
      render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.getElementById("suggestion-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await submitSuggestion(form.get("text"));
      render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.querySelector('[data-action="share-room"]')?.addEventListener("click", async () => {
    try {
      await issueInvite("Audience guest");
      render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.querySelector('[data-action="enable-suggestions"]')?.addEventListener("click", async () => {
    try {
      await setParticipationMode("suggestions");
      render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.querySelector('[data-action="disable-suggestions"]')?.addEventListener("click", async () => {
    try {
      await setParticipationMode("off");
      render();
    } catch (error) {
      state.error = error.message;
      render();
    }
  });

  document.querySelectorAll("[data-action='apply-suggestion']").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await applySuggestion(button.getAttribute("data-suggestion-id"));
        render();
      } catch (error) {
        state.error = error.message;
        render();
      }
    });
  });

  document.querySelectorAll("[data-action='dismiss-suggestion']").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await dismissSuggestion(button.getAttribute("data-suggestion-id"));
        render();
      } catch (error) {
        state.error = error.message;
        render();
      }
    });
  });
};

const render = async () => {
  try {
    state.error = null;
    state.notice = state.notice;

    const handledCallback = await handleAuthCallback();
    if (handledCallback) {
      await render();
      return;
    }

    if (!state.session) {
      restoreSession();
    }

    if (state.session?.authMode === "cognito" && !state.sessionValidated) {
      const refreshed = await loadCurrentSession();
      state.user = refreshed.user;
      state.session = refreshed.session;
      state.sessionValidated = true;
      persistSession();
    }

    const { path, params } = parseRoute();
    const isRoomRoute = path.startsWith("/rooms/");

    if (path === "/login" && state.session) {
      state.notice = state.notice ?? `Restored ${previewSessionLabel().toLowerCase()} session.`;
      routeTo("/rooms");
      return;
    }

    if (!state.session && !isRoomRoute && path !== "/login") {
      routeTo("/login");
      return;
    }

    if (path === "/login" || (!state.session && !isRoomRoute)) {
      app.innerHTML = renderLogin();
      bindEvents();
      return;
    }

    if (path === "/rooms") {
      await loadRooms();
      app.innerHTML = renderDashboard();
      bindEvents();
      return;
    }

    if (path.startsWith("/rooms/")) {
      await loadRoom();
      app.innerHTML = renderRoom(state.activeRoom);
      bindEvents();
      return;
    }

    routeTo("/rooms");
  } catch (error) {
    state.error = error.message;
    if (parseRoute().path.startsWith("/rooms/")) {
      app.innerHTML = `
        <div class="shell login">
          <section class="panel login-card">
            <span class="eyebrow">Room unavailable</span>
            <h1>That threshold is closed.</h1>
            <p class="lede">${escapeHtml(state.error)}</p>
            <div class="button-row">
              <a href="#/login" class="button-secondary">Back to entry</a>
            </div>
          </section>
        </div>
      `;
      bindEvents();
      return;
    }

    state.user = null;
    state.session = null;
    state.sessionValidated = false;
    persistSession();
    app.innerHTML = renderLogin();
    bindEvents();
  }
};

window.addEventListener("hashchange", render);
render();
