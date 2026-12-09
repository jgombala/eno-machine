import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ObliqueStore } from './store.js';

const makeStore = async () => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'oblique-store-'));
  const store = new ObliqueStore(`file:${path.join(tempDir, 'rooms.db')}`);
  await store.init();
  return {
    store,
    cleanup: () => rmSync(tempDir, { recursive: true, force: true }),
  };
};

test('store seeds starter rooms and can hydrate by slug', async () => {
  const { store, cleanup } = await makeStore();
  try {
    const record = await store.getRoomBySlug('moss-creek');
    const room = await store.hydrateRoom(record);
    assert.equal(room.summary.slug, 'moss-creek');
    assert.equal(room.messages.length > 0, true);
  } finally {
    cleanup();
  }
});

test('store creates deterministic unique slugs for new rooms', async () => {
  const { store, cleanup } = await makeStore();
  try {
    const first = await store.createRoom(
      {
        name: 'Night Cafe',
        scenePrompt: 'Late cafe with rain',
        musicPrompt: 'Soft hiss',
        privacy: 'invite_only',
        participationMode: 'off',
      },
      { id: 'user-jeff', name: 'Jeff', initials: 'JG' },
    );

    const second = await store.createRoom(
      {
        name: 'Night Cafe',
        scenePrompt: 'Late cafe with rain',
        musicPrompt: 'Soft hiss',
        privacy: 'invite_only',
        participationMode: 'off',
      },
      { id: 'user-jeff', name: 'Jeff', initials: 'JG' },
    );

    assert.equal(first.summary.slug, 'night-cafe');
    assert.equal(second.summary.slug, 'night-cafe-2');
  } finally {
    cleanup();
  }
});

test('invite tokens grant audience viewer mode for invite-only rooms', async () => {
  const { store, cleanup } = await makeStore();
  try {
    const room = await store.hydrateRoom(await store.getRoomBySlug('moss-creek'));
    const invite = await store.issueInvite(room, 'Jeff', 'Listener', 'http://localhost:4173');
    const viewer = await store.resolveViewer({
      room,
      inviteToken: invite.inviteToken,
      creator: null,
    });

    assert.equal(viewer.mode, 'audience');
    assert.equal(viewer.canSuggest, false);
  } finally {
    cleanup();
  }
});

test('suggestion lifecycle moves from pending to applied', async () => {
  const { store, cleanup } = await makeStore();
  try {
    await store.setParticipationMode('room-moss-creek', 'suggestions', 'Jeff');
    const suggestion = await store.addSuggestion('room-moss-creek', {
      author: 'Guest',
      text: 'Open the room a little wider.',
    });
    const applied = await store.updateSuggestionStatus('room-moss-creek', suggestion.id, 'applied', 'Jeff');
    assert.equal(applied.status, 'applied');
    assert.equal(Boolean(applied.appliedAt), true);
  } finally {
    cleanup();
  }
});

test('creator registration codes can be issued, verified, and claimed once', async () => {
  const { store, cleanup } = await makeStore();
  try {
    const issued = await store.issueCreatorRegistrationCode({
      issuedBy: 'system',
      label: 'founding-creator',
    });

    const verified = await store.verifyCreatorRegistrationCode(issued.code);
    assert.equal(verified?.label, 'founding-creator');

    const activated = await store.activateCreatorAccess({
      code: issued.code,
      subject: 'cognito-sub-123',
      email: 'jeff@example.com',
      name: 'Jeff Gombala',
      authProvider: 'google',
    });

    assert.equal(activated.user.activationStatus, 'active');
    assert.equal(activated.user.authProvider, 'google');

    const exhausted = await store.verifyCreatorRegistrationCode(issued.code);
    assert.equal(exhausted, null);
  } finally {
    cleanup();
  }
});
