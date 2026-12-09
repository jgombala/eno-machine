import express, { type Request, type Response } from 'express';
import {
  ActivateCreatorAccessInputSchema,
  ActivateCreatorAccessResponseSchema,
  CreateRoomInputSchema,
  CreateSuggestionInputSchema,
  CurrentSessionResponseSchema,
  DemoLoginResponseSchema,
  EvolveRoomInputSchema,
  InviteRoomInputSchema,
  RoomDetailResponseSchema,
  RoomInviteResponseSchema,
  RoomListResponseSchema,
  SendRoomMessageInputSchema,
  SetParticipationModeInputSchema,
  VerifyRegistrationCodeInputSchema,
  VerifyRegistrationCodeResponseSchema,
  type CreateRoomInput,
  type RoomDetail,
} from '@eno-machine/oblique-contracts';
import { ObliqAuth } from './auth.js';
import { DriftBridge } from './drift-client.js';
import { getRoomSceneProvider } from './providers/index.js';
import { ConflictError, ForbiddenError, NotFoundError, ObliqueStore } from './store.js';

const app = express();

const PORT = Number(process.env.PORT ?? 3001);
const DATABASE_URL = process.env.DATABASE_URL ?? 'file:.data/oblique-preview.db';
const APP_BASE_URL = process.env.APP_BASE_URL ?? 'http://localhost:4173';
const ROOM_SCENE_PROVIDER = process.env.ROOM_SCENE_PROVIDER ?? 'seeded';
const driftBridge = new DriftBridge(process.env.DRIFT_API_BASE ?? null);
const roomSceneProvider = getRoomSceneProvider(ROOM_SCENE_PROVIDER);
const seededRoomSceneProvider = getRoomSceneProvider('seeded');
const store = new ObliqueStore(DATABASE_URL, process.env.TURSO_AUTH_TOKEN);
const auth = new ObliqAuth();
const bodyLimit = process.env.OBLIQUE_BODY_LIMIT ?? '16kb';

const requestCounts = new Map<string, { count: number; resetAt: number }>();

const allowedOrigins = new Set(
  [APP_BASE_URL, 'http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:3000']
    .filter(Boolean)
    .map((value) => value.replace(/\/$/, '')),
);

const now = () => new Date().toISOString();

const parseOrigin = (origin: string | undefined) => origin?.replace(/\/$/, '') ?? '';

const sceneVariantFor = (room: RoomDetail) => {
  const variants = ['mist-thickened', 'canopy-opened', 'water-brightened', 'airlock-hushed', 'lamplight-deepened', 'dust-shifted'];
  return variants[(room.promptHistory.length + room.suggestions.length) % variants.length];
};

const apiError = (res: Response, status: number, error: string, details?: unknown) =>
  res.status(status).json({ error, details });

const rateLimit = (key: string, limit: number, windowMs: number) => {
  const bucket = requestCounts.get(key);
  const currentTime = Date.now();
  if (!bucket || bucket.resetAt < currentTime) {
    requestCounts.set(key, { count: 1, resetAt: currentTime + windowMs });
    return false;
  }
  if (bucket.count >= limit) {
    return true;
  }
  bucket.count += 1;
  requestCounts.set(key, bucket);
  return false;
};

const inviteTokenFrom = (req: Request) => {
  const headerValue = req.headers['x-oblique-invite'];
  return typeof headerValue === 'string' && headerValue ? headerValue : null;
};

const appendSystemMessage = async (roomId: string, text: string) => {
  await store.addMessage(roomId, {
    author: 'system',
    kind: 'system',
    text,
  });
};

const generateScene = async (input: { roomName: string; scenePrompt: string; musicPrompt: string }) => {
  try {
    return await roomSceneProvider.generateScene(input);
  } catch (error) {
    console.warn(
      `scene provider ${roomSceneProvider.name} failed, falling back to seeded:`,
      error instanceof Error ? error.message : error,
    );
    return seededRoomSceneProvider.generateScene(input);
  }
};

