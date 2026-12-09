import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { createClient, type Client, type InValue } from '@libsql/client';
import {
  type CreateRoomInput,
  type CreatorProfile,
  type CreateSuggestionInput,
  type InviteDescriptor,
  type RoomDetail,
  type RoomMessage,
  type RoomStarter,
  type RoomSuggestion,
  type SendRoomMessageInput,
  type SetParticipationModeInput,
  type ViewerDescriptor,
  CreatorProfileSchema,
  InviteDescriptorSchema,
  RoomDetailSchema,
  RoomMessageSchema,
  RoomSuggestionSchema,
} from '@eno-machine/oblique-contracts';
import { demoUser, initialRooms, roomStarters } from './fixtures.js';

const now = () => new Date().toISOString();

export class ForbiddenError extends Error {}
export class NotFoundError extends Error {}
export class ConflictError extends Error {}

type RoomRecord = {
  room: RoomDetail;
  revision: number;
  createdBy: string;
};

type InviteRecord = {
  id: string;
  roomId: string;
  roomSlug: string;
  inviteeLabel: string;
  role: 'audience';
  createdBy: string;
  expiresAt: string | null;
};

type CreatorUserRecord = {
  id: string;
  cognitoSubject: string;
  email: string;
  displayName: string;
  initials: string;
  authProvider: 'preview' | 'cognito' | 'google';
  activationStatus: 'pending' | 'active';
  activatedAt: string | null;
  lastSeenAt: string;
};

type RegistrationCodeRecord = {
  id: string;
  label: string | null;
  issuedBy: string;
  issuedAt: string;
  claimedByUserId: string | null;
  claimedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
};

const ensureFileUrl = (value: string) => {
  if (
    value.startsWith('file:') ||
    value.startsWith('libsql:') ||
    value.startsWith('http:') ||
    value.startsWith('https:')
  ) {
    return value;
  }
  return `file:${value}`;
};

const ensureLocalDir = (url: string) => {
  if (!url.startsWith('file:')) return;
  const filePath = url.replace(/^file:/, '');
  const absolutePath = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
  mkdirSync(path.dirname(absolutePath), { recursive: true });
};

const hashToken = (value: string) => createHash('sha256').update(value).digest('hex');

const createInviteToken = () => randomBytes(18).toString('hex');
const createRegistrationCode = () => randomBytes(6).toString('hex').toUpperCase();

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);

const nextSceneVariant = (room: RoomDetail) => {
  const variants = [
    'threshold-opened',
    'light-shifted',
    'mood-deepened',
    'shadow-softened',
    'air-stirred',
    'mist-thickened',
    'corridor-cooled',
    'radio-brittle',
    'lamplight-deepened',
  ];
  return variants[(room.promptHistory.length + room.messages.length + room.suggestions.length) % variants.length];
};

const parseRoom = (value: string) => RoomDetailSchema.parse(JSON.parse(value));

const parseMessage = (value: unknown) => RoomMessageSchema.parse(value);

const parseSuggestion = (value: unknown) => RoomSuggestionSchema.parse(value);
const makeInitials = (value: string) =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'OB';

export class ObliqueStore {
  private readonly client: Client;

  constructor(url: string, authToken?: string) {
    const normalizedUrl = ensureFileUrl(url);
    ensureLocalDir(normalizedUrl);
    this.client = createClient({
      url: normalizedUrl,
      authToken,
    });
  }

