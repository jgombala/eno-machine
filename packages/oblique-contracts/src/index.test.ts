import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ActivateCreatorAccessResponseSchema,
  CreateSuggestionInputSchema,
  CurrentSessionResponseSchema,
  DemoLoginResponseSchema,
  ParticipationModeSchema,
  RoomDetailSchema,
  RoomStarterSchema,
  VerifyRegistrationCodeResponseSchema,
  ViewerDescriptorSchema,
} from './index.js';

test('room starter schema accepts a curated starter payload', () => {
  const starter = RoomStarterSchema.parse({
    id: 'starter-night-cafe',
    name: 'Night Cafe',
    slug: 'night-cafe',
    scenePrompt: 'A small night cafe with rain on the windows.',
    musicPrompt: 'Warm tape hiss and patient nocturne pulses.',
    privacy: 'invite_only',
    participationMode: 'suggestions',
    accentColor: '#D6A663',
    previewImageUrl: 'https://example.com/night-cafe.jpg',
    tagline: 'Rain on glass, soft booths, patient nocturne.',
  });

  assert.equal(starter.slug, 'night-cafe');
});

test('viewer descriptor distinguishes creator permissions from audience permissions', () => {
  const creator = ViewerDescriptorSchema.parse({
    mode: 'creator',
    actorId: 'user-jeff',
    actorName: 'Jeff',
    canEvolve: true,
    canManageParticipation: true,
    canInvite: true,
    canSuggest: false,
    inviteId: null,
    inviteLabel: null,
  });

  assert.equal(creator.mode, 'creator');
  assert.equal(creator.canInvite, true);
});

test('demo login response is explicitly a creator preview session', () => {
  const payload = DemoLoginResponseSchema.parse({
    user: {
      id: 'user-jeff',
      name: 'Jeff',
      initials: 'JG',
    },
    session: {
      token: 'oblique-demo-creator',
      role: 'creator',
      authMode: 'preview',
      label: 'Creator preview',
      issuedAt: new Date().toISOString(),
    },
  });

  assert.equal(payload.session.authMode, 'preview');
  assert.equal(payload.session.label, 'Creator preview');
});

test('current session schema captures a real activated creator', () => {
  const payload = CurrentSessionResponseSchema.parse({
    user: {
      id: 'creator-1',
      subject: 'cognito-sub-123',
      email: 'jeff@example.com',
      name: 'Jeff Gombala',
      initials: 'JG',
      authProvider: 'google',
      activationStatus: 'active',
      activatedAt: new Date().toISOString(),
    },
    session: {
      token: 'jwt-token',
      role: 'creator',
      authMode: 'cognito',
      label: 'Creator access',
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    },
  });

  assert.equal(payload.user.authProvider, 'google');
  assert.equal(payload.session.authMode, 'cognito');
});

test('registration code verification exposes validity without leaking the raw code', () => {
  const payload = VerifyRegistrationCodeResponseSchema.parse({
    valid: true,
    label: 'founding-creator',
  });

  assert.equal(payload.valid, true);
  assert.equal(payload.label, 'founding-creator');
});

test('creator activation response returns user, session, and claim metadata', () => {
  const payload = ActivateCreatorAccessResponseSchema.parse({
    user: {
      id: 'creator-1',
      subject: 'cognito-sub-123',
      email: 'jeff@example.com',
      name: 'Jeff Gombala',
      initials: 'JG',
      authProvider: 'google',
      activationStatus: 'active',
      activatedAt: new Date().toISOString(),
    },
    session: {
      token: 'jwt-token',
      role: 'creator',
      authMode: 'cognito',
      label: 'Creator access',
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    },
    registrationCode: {
      label: 'founding-creator',
      claimedAt: new Date().toISOString(),
    },
  });

  assert.equal(payload.registrationCode.label, 'founding-creator');
  assert.equal(payload.user.activationStatus, 'active');
});

test('suggestion input enforces text presence and length', () => {
  const result = CreateSuggestionInputSchema.safeParse({
    author: 'Guest',
    text: '',
  });

  assert.equal(result.success, false);
});

test('room detail schema includes drift and participation state', () => {
  const room = RoomDetailSchema.parse({
    summary: {
      id: 'room-night-cafe',
      name: 'Night Cafe',
      slug: 'night-cafe',
      privacy: 'invite_only',
      status: 'live',
      mood: 'warm, late, patient',
      scenePrompt: 'Rain on windows',
      musicPrompt: 'Nocturne pulses',
      accentColor: '#D6A663',
      heroImageUrl: 'https://example.com/night-cafe.jpg',
      presenceCount: 1,
      isStreaming: false,
    },
    hud: {
      intensity: 52,
      driftStatus: 'ready',
      transportState: 'playing',
      lastMorphAt: new Date().toISOString(),
      cps: 0.84,
      sceneVariant: 'lamplight-deepened',
    },
    promptHistory: [],
    messages: [],
    participants: [],
    sceneState: {
      backdropImageUrl: 'https://example.com/night-cafe.jpg',
      backdropPrompt: 'Night cafe',
      animationMode: 'still',
      accentColor: '#D6A663',
      provider: 'seeded',
    },
    musicState: {
      statusLine: 'Warm hiss under low keys',
      currentPrompt: 'Stay patient',
      cps: 0.84,
      intensityLabel: 'patient',
    },
    streamTargets: [],
    participationMode: ParticipationModeSchema.parse('suggestions'),
    suggestions: [],
    driftState: {
      status: 'ready',
      runtimeMode: 'full_runtime',
      lastEvent: 'Drift accepted the room evolution.',
      lastOutcome: 'accepted',
    },
  });

  assert.equal(room.driftState.runtimeMode, 'full_runtime');
  assert.equal(room.participationMode, 'suggestions');
});