const roomResponse = async (req: Request, room: RoomDetail) => {
  const authContext = await auth.authContextFrom(req, store);
  const viewer = await store.resolveViewer({
    room,
    creator: authContext?.creator ?? null,
    inviteToken: inviteTokenFrom(req),
  });

  return RoomDetailResponseSchema.parse({ room, viewer });
};

const handleError = (res: Response, error: unknown) => {
  if (error instanceof ForbiddenError) {
    return apiError(res, 403, error.message);
  }
  if (error instanceof NotFoundError) {
    return apiError(res, 404, error.message);
  }
  if (error instanceof ConflictError) {
    return apiError(res, 409, error.message);
  }
  console.error(error);
  return apiError(res, 500, error instanceof Error ? error.message : 'Internal server error');
};

const updateRoomScene = async (room: RoomDetail, prompt: string) => {
  const scene = await generateScene({
    roomName: room.summary.name,
    scenePrompt: prompt,
    musicPrompt: room.summary.musicPrompt,
  });
  room.sceneState.backdropPrompt = scene.backdropPrompt;
  room.sceneState.backdropImageUrl = scene.backdropImageUrl;
  room.sceneState.animationMode = scene.animationMode;
  room.sceneState.accentColor = scene.accentColor;
  room.sceneState.provider = scene.provider;
  room.summary.heroImageUrl = scene.backdropImageUrl;
  room.summary.accentColor = scene.accentColor;
};

const evolveRoom = async (roomId: string, prompt: string, actorName: string) => {
  const record = await store.getRoomById(roomId);
  const room = record.room;
  const createdAt = now();

  room.promptHistory.push({
    id: `prompt-${room.summary.slug}-${room.promptHistory.length + 1}`,
    kind: 'combined',
    prompt,
    createdAt,
    author: actorName,
  });
  room.hud.driftStatus = 'morphing';
  room.hud.lastMorphAt = createdAt;
  room.hud.sceneVariant = sceneVariantFor(room);
  room.hud.intensity = Math.min(100, room.hud.intensity + 6);
  room.summary.status = 'live';
  room.summary.mood = 'evolving, responsive, live';
  room.musicState.currentPrompt = prompt;
  room.musicState.statusLine = `Evolving from prompt: ${prompt}`;
  room.musicState.intensityLabel = room.hud.intensity > 65 ? 'blooming' : 'responsive';

  await updateRoomScene(room, prompt);

  const driftResult = await driftBridge.evolve(room.summary.name, prompt);
  room.hud.driftStatus = driftResult.status === 'accepted' ? 'ready' : driftResult.status === 'degraded' ? 'degraded' : 'idle';
  room.driftState.status = room.hud.driftStatus;
  room.driftState.runtimeMode = driftResult.runtimeMode;
  room.driftState.lastOutcome =
    driftResult.status === 'accepted' ? 'accepted' : driftResult.status === 'disabled' ? 'none' : driftResult.status === 'failed' ? 'failed' : 'degraded';
  room.driftState.lastEvent = driftResult.message;

  await store.replaceRoom(roomId, room, record.revision);
  await appendSystemMessage(roomId, `Evolution accepted: ${prompt}`);
  await store.appendEvent(roomId, 'room_evolved', actorName, driftResult.message, {
    prompt,
    runtimeMode: driftResult.runtimeMode,
    status: driftResult.status,
  });

  return store.hydrateRoom(await store.getRoomById(roomId));
};

app.use((req, res, next) => {
  const origin = parseOrigin(req.headers.origin);
  if (!origin || allowedOrigins.has(origin)) {
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Oblique-Invite');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    return next();
  }
  return apiError(res, 403, 'Origin is not allowed.');
});

app.options('*', (_req, res) => {
  res.sendStatus(204);
});

app.use(express.json({ limit: bodyLimit }));

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'oblique-api',
    provider: roomSceneProvider.name,
    driftBridge: driftBridge.enabled() ? 'configured' : 'disabled',
    auth: auth.enabled() ? 'cognito_configured' : 'preview_only',
  });
});