  async init(): Promise<void> {
    await this.client.batch(
      [
        `CREATE TABLE IF NOT EXISTS rooms (
          id TEXT PRIMARY KEY,
          slug TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          privacy TEXT NOT NULL,
          status TEXT NOT NULL,
          detail_json TEXT NOT NULL,
          created_by TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          revision INTEGER NOT NULL DEFAULT 1
        )`,
        `CREATE TABLE IF NOT EXISTS room_messages (
          id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          author TEXT NOT NULL,
          kind TEXT NOT NULL,
          text TEXT NOT NULL,
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS room_suggestions (
          id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          author TEXT NOT NULL,
          text TEXT NOT NULL,
          status TEXT NOT NULL,
          created_at TEXT NOT NULL,
          applied_at TEXT,
          dismissed_at TEXT
        )`,
        `CREATE TABLE IF NOT EXISTS room_events (
          id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          event_type TEXT NOT NULL,
          actor TEXT NOT NULL,
          message TEXT NOT NULL,
          metadata_json TEXT,
          created_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS invites (
          id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          token_hash TEXT NOT NULL UNIQUE,
          invitee_label TEXT NOT NULL,
          role TEXT NOT NULL,
          created_by TEXT NOT NULL,
          created_at TEXT NOT NULL,
          expires_at TEXT,
          revoked_at TEXT
        )`,
        `CREATE TABLE IF NOT EXISTS creator_users (
          id TEXT PRIMARY KEY,
          cognito_subject TEXT NOT NULL UNIQUE,
          email TEXT NOT NULL,
          display_name TEXT NOT NULL,
          initials TEXT NOT NULL,
          auth_provider TEXT NOT NULL,
          activation_status TEXT NOT NULL,
          activated_at TEXT,
          last_seen_at TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS creator_registration_codes (
          id TEXT PRIMARY KEY,
          code_hash TEXT NOT NULL UNIQUE,
          label TEXT,
          issued_by TEXT NOT NULL,
          issued_at TEXT NOT NULL,
          claimed_by_user_id TEXT,
          claimed_at TEXT,
          expires_at TEXT,
          revoked_at TEXT
        )`,
      ],
      'write',
    );

    const existing = await this.client.execute('SELECT COUNT(*) AS count FROM rooms');
    const count = Number(existing.rows[0]?.count ?? 0);
    if (count > 0) {
      return;
    }

    for (const room of initialRooms) {
      await this.insertRoom(room, demoUser.id);
    }
  }

  async listStarters(): Promise<RoomStarter[]> {
    return roomStarters;
  }

  async listRoomSummaries(viewer: ViewerDescriptor | null): Promise<RoomDetail['summary'][]> {
    const result = await this.client.execute('SELECT detail_json FROM rooms ORDER BY created_at ASC');
    return result.rows
      .map((row) => parseRoom(String(row.detail_json)))
      .filter((room) => this.canViewRoom(room, viewer))
      .map((room) => room.summary);
  }

