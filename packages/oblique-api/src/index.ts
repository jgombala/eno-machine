import express from 'express';
import {
  CreateRoomInputSchema,
  EvolveRoomInputSchema,
  InviteRoomInputSchema,
  RoomDetailSchema,
  RoomSummarySchema,
  SendRoomMessageInputSchema,
  type CreateRoomInput,
  type RoomDetail,
  type RoomSummary,
  type SendRoomMessageInput,
} from '@eno-machine/oblique-contracts';
import { getRoomSceneProvider } from './providers/index.js';

const app = express();
app.use((_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  next();
});
app.options('*', (_req, res) => {
  res.sendStatus(204);
});
app.use(express.json());

const PORT = Number(process.env.PORT ?? 3001);
const roomSceneProvider = getRoomSceneProvider(process.env.ROOM_SCENE_PROVIDER);
const seededRoomSceneProvider = getRoomSceneProvider('seeded');
const now = () => new Date().toISOString();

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

type DemoUser = {
  id: string;
  name: string;
  initials: string;
};

const demoUser: DemoUser = {
  id: 'user-jeff',
  name: 'Jeff',
  initials: 'JG',
};

const makeRoomSummary = (summary: RoomSummary): RoomSummary => RoomSummarySchema.parse(summary);
const makeRoomDetail = (detail: RoomDetail): RoomDetail => RoomDetailSchema.parse(detail);

const rooms = new Map<string, RoomDetail>(
  [
    makeRoomDetail({
      summary: makeRoomSummary({
        id: 'room-moss-creek',
        name: 'Moss Creek',
        slug: 'moss-creek',
        privacy: 'invite_only',
        status: 'live',
        mood: 'lush, misted, patient',
        scenePrompt: 'A mossy forest chamber with a bubbling creek and low drifting mist.',
        musicPrompt: 'Ambient with evolving drones, soft water texture, distant birds.',
        accentColor: '#7FCB8E',
        heroImageUrl: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1600&q=80',
        presenceCount: 3,
        isStreaming: true,
      }),
      hud: {
        intensity: 62,
        driftStatus: 'ready',
        transportState: 'playing',
        lastMorphAt: now(),
        cps: 0.84,
        sceneVariant: 'mist-thickened',
      },
      promptHistory: [
        {
          id: 'prompt-mc-1',
          kind: 'combined',
          prompt: 'Create a lush forest with a bubbling creek. The opening should be ambient with evolving drones.',
          createdAt: now(),
          author: 'Jeff',
        },
      ],
      messages: [
        {
          id: 'msg-mc-1',
          author: 'AL',
          kind: 'collaborator',
          text: 'Keep the creek bright and let the pads breathe longer.',
          createdAt: now(),
        },
        {
          id: 'msg-mc-2',
          author: 'chat@twitch',
          kind: 'audience',
          text: 'more birds at distance',
          createdAt: now(),
        },
      ],
      participants: [
        { id: 'user-jeff', name: 'Jeff', initials: 'JG', role: 'host' },
        { id: 'user-alex', name: 'Alex', initials: 'AL', role: 'collaborator' },
        { id: 'user-mika', name: 'Mika', initials: 'MK', role: 'audience' },
      ],
      sceneState: {
        backdropImageUrl: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1600&q=80',
        backdropPrompt: 'Mossy forest chamber with creek mist and cinematic green light.',
        animationMode: 'haze',
        accentColor: '#7FCB8E',
        provider: 'seeded',
      },
      musicState: {
        statusLine: 'Creek shimmer over low drones',
        currentPrompt: 'Let faint choral textures emerge near dusk.',
        cps: 0.84,
        intensityLabel: 'patient',
      },
      streamTargets: [
        { id: 'stream-mc-yt', platform: 'youtube', status: 'armed', label: 'YouTube relay' },
      ],
    }),
    makeRoomDetail({
      summary: makeRoomSummary({
        id: 'room-station-zero',
        name: 'Station Zero',
        slug: 'station-zero',
        privacy: 'private',
        status: 'live',
        mood: 'cold, empty, orbital',
        scenePrompt: 'An empty space station chamber with sharp cold light and long metallic halls.',
        musicPrompt: 'Sparse metallic echoes, sub-bass air, isolated pulses.',
        accentColor: '#84C7FF',
        heroImageUrl: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1600&q=80',
        presenceCount: 2,
        isStreaming: false,
      }),
      hud: {
        intensity: 38,
        driftStatus: 'ready',
        transportState: 'playing',
        lastMorphAt: now(),
        cps: 0.67,
        sceneVariant: 'blue-vacuum',
      },
      promptHistory: [
        {
          id: 'prompt-sz-1',
          kind: 'combined',
          prompt: 'A space station that is cold and empty. The music should evoke this feeling.',
          createdAt: now(),
          author: 'Jeff',
        },
      ],
      messages: [
        {
          id: 'msg-sz-1',
          author: 'system',
          kind: 'system',
          text: 'Room opened in private mode.',
          createdAt: now(),
        },
      ],
      participants: [
        { id: 'user-jeff', name: 'Jeff', initials: 'JG', role: 'host' },
        { id: 'user-rin', name: 'Rin', initials: 'RN', role: 'collaborator' },
      ],
      sceneState: {
        backdropImageUrl: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1600&q=80',
        backdropPrompt: 'Cold orbital station, sparse light, empty metal volume.',
        animationMode: 'shimmer',
        accentColor: '#84C7FF',
        provider: 'seeded',
      },
      musicState: {
        statusLine: 'Sparse metal echoes and air pressure hum',
        currentPrompt: 'Let the emptiness dominate. No melodic reassurance.',
        cps: 0.67,
        intensityLabel: 'thin',
      },
      streamTargets: [{ id: 'stream-sz-none', platform: 'none', status: 'idle', label: 'No stream target' }],
    }),
    makeRoomDetail({
      summary: makeRoomSummary({
        id: 'room-red-desert-relay',
        name: 'Red Desert Relay',
        slug: 'red-desert-relay',
        privacy: 'public',
        status: 'scheduled',
        mood: 'dry, radio-lit, dusk',
        scenePrompt: 'A red desert relay station at dusk with broken antennas and dusty horizon light.',
        musicPrompt: 'Dry percussion, broken radio pulses, nocturnal tension.',
        accentColor: '#FF7A5C',
        heroImageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1600&q=80',
        presenceCount: 1,
        isStreaming: true,
      }),
      hud: {
        intensity: 54,
        driftStatus: 'idle',
        transportState: 'paused',
        lastMorphAt: now(),
        cps: 0.91,
        sceneVariant: 'sunfall',
      },
      promptHistory: [
        {
          id: 'prompt-rd-1',
          kind: 'combined',
          prompt: 'A red desert relay station with dry wind, dusk light, and broken transmissions.',
          createdAt: now(),
          author: 'Jeff',
        },
      ],
      messages: [
        {
          id: 'msg-rd-1',
          author: 'system',
          kind: 'system',
          text: 'Scheduled room queued for public launch at 21:00.',
          createdAt: now(),
        },
      ],
      participants: [{ id: 'user-jeff', name: 'Jeff', initials: 'JG', role: 'host' }],
      sceneState: {
        backdropImageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1600&q=80',
        backdropPrompt: 'Red relay station at dusk, dusty light, signal towers, severe horizon.',
        animationMode: 'parallax',
        accentColor: '#FF7A5C',
        provider: 'seeded',
      },
      musicState: {
        statusLine: 'Dry relay clicks under dusk percussion',
        currentPrompt: 'Keep the horizon tense and the radio textures brittle.',
        cps: 0.91,
        intensityLabel: 'restless',
      },
      streamTargets: [{ id: 'stream-rd-tw', platform: 'twitch', status: 'armed', label: 'Twitch launch queued' }],
    }),
  ].map((room) => [room.summary.id, room]),
);