app.post('/auth/demo-login', (_req, res) => {
  const preview = auth.previewContext();
  res.json(
    DemoLoginResponseSchema.parse({
      user: preview.creator,
      session: preview.session,
    }),
  );
});

app.get('/auth/session', async (req, res) => {
  try {
    const context = await auth.authContextFrom(req, store);
    if (!context) {
      return apiError(res, 401, 'No active creator session.');
    }
    return res.json(CurrentSessionResponseSchema.parse(context));
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/auth/registration-codes/verify', async (req, res) => {
  try {
    const parsed = VerifyRegistrationCodeInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, 'Invalid registration code payload', parsed.error.flatten());
    }
    const match = await store.verifyCreatorRegistrationCode(parsed.data.code);
    return res.json(
      VerifyRegistrationCodeResponseSchema.parse({
        valid: Boolean(match),
        label: match?.label ?? null,
      }),
    );
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/auth/creator/activate', async (req, res) => {
  try {
    const parsed = ActivateCreatorAccessInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, 'Invalid activation payload', parsed.error.flatten());
    }
    const identity = await auth.activationIdentityFrom(req);
    const activated = await store.activateCreatorAccess({
      code: parsed.data.code,
      subject: identity.subject,
      email: identity.email,
      name: identity.name,
      authProvider: identity.authProvider,
    });
    return res.json(
      ActivateCreatorAccessResponseSchema.parse({
        user: activated.user,
        session: {
          token: req.headers.authorization?.slice('Bearer '.length) ?? '',
          role: 'creator',
          authMode: 'cognito',
          label: 'Creator access',
          issuedAt: now(),
          expiresAt: null,
        },
        registrationCode: activated.code,
      }),
    );
  } catch (error) {
    return handleError(res, error);
  }
});

app.get('/room-starters', async (_req, res) => {
  res.json({ starters: await store.listStarters() });
});

app.get('/rooms', async (req, res) => {
  try {
    const authContext = await auth.authContextFrom(req, store);
    const viewer = authContext
      ? {
          mode: 'creator' as const,
          actorId: authContext.creator.id,
          actorName: authContext.creator.name,
          canEvolve: true,
          canManageParticipation: true,
          canInvite: true,
          canSuggest: false,
          inviteId: null,
          inviteLabel: null,
        }
      : null;
    res.json(
      RoomListResponseSchema.parse({
        rooms: await store.listRoomSummaries(viewer),
        starters: await store.listStarters(),
      }),
    );
  } catch (error) {
    handleError(res, error);
  }
});

app.post('/rooms', async (req, res) => {
  try {
    const creator = await auth.requireCreator(req, store);
    const parsed = CreateRoomInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, 'Invalid room payload', parsed.error.flatten());
    }

    const input: CreateRoomInput = parsed.data;
    const room = await store.createRoom(input, {
      id: creator.creator.id,
      name: creator.creator.name,
      initials: creator.creator.initials,
    });
    const sceneRoom = await evolveRoom(room.summary.id, `${input.scenePrompt} ${input.musicPrompt}`, creator.creator.name);
    return res.status(201).json(await roomResponse(req, sceneRoom));
  } catch (error) {
    return handleError(res, error);
  }
});

app.get('/rooms/by-slug/:slug', async (req, res) => {
  try {
    const hydrated = await store.hydrateRoom(await store.getRoomBySlug(req.params.slug));
    return res.json(await roomResponse(req, hydrated));
  } catch (error) {
    return handleError(res, error);
  }
});