  async getRoomById(roomId: string): Promise<RoomRecord> {
    const result = await this.client.execute({
      sql: 'SELECT detail_json, revision, created_by FROM rooms WHERE id = ?',
      args: [roomId],
    });
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Room not found');
    }
    return {
      room: parseRoom(String(row.detail_json)),
      revision: Number(row.revision),
      createdBy: String(row.created_by),
    };
  }

  async getRoomBySlug(slug: string): Promise<RoomRecord> {
    const result = await this.client.execute({
      sql: 'SELECT detail_json, revision, created_by FROM rooms WHERE slug = ?',
      args: [slug],
    });
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundError('Room not found');
    }
    return {
      room: parseRoom(String(row.detail_json)),
      revision: Number(row.revision),
      createdBy: String(row.created_by),
    };
  }

  async resolveViewer(input: {
    room: RoomDetail;
    creator?: CreatorProfile | null;
    inviteToken?: string | null;
  }): Promise<ViewerDescriptor> {
    if (input.creator) {
      return {
        mode: 'creator',
        actorId: input.creator.id,
        actorName: input.creator.name,
        canEvolve: true,
        canManageParticipation: true,
        canInvite: true,
        canSuggest: false,
        inviteId: null,
        inviteLabel: null,
      };
    }

    if (input.inviteToken) {
      const invite = await this.lookupInviteToken(input.room.summary.id, input.inviteToken);
      if (!invite) {
        throw new ForbiddenError('Invite is invalid or expired.');
      }
      return {
        mode: 'audience',
        actorId: invite.id,
        actorName: invite.inviteeLabel,
        canEvolve: false,
        canManageParticipation: false,
        canInvite: false,
        canSuggest: input.room.participationMode === 'suggestions',
        inviteId: invite.id,
        inviteLabel: invite.inviteeLabel,
      };
    }

    if (input.room.summary.privacy === 'public') {
      return {
        mode: 'public',
        actorId: 'public-viewer',
        actorName: 'Guest',
        canEvolve: false,
        canManageParticipation: false,
        canInvite: false,
        canSuggest: false,
        inviteId: null,
        inviteLabel: null,
      };
    }

    throw new ForbiddenError('This room requires a creator session or invite.');
  }

  async createRoom(
    input: CreateRoomInput,
    createdBy: {
      id: string;
      name: string;
      initials: string;
    },
  ): Promise<RoomDetail> {
    const starter = input.starterId ? roomStarters.find((candidate) => candidate.id === input.starterId) ?? null : null;
    const baseSlug = slugify(input.name) || 'room';
    const slug = await this.uniqueSlug(baseSlug);
    const createdAt = now();
    const prompt = `${input.scenePrompt} ${input.musicPrompt}`.trim();

    const room = RoomDetailSchema.parse({
      summary: {
        id: `room-${slug}`,
        name: input.name,
        slug,
        privacy: input.privacy,
        status: 'draft',
        mood: 'forming, attentive, live',
        scenePrompt: input.scenePrompt,
        musicPrompt: input.musicPrompt,
        accentColor: starter?.accentColor ?? '#C7FF45',
        heroImageUrl:
          starter?.previewImageUrl ??
          'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1600&q=80',
        presenceCount: 1,
        isStreaming: false,
      },
      hud: {
        intensity: 48,
        driftStatus: 'idle',
        transportState: 'paused',
        lastMorphAt: createdAt,
        cps: 0.8,
        sceneVariant: 'threshold-opened',
      },
      promptHistory: [
        {
          id: `prompt-${slug}-1`,
          kind: 'combined',
          prompt,
          createdAt,
          author: createdBy.name,
        },
      ],
      messages: [],
      participants: [{ id: createdBy.id, name: createdBy.name, initials: createdBy.initials, role: 'host' }],
      sceneState: {
        backdropImageUrl:
          starter?.previewImageUrl ??
          'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1600&q=80',
        backdropPrompt: input.scenePrompt,
        animationMode: 'still',
        accentColor: starter?.accentColor ?? '#C7FF45',
        provider: 'seeded',
      },
      musicState: {
        statusLine: 'Room initialized and waiting for its first evolution.',
        currentPrompt: input.musicPrompt,
        cps: 0.8,
        intensityLabel: 'forming',
      },
      streamTargets: [{ id: `stream-${slug}`, platform: 'none', status: 'idle', label: 'No stream target' }],
      participationMode: input.participationMode,
      suggestions: [],
      driftState: {
        status: 'idle',
        runtimeMode: 'api_only',
        lastEvent: 'Room created in preview mode.',
        lastOutcome: 'none',
      },
    });

    await this.insertRoom(room, createdBy.id);
    await this.appendEvent(room.summary.id, 'room_created', createdBy.name, 'Room created in creator mode.');
    return room;
  }

  async replaceRoom(roomId: string, nextRoom: RoomDetail, expectedRevision: number): Promise<void> {
    const updatedAt = now();
    nextRoom.messages = [];
    nextRoom.suggestions = [];
    nextRoom.summary.presenceCount = Math.max(nextRoom.summary.presenceCount, nextRoom.participants.length);
    const result = await this.client.execute({
      sql: `UPDATE rooms
        SET detail_json = ?, updated_at = ?, revision = revision + 1
        WHERE id = ? AND revision = ?`,
      args: [JSON.stringify(nextRoom), updatedAt, roomId, expectedRevision],
    });

    if (Number(result.rowsAffected) !== 1) {
      throw new ConflictError('Room changed while this update was being applied.');
    }
  }

  async listMessages(roomId: string): Promise<RoomMessage[]> {
    const result = await this.client.execute({
      sql: 'SELECT id, author, kind, text, created_at FROM room_messages WHERE room_id = ? ORDER BY created_at ASC',
      args: [roomId],
    });
    return result.rows.map((row) =>
      parseMessage({
        id: String(row.id),
        author: String(row.author),
        kind: String(row.kind),
        text: String(row.text),
        createdAt: String(row.created_at),
      }),
    );
  }

  async listSuggestions(roomId: string): Promise<RoomSuggestion[]> {
    const result = await this.client.execute({
      sql: `SELECT id, author, text, status, created_at, applied_at, dismissed_at
        FROM room_suggestions WHERE room_id = ? ORDER BY created_at ASC`,
      args: [roomId],
    });
    return result.rows.map((row) =>
      parseSuggestion({
        id: String(row.id),
        author: String(row.author),
        text: String(row.text),
        status: String(row.status),
        createdAt: String(row.created_at),
        appliedAt: row.applied_at ? String(row.applied_at) : null,
        dismissedAt: row.dismissed_at ? String(row.dismissed_at) : null,
      }),
    );
  }

  async hydrateRoom(record: RoomRecord): Promise<RoomDetail> {
    return RoomDetailSchema.parse({
      ...record.room,
      messages: await this.listMessages(record.room.summary.id),
      suggestions: await this.listSuggestions(record.room.summary.id),
    });
  }

  async addMessage(roomId: string, input: SendRoomMessageInput): Promise<RoomMessage> {
    const message = parseMessage({
      id: `msg-${roomId}-${Date.now()}`,
      author: input.author,
      kind: input.kind,
      text: input.text,
      createdAt: now(),
    });
    await this.client.execute({
      sql: 'INSERT INTO room_messages (id, room_id, author, kind, text, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      args: [message.id, roomId, message.author, message.kind, message.text, message.createdAt],
    });
    return message;
  }

  async issueInvite(room: RoomDetail, invitedBy: string, inviteeLabel: string, appBaseUrl: string): Promise<InviteDescriptor> {
    const token = createInviteToken();
    const invite: InviteDescriptor = InviteDescriptorSchema.parse({
      id: `invite-${room.summary.slug}-${Date.now()}`,
      roomId: room.summary.id,
      roomSlug: room.summary.slug,
      inviteUrl: `${appBaseUrl.replace(/\/$/, '')}/#/rooms/${room.summary.slug}?invite=${token}`,
      inviteToken: token,
      inviteeLabel,
      role: 'audience',
      expiresAt: null,
    });

    await this.client.execute({
      sql: `INSERT INTO invites (id, room_id, token_hash, invitee_label, role, created_by, created_at, expires_at, revoked_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      args: [invite.id, room.summary.id, hashToken(token), inviteeLabel, invite.role, invitedBy, now(), invite.expiresAt],
    });

    return invite;
  }

  async setParticipationMode(roomId: string, mode: SetParticipationModeInput['mode'], actorName: string): Promise<void> {
    const record = await this.getRoomById(roomId);
    const room = record.room;
    room.participationMode = mode;
    room.driftState.lastEvent =
      mode === 'suggestions'
        ? 'Audience suggestions are enabled for this room.'
        : 'Audience suggestions are disabled for this room.';
    await this.replaceRoom(roomId, room, record.revision);
    await this.appendEvent(
      roomId,
      'participation_mode_changed',
      actorName,
      mode === 'suggestions' ? 'Suggestions enabled.' : 'Suggestions disabled.',
    );
  }

  async addSuggestion(roomId: string, input: CreateSuggestionInput): Promise<RoomSuggestion> {
    const suggestion = parseSuggestion({
      id: `suggestion-${roomId}-${Date.now()}`,
      author: input.author,
      text: input.text,
      status: 'pending',
      createdAt: now(),
      appliedAt: null,
      dismissedAt: null,
    });
    await this.client.execute({
      sql: `INSERT INTO room_suggestions (id, room_id, author, text, status, created_at, applied_at, dismissed_at)
        VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
      args: [suggestion.id, roomId, suggestion.author, suggestion.text, suggestion.status, suggestion.createdAt],
    });
    await this.appendEvent(roomId, 'suggestion_created', suggestion.author, `Suggestion received: ${suggestion.text}`);
    return suggestion;
  }

  async updateSuggestionStatus(
    roomId: string,
    suggestionId: string,
    status: 'applied' | 'dismissed',
    actorName: string,
  ): Promise<RoomSuggestion> {
    const timestamp = now();
    const updateColumn = status === 'applied' ? 'applied_at' : 'dismissed_at';
    const result = await this.client.execute({
      sql: `UPDATE room_suggestions
        SET status = ?, ${updateColumn} = ?
        WHERE id = ? AND room_id = ? AND status = 'pending'`,
      args: [status, timestamp, suggestionId, roomId],
    });

    if (Number(result.rowsAffected) !== 1) {
      throw new NotFoundError('Suggestion not found or already resolved.');
    }

    const suggestions = await this.listSuggestions(roomId);
    const suggestion = suggestions.find((candidate) => candidate.id === suggestionId);
    if (!suggestion) {
      throw new NotFoundError('Suggestion not found.');
    }

    await this.appendEvent(
      roomId,
      status === 'applied' ? 'suggestion_applied' : 'suggestion_dismissed',
      actorName,
      status === 'applied'
        ? `Suggestion applied: ${suggestion.text}`
        : `Suggestion dismissed: ${suggestion.text}`,
    );
    return suggestion;
  }

  async appendEvent(roomId: string, eventType: string, actor: string, message: string, metadata?: Record<string, unknown>) {
    await this.client.execute({
      sql: `INSERT INTO room_events (id, room_id, event_type, actor, message, metadata_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        `event-${roomId}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        roomId,
        eventType,
        actor,
        message,
        metadata ? JSON.stringify(metadata) : null,
        now(),
      ],
    });
  }

  private async insertRoom(room: RoomDetail, createdBy: string) {
    const createdAt = now();
    const baseRoom = { ...room, messages: [], suggestions: [] };
    await this.client.execute({
      sql: `INSERT INTO rooms (id, slug, name, privacy, status, detail_json, created_by, created_at, updated_at, revision)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      args: [
        room.summary.id,
        room.summary.slug,
        room.summary.name,
        room.summary.privacy,
        room.summary.status,
        JSON.stringify(baseRoom),
        createdBy,
        createdAt,
        createdAt,
      ],
    });

    for (const message of room.messages) {
      await this.client.execute({
        sql: 'INSERT INTO room_messages (id, room_id, author, kind, text, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        args: [message.id, room.summary.id, message.author, message.kind, message.text, message.createdAt],
      });
    }

    for (const suggestion of room.suggestions) {
      await this.client.execute({
        sql: `INSERT INTO room_suggestions (id, room_id, author, text, status, created_at, applied_at, dismissed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          suggestion.id,
          room.summary.id,
          suggestion.author,
          suggestion.text,
          suggestion.status,
          suggestion.createdAt,
          suggestion.appliedAt,
          suggestion.dismissedAt,
        ],
      });
    }
  }

  private async uniqueSlug(baseSlug: string): Promise<string> {
    let attempt = baseSlug || 'room';
    let index = 2;
    while (true) {
      const result = await this.client.execute({
        sql: 'SELECT 1 FROM rooms WHERE slug = ? LIMIT 1',
        args: [attempt],
      });
      if (result.rows.length === 0) {
        return attempt;
      }
      attempt = `${baseSlug}-${index}`;
      index += 1;
    }
  }

  private async lookupInviteToken(roomId: string, inviteToken: string): Promise<InviteRecord | null> {
    const result = await this.client.execute({
      sql: `SELECT invites.id, invites.room_id, invites.invitee_label, invites.role, invites.created_by, invites.expires_at, rooms.slug
        FROM invites
        JOIN rooms ON rooms.id = invites.room_id
        WHERE invites.room_id = ?
          AND invites.token_hash = ?
          AND invites.revoked_at IS NULL
          AND (invites.expires_at IS NULL OR invites.expires_at > ?)`,
      args: [roomId, hashToken(inviteToken), now()],
    });
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      id: String(row.id),
      roomId: String(row.room_id),
      roomSlug: String(row.slug),
      inviteeLabel: String(row.invitee_label),
      role: 'audience',
      createdBy: String(row.created_by),
      expiresAt: row.expires_at ? String(row.expires_at) : null,
    };
  }

  private canViewRoom(room: RoomDetail, viewer: ViewerDescriptor | null) {
    if (viewer?.mode === 'creator') {
      return room.summary.privacy === 'public' || room.participants.some((participant) => participant.id === viewer.actorId);
    }
    if (room.summary.privacy === 'public') {
      return true;
    }
    if (viewer?.mode === 'audience') {
      return true;
    }
    return false;
  }

  async issueCreatorRegistrationCode(input: {
    issuedBy: string;
    label?: string | null;
    expiresAt?: string | null;
  }) {
    const code = createRegistrationCode();
    const id = `creator-code-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    await this.client.execute({
      sql: `INSERT INTO creator_registration_codes
        (id, code_hash, label, issued_by, issued_at, claimed_by_user_id, claimed_at, expires_at, revoked_at)
        VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, NULL)`,
      args: [id, hashToken(code), input.label ?? null, input.issuedBy, now(), input.expiresAt ?? null],
    });
    return { id, code, label: input.label ?? null };
  }

  async verifyCreatorRegistrationCode(code: string): Promise<Pick<RegistrationCodeRecord, 'id' | 'label'> | null> {
    const result = await this.client.execute({
      sql: `SELECT id, label
        FROM creator_registration_codes
        WHERE code_hash = ?
          AND claimed_at IS NULL
          AND revoked_at IS NULL
          AND (expires_at IS NULL OR expires_at > ?)`,
      args: [hashToken(code), now()],
    });
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      label: row.label ? String(row.label) : null,
    };
  }

  async getCreatorBySubject(subject: string): Promise<CreatorProfile | null> {
    const result = await this.client.execute({
      sql: `SELECT id, cognito_subject, email, display_name, initials, auth_provider, activation_status, activated_at, last_seen_at
        FROM creator_users WHERE cognito_subject = ? LIMIT 1`,
      args: [subject],
    });
    const row = result.rows[0];
    if (!row) return null;
    return CreatorProfileSchema.parse({
      id: String(row.id),
      subject: String(row.cognito_subject),
      email: String(row.email),
      name: String(row.display_name),
      initials: String(row.initials),
      authProvider: String(row.auth_provider),
      activationStatus: String(row.activation_status),
      activatedAt: row.activated_at ? String(row.activated_at) : null,
    });
  }

  async activateCreatorAccess(input: {
    code: string;
    subject: string;
    email: string;
    name: string;
    authProvider: 'cognito' | 'google';
  }): Promise<{ user: CreatorProfile; code: Pick<RegistrationCodeRecord, 'label' | 'claimedAt'> }> {
    const verified = await this.verifyCreatorRegistrationCode(input.code);
    if (!verified) {
      throw new ForbiddenError('Registration code is invalid, expired, or already used.');
    }

    const existing = await this.getCreatorBySubject(input.subject);
    const activatedAt = now();
    const creatorId = existing?.id ?? `creator-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const initials = makeInitials(input.name);

    if (existing) {
      await this.client.execute({
        sql: `UPDATE creator_users
          SET email = ?, display_name = ?, initials = ?, auth_provider = ?, activation_status = 'active', activated_at = COALESCE(activated_at, ?), last_seen_at = ?, updated_at = ?
          WHERE id = ?`,
        args: [input.email, input.name, initials, input.authProvider, activatedAt, activatedAt, activatedAt, existing.id],
      });
    } else {
      await this.client.execute({
        sql: `INSERT INTO creator_users
          (id, cognito_subject, email, display_name, initials, auth_provider, activation_status, activated_at, last_seen_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
        args: [creatorId, input.subject, input.email, input.name, initials, input.authProvider, activatedAt, activatedAt, activatedAt, activatedAt],
      });
    }

    await this.client.execute({
      sql: `UPDATE creator_registration_codes
        SET claimed_by_user_id = ?, claimed_at = ?
        WHERE id = ? AND claimed_at IS NULL`,
      args: [creatorId, activatedAt, verified.id],
    });

    const user = await this.getCreatorBySubject(input.subject);
    if (!user) {
      throw new ConflictError('Creator activation completed but the creator record could not be reloaded.');
    }

    return {
      user,
      code: {
        label: verified.label,
        claimedAt: activatedAt,
      },
    };
  }
}
