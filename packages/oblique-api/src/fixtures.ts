import {
  type ParticipantRole,
  type RoomDetail,
  type RoomStarter,
  type RoomSummary,
  RoomDetailSchema,
  RoomStarterSchema,
  RoomSummarySchema,
} from '@eno-machine/oblique-contracts';

export type DemoUser = {
  id: string;
  name: string;
  initials: string;
};

export const demoUser: DemoUser = {
  id: 'user-jeff',
  name: 'Jeff',
  initials: 'JG',
};

export const creatorSessionToken = process.env.OBLIQUE_CREATOR_TOKEN ?? 'oblique-demo-creator';

const now = () => new Date().toISOString();

const makeSummary = (summary: RoomSummary): RoomSummary => RoomSummarySchema.parse(summary);
const makeStarter = (starter: RoomStarter): RoomStarter => RoomStarterSchema.parse(starter);
const makeDetail = (detail: RoomDetail): RoomDetail => RoomDetailSchema.parse(detail);

export const roomStarters: RoomStarter[] = [
  makeStarter({
    id: 'starter-moss-creek',
    name: 'Moss Creek',
    slug: 'moss-creek',
    scenePrompt: 'A mossy forest chamber with a bubbling creek and low drifting mist.',
    musicPrompt: 'Ambient with evolving drones, soft water texture, distant birds.',
    privacy: 'invite_only',
    participationMode: 'off',
    accentColor: '#7FCB8E',
    previewImageUrl:
      'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1600&q=80',
    tagline: 'Creek shimmer under patient dusk drones.',
  }),
  makeStarter({
    id: 'starter-station-zero',
    name: 'Station Zero',
    slug: 'station-zero',
    scenePrompt: 'An empty space station chamber with sharp cold light and long metallic halls.',
    musicPrompt: 'Sparse metallic echoes, sub-bass air, isolated pulses.',
    privacy: 'private',
    participationMode: 'off',
    accentColor: '#84C7FF',
    previewImageUrl:
      'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1600&q=80',
    tagline: 'Cold orbit, empty corridors, brittle pulse.',
  }),
  makeStarter({
    id: 'starter-red-desert-relay',
    name: 'Red Desert Relay',
    slug: 'red-desert-relay',
    scenePrompt: 'A red desert relay station at dusk with broken antennas and dusty horizon light.',
    musicPrompt: 'Dry percussion, broken radio pulses, nocturnal tension.',
    privacy: 'public',
    participationMode: 'suggestions',
    accentColor: '#FF7A5C',
    previewImageUrl:
      'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1600&q=80',
    tagline: 'Dusk relay towers and brittle radio heat.',
  }),
  makeStarter({
    id: 'starter-night-cafe',
    name: 'Night Cafe',
    slug: 'night-cafe',
    scenePrompt: 'A small night cafe with rain on the windows, dim booth lights, and late train glow.',
    musicPrompt: 'Warm tape hiss, low keys, soft vinyl crackle, and patient nocturne pulses.',
    privacy: 'invite_only',
    participationMode: 'suggestions',
    accentColor: '#D6A663',
    previewImageUrl:
      'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1600&q=80',
    tagline: 'Rain on glass, soft booths, patient nocturne.',
  }),
];

const participants = (...roles: Array<[id: string, name: string, initials: string, role: ParticipantRole]>) =>
  roles.map(([id, name, initials, role]) => ({ id, name, initials, role }));