const listRoomSummaries = () => Array.from(rooms.values()).map((room) => room.summary);

const appendSystemMessage = (room: RoomDetail, text: string) => {
  room.messages.push({
    id: `msg-${room.summary.slug}-${room.messages.length + 1}`,
    author: 'system',
    kind: 'system',
    text,
    createdAt: now(),
  });
};

const roomSceneVariants = (room: RoomDetail) => {
  const text = `${room.summary.name} ${room.summary.scenePrompt} ${room.summary.musicPrompt}`.toLowerCase();

  if (text.includes('forest') || text.includes('creek') || text.includes('moss')) {
    return ['mist-thickened', 'canopy-opened', 'water-brightened', 'fern-shadowed', 'dusk-settled'];
  }

  if (text.includes('station') || text.includes('space') || text.includes('orbital')) {
    return ['blue-vacuum', 'hull-resonant', 'corridor-cooled', 'signal-faded', 'airlock-hushed'];
  }

  if (text.includes('desert') || text.includes('dust') || text.includes('relay')) {
    return ['sunfall', 'dust-shifted', 'antenna-lit', 'heat-softened', 'radio-brittle'];
  }

  if (text.includes('coffee') || text.includes('cafe') || text.includes('living room')) {
    return ['lamplight-deepened', 'window-rain-brightened', 'booth-softened', 'espresso-warmed', 'midnight-hushed'];
  }

  return ['threshold-opened', 'light-shifted', 'mood-deepened', 'shadow-softened', 'air-stirred'];
};

const randomSceneVariant = (room: RoomDetail) => {
  const variants = roomSceneVariants(room);
  return variants[(room.promptHistory.length + room.messages.length) % variants.length];
};

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'oblique-api' });
});

app.post('/auth/demo-login', (_req, res) => {
  res.json({
    user: demoUser,
    token: 'demo-token',
  });
});

app.get('/rooms', (_req, res) => {
  res.json({ rooms: listRoomSummaries() });
});