app.get('/rooms/:roomId', async (req, res) => {
  try {
    const hydrated = await store.hydrateRoom(await store.getRoomById(req.params.roomId));
    return res.json(await roomResponse(req, hydrated));
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/rooms/:roomId/evolve', async (req, res) => {
  try {
    const creator = await auth.requireCreator(req, store);
    const parsed = EvolveRoomInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, 'Invalid evolve payload', parsed.error.flatten());
    }
    const room = await evolveRoom(req.params.roomId, parsed.data.prompt, creator.creator.name);
    return res.json({
      ...(await roomResponse(req, room)),
      event: {
        kind: 'room_evolved',
        roomId: room.summary.id,
        acceptedAt: now(),
      },
    });
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/rooms/:roomId/messages', async (req, res) => {
  try {
    await auth.requireCreator(req, store);
    const parsed = SendRoomMessageInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, 'Invalid message payload', parsed.error.flatten());
    }
    const message = await store.addMessage(req.params.roomId, parsed.data);
    return res.status(201).json({ message });
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/rooms/:roomId/invite', async (req, res) => {
  try {
    await auth.requireCreator(req, store);
    const parsed = InviteRoomInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, 'Invalid invite payload', parsed.error.flatten());
    }
    const room = await store.hydrateRoom(await store.getRoomById(req.params.roomId));
    const invite = await store.issueInvite(room, parsed.data.invitedBy, parsed.data.inviteeLabel, APP_BASE_URL);
    await appendSystemMessage(room.summary.id, `${parsed.data.invitedBy} invited ${parsed.data.inviteeLabel}.`);
    return res.status(201).json(RoomInviteResponseSchema.parse({ invite }));
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/rooms/:roomId/participation-mode', async (req, res) => {
  try {
    const creator = await auth.requireCreator(req, store);
    const parsed = SetParticipationModeInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, 'Invalid participation payload', parsed.error.flatten());
    }
    await store.setParticipationMode(req.params.roomId, parsed.data.mode, creator.creator.name);
    const room = await store.hydrateRoom(await store.getRoomById(req.params.roomId));
    return res.json(await roomResponse(req, room));
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/rooms/:roomId/suggestions', async (req, res) => {
  try {
    const room = await store.hydrateRoom(await store.getRoomById(req.params.roomId));
    const viewer = await store.resolveViewer({
      room,
      creator: (await auth.authContextFrom(req, store))?.creator ?? null,
      inviteToken: inviteTokenFrom(req),
    });
    if (!viewer.canSuggest) {
      throw new ForbiddenError('Suggestions are not enabled for this viewer.');
    }

    const ip = req.ip || 'unknown';
    if (rateLimit(`${req.params.roomId}:${ip}:suggestion`, 6, 60_000)) {
      return apiError(res, 429, 'Too many suggestions. Slow down and try again.');
    }

    const parsed = CreateSuggestionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return apiError(res, 400, 'Invalid suggestion payload', parsed.error.flatten());
    }
    const suggestion = await store.addSuggestion(req.params.roomId, parsed.data);
    return res.status(201).json({ suggestion });
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/rooms/:roomId/suggestions/:suggestionId/apply', async (req, res) => {
  try {
    const creator = await auth.requireCreator(req, store);
    const suggestion = await store.updateSuggestionStatus(req.params.roomId, req.params.suggestionId, 'applied', creator.creator.name);
    const room = await evolveRoom(req.params.roomId, suggestion.text, creator.creator.name);
    await appendSystemMessage(room.summary.id, `Suggestion applied: ${suggestion.text}`);
    return res.json({
      suggestion,
      ...(await roomResponse(req, room)),
    });
  } catch (error) {
    return handleError(res, error);
  }
});

app.post('/rooms/:roomId/suggestions/:suggestionId/dismiss', async (req, res) => {
  try {
    const creator = await auth.requireCreator(req, store);
    const suggestion = await store.updateSuggestionStatus(
      req.params.roomId,
      req.params.suggestionId,
      'dismissed',
      creator.creator.name,
    );
    await appendSystemMessage(req.params.roomId, `Suggestion dismissed: ${suggestion.text}`);
    return res.json({ suggestion });
  } catch (error) {
    return handleError(res, error);
  }
});

const start = async () => {
  await store.init();
  app.listen(PORT, () => {
    console.log(
      `oblique-api listening on http://localhost:${PORT} using ${roomSceneProvider.name} scene provider with ${driftBridge.enabled() ? 'configured' : 'disabled'} Drift bridge`,
    );
  });
};

start().catch((error) => {
  console.error('Failed to start oblique-api', error);
  process.exitCode = 1;
});