export const initialRooms: RoomDetail[] = [
  makeDetail({
    summary: makeSummary({
      id: 'room-moss-creek',
      name: 'Moss Creek',
      slug: 'moss-creek',
      privacy: 'invite_only',
      status: 'live',
      mood: 'lush, misted, patient',
      scenePrompt: roomStarters[0].scenePrompt,
      musicPrompt: roomStarters[0].musicPrompt,
      accentColor: roomStarters[0].accentColor,
      heroImageUrl: roomStarters[0].previewImageUrl,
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
        id: 'prompt-moss-creek-1',
        kind: 'combined',
        prompt: 'Let the creek hold the center and keep the drones soft around it.',
        createdAt: now(),
        author: demoUser.name,
      },
    ],
    messages: [
      {
        id: 'msg-moss-creek-1',
        author: 'AL',
        kind: 'collaborator',
        text: 'Keep the creek bright and let the pads breathe longer.',
        createdAt: now(),
      },
    ],
    participants: participants(
      [demoUser.id, demoUser.name, demoUser.initials, 'host'],
      ['user-alex', 'Alex', 'AL', 'collaborator'],
      ['user-mika', 'Mika', 'MK', 'audience'],
    ),
    sceneState: {
      backdropImageUrl: roomStarters[0].previewImageUrl,
      backdropPrompt: 'Mossy forest chamber with creek mist and cinematic green light.',
      animationMode: 'haze',
      accentColor: roomStarters[0].accentColor,
      provider: 'seeded',
    },
    musicState: {
      statusLine: 'Creek shimmer over low drones',
      currentPrompt: 'Let faint choral textures emerge near dusk.',
      cps: 0.84,
      intensityLabel: 'patient',
    },
    streamTargets: [{ id: 'stream-moss-youtube', platform: 'youtube', status: 'armed', label: 'YouTube relay' }],
    participationMode: 'off',
    suggestions: [],
    driftState: {
      status: 'ready',
      runtimeMode: 'api_only',
      lastEvent: 'Local prototype seeded without live runtime bridge.',
      lastOutcome: 'none',
    },
  }),
  makeDetail({
    summary: makeSummary({
      id: 'room-station-zero',
      name: 'Station Zero',
      slug: 'station-zero',
      privacy: 'private',
      status: 'live',
      mood: 'cold, empty, orbital',
      scenePrompt: roomStarters[1].scenePrompt,
      musicPrompt: roomStarters[1].musicPrompt,
      accentColor: roomStarters[1].accentColor,
      heroImageUrl: roomStarters[1].previewImageUrl,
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
        id: 'prompt-station-zero-1',
        kind: 'combined',
        prompt: 'Keep the station cold and empty. No melodic reassurance.',
        createdAt: now(),
        author: demoUser.name,
      },
    ],
    messages: [
      {
        id: 'msg-station-zero-1',
        author: 'system',
        kind: 'system',
        text: 'Room opened in private mode.',
        createdAt: now(),
      },
    ],
    participants: participants(
      [demoUser.id, demoUser.name, demoUser.initials, 'host'],
      ['user-rin', 'Rin', 'RN', 'collaborator'],
    ),
    sceneState: {
      backdropImageUrl: roomStarters[1].previewImageUrl,
      backdropPrompt: 'Cold orbital station, sparse light, empty metal volume.',
      animationMode: 'shimmer',
      accentColor: roomStarters[1].accentColor,
      provider: 'seeded',
    },
    musicState: {
      statusLine: 'Sparse metal echoes and air pressure hum',
      currentPrompt: 'Let the emptiness dominate. No melodic reassurance.',
      cps: 0.67,
      intensityLabel: 'thin',
    },
    streamTargets: [{ id: 'stream-station-none', platform: 'none', status: 'idle', label: 'No stream target' }],
    participationMode: 'off',
    suggestions: [],
    driftState: {
      status: 'ready',
      runtimeMode: 'api_only',
      lastEvent: 'Prototype room is ready for its first live Drift bridge.',
      lastOutcome: 'none',
    },
  }),
  makeDetail({
    summary: makeSummary({
      id: 'room-red-desert-relay',
      name: 'Red Desert Relay',
      slug: 'red-desert-relay',
      privacy: 'public',
      status: 'scheduled',
      mood: 'dry, radio-lit, dusk',
      scenePrompt: roomStarters[2].scenePrompt,
      musicPrompt: roomStarters[2].musicPrompt,
      accentColor: roomStarters[2].accentColor,
      heroImageUrl: roomStarters[2].previewImageUrl,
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
        id: 'prompt-red-desert-relay-1',
        kind: 'combined',
        prompt: 'A red desert relay station with dry wind, dusk light, and broken transmissions.',
        createdAt: now(),
        author: demoUser.name,
      },
    ],
    messages: [
      {
        id: 'msg-red-desert-relay-1',
        author: 'system',
        kind: 'system',
        text: 'Scheduled room queued for public launch at 21:00.',
        createdAt: now(),
      },
    ],
    participants: participants([demoUser.id, demoUser.name, demoUser.initials, 'host']),
    sceneState: {
      backdropImageUrl: roomStarters[2].previewImageUrl,
      backdropPrompt: 'Red relay station at dusk, dusty light, signal towers, severe horizon.',
      animationMode: 'parallax',
      accentColor: roomStarters[2].accentColor,
      provider: 'seeded',
    },
    musicState: {
      statusLine: 'Dry relay clicks under dusk percussion',
      currentPrompt: 'Keep the horizon tense and the radio textures brittle.',
      cps: 0.91,
      intensityLabel: 'restless',
    },
    streamTargets: [{ id: 'stream-red-desert-twitch', platform: 'twitch', status: 'armed', label: 'Twitch launch queued' }],
    participationMode: 'suggestions',
    suggestions: [
      {
        id: 'suggestion-red-desert-relay-1',
        author: '@nightrelay',
        text: 'Hold the relay clicks longer before the next hit.',
        status: 'pending',
        createdAt: now(),
        appliedAt: null,
        dismissedAt: null,
      },
    ],
    driftState: {
      status: 'idle',
      runtimeMode: 'api_only',
      lastEvent: 'Waiting for first live bridge event.',
      lastOutcome: 'none',
    },
  }),
];