app.post('/rooms', async (req, res) => {
  const parsed = CreateRoomInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const input: CreateRoomInput = parsed.data;
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const id = `room-${slug || 'untitled'}`;
  const createdAt = now();
  const scene = await generateScene({
    roomName: input.name,
    scenePrompt: input.scenePrompt,
    musicPrompt: input.musicPrompt,
  });

  const room = makeRoomDetail({
    summary: makeRoomSummary({
      id,
      name: input.name,
      slug: slug || 'untitled-room',
      privacy: input.privacy,
      status: 'draft',
      mood: 'new, unformed, waiting',
      scenePrompt: input.scenePrompt,
      musicPrompt: input.musicPrompt,
      accentColor: scene.accentColor,
      heroImageUrl: scene.backdropImageUrl,
      presenceCount: 1,
      isStreaming: false,
    }),
    hud: {
      intensity: 48,
      driftStatus: 'idle',
      transportState: 'paused',
      lastMorphAt: createdAt,
      cps: 0.8,
      sceneVariant: 'blank-threshold',
    },
    promptHistory: [
      {
        id: `prompt-${slug}-1`,
        kind: 'combined',
        prompt: `${input.scenePrompt} ${input.musicPrompt}`,
        createdAt,
        author: demoUser.name,
      },
    ],
    messages: [],
    participants: [{ id: demoUser.id, name: demoUser.name, initials: demoUser.initials, role: 'host' }],
    sceneState: {
      backdropImageUrl: scene.backdropImageUrl,
      backdropPrompt: scene.backdropPrompt,
      animationMode: scene.animationMode,
      accentColor: scene.accentColor,
      provider: scene.provider,
    },
    musicState: {
      statusLine: 'Room initialized and awaiting first evolution',
      currentPrompt: input.musicPrompt,
      cps: 0.8,
      intensityLabel: 'forming',
    },
    streamTargets: [{ id: `stream-${slug}-none`, platform: 'none', status: 'idle', label: 'No stream target' }],
  });

  appendSystemMessage(room, 'Room created in demo mode.');
  rooms.set(room.summary.id, room);

  return res.status(201).json({ room });
});

app.get('/rooms/:roomId', (req, res) => {
  const room = rooms.get(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  return res.json({ room });
});

app.post('/rooms/:roomId/evolve', async (req, res) => {
  const room = rooms.get(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const parsed = EvolveRoomInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const createdAt = now();
  room.promptHistory.push({
    id: `prompt-${room.summary.slug}-${room.promptHistory.length + 1}`,
    kind: 'combined',
    prompt: parsed.data.prompt,
    createdAt,
    author: demoUser.name,
  });
  room.hud.driftStatus = 'morphing';
  room.hud.lastMorphAt = createdAt;
  room.hud.sceneVariant = randomSceneVariant(room);
  room.hud.intensity = Math.min(100, room.hud.intensity + 6);
  room.summary.mood = 'evolving, responsive, live';
  room.musicState.currentPrompt = parsed.data.prompt;
  room.musicState.statusLine = `Evolving from prompt: ${parsed.data.prompt}`;
  room.musicState.intensityLabel = room.hud.intensity > 65 ? 'blooming' : 'responsive';
  const evolvedScene = await generateScene({
    roomName: room.summary.name,
    scenePrompt: parsed.data.prompt,
    musicPrompt: room.summary.musicPrompt,
  });
  room.sceneState.backdropPrompt = evolvedScene.backdropPrompt;
  room.sceneState.backdropImageUrl = evolvedScene.backdropImageUrl;
  room.sceneState.animationMode = evolvedScene.animationMode;
  room.sceneState.accentColor = evolvedScene.accentColor;
  room.sceneState.provider = evolvedScene.provider;
  room.summary.heroImageUrl = evolvedScene.backdropImageUrl;
  room.summary.accentColor = evolvedScene.accentColor;
  appendSystemMessage(room, `Evolution accepted: ${parsed.data.prompt}`);

  return res.json({
    room,
    event: {
      kind: 'room_evolved',
      roomId: room.summary.id,
      acceptedAt: createdAt,
    },
  });
});

app.post('/rooms/:roomId/messages', (req, res) => {
  const room = rooms.get(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const parsed = SendRoomMessageInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const input: SendRoomMessageInput = parsed.data;
  const message = {
    id: `msg-${room.summary.slug}-${room.messages.length + 1}`,
    author: input.author,
    kind: input.kind,
    text: input.text,
    createdAt: now(),
  };

  room.messages.push(message);
  return res.status(201).json({ message });
});

app.post('/rooms/:roomId/invite', (req, res) => {
  const room = rooms.get(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const parsed = InviteRoomInputSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const inviteId = `invite-${room.summary.slug}-${room.participants.length + 1}`;
  appendSystemMessage(room, `${parsed.data.invitedBy} invited ${parsed.data.inviteeLabel}.`);

  return res.status(201).json({
    invite: {
      id: inviteId,
      roomId: room.summary.id,
      inviteUrl: `https://demo.oblique.local/rooms/${room.summary.slug}?invite=${inviteId}`,
    },
  });
});

app.listen(PORT, () => {
  console.log(`oblique-api listening on http://localhost:${PORT} using ${roomSceneProvider.name} scene provider`);
});
