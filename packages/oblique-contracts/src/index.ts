import { z } from 'zod';

export const RoomPrivacySchema = z.enum(['private', 'invite_only', 'public']);
export const RoomStatusSchema = z.enum(['draft', 'live', 'scheduled', 'paused']);
export const MessageKindSchema = z.enum(['collaborator', 'audience', 'system']);
export const ParticipantRoleSchema = z.enum(['host', 'collaborator', 'audience']);
export const ParticipationModeSchema = z.enum(['off', 'suggestions']);
export const SuggestionStatusSchema = z.enum(['pending', 'applied', 'dismissed']);
export const ViewerModeSchema = z.enum(['creator', 'audience', 'public']);
export const InviteRoleSchema = z.enum(['audience']);
export const AuthModeSchema = z.enum(['preview', 'cognito']);
export const AuthProviderSchema = z.enum(['preview', 'cognito', 'google']);
export const CreatorActivationStatusSchema = z.enum(['pending', 'active']);

export const RoomSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  privacy: RoomPrivacySchema,
  status: RoomStatusSchema,
  mood: z.string(),
  scenePrompt: z.string(),
  musicPrompt: z.string(),
  accentColor: z.string(),
  heroImageUrl: z.string().url(),
  presenceCount: z.number().int().nonnegative(),
  isStreaming: z.boolean(),
});

export const ParticipantSchema = z.object({
  id: z.string(),
  name: z.string(),
  initials: z.string(),
  role: ParticipantRoleSchema,
});

export const DriftRuntimeModeSchema = z.enum(['api_only', 'full_runtime']);

export const DriftStateSchema = z.object({
  status: z.enum(['idle', 'ready', 'morphing', 'degraded']),
  runtimeMode: DriftRuntimeModeSchema.default('api_only'),
  lastEvent: z.string(),
  lastOutcome: z.enum(['none', 'accepted', 'degraded', 'failed']).default('none'),
});

export const RoomHudSchema = z.object({
  intensity: z.number().min(0).max(100),
  driftStatus: z.enum(['idle', 'ready', 'morphing', 'degraded']),
  transportState: z.enum(['playing', 'paused']),
  lastMorphAt: z.string(),
  cps: z.number().positive(),
  sceneVariant: z.string(),
});

export const RoomMessageSchema = z.object({
  id: z.string(),
  author: z.string(),
  kind: MessageKindSchema,
  text: z.string(),
  createdAt: z.string(),
});

export const PromptHistoryItemSchema = z.object({
  id: z.string(),
  kind: z.enum(['scene', 'music', 'combined']),
  prompt: z.string(),
  createdAt: z.string(),
  author: z.string(),
});

export const SceneStateSchema = z.object({
  backdropImageUrl: z.string().url(),
  backdropPrompt: z.string(),
  animationMode: z.enum(['parallax', 'haze', 'shimmer', 'still']),
  accentColor: z.string(),
  provider: z.enum(['seeded', 'openai', 'gemini']),
});

export const MusicStateSchema = z.object({
  statusLine: z.string(),
  currentPrompt: z.string(),
  cps: z.number().positive(),
  intensityLabel: z.string(),
});

export const StreamTargetSchema = z.object({
  id: z.string(),
  platform: z.enum(['youtube', 'twitch', 'none']),
  status: z.enum(['idle', 'armed', 'live']),
  label: z.string(),
});

export const RoomSuggestionSchema = z.object({
  id: z.string(),
  author: z.string(),
  text: z.string(),
  status: SuggestionStatusSchema,
  createdAt: z.string(),
  appliedAt: z.string().nullable().default(null),
  dismissedAt: z.string().nullable().default(null),
});

export const RoomStarterSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  scenePrompt: z.string(),
  musicPrompt: z.string(),
  privacy: RoomPrivacySchema,
  participationMode: ParticipationModeSchema,
  accentColor: z.string(),
  previewImageUrl: z.string().url(),
  tagline: z.string(),
});

export const InviteDescriptorSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  roomSlug: z.string(),
  inviteUrl: z.string().url(),
  inviteToken: z.string(),
  inviteeLabel: z.string(),
  role: InviteRoleSchema,
  expiresAt: z.string().nullable(),
});

export const ViewerDescriptorSchema = z.object({
  mode: ViewerModeSchema,
  actorId: z.string(),
  actorName: z.string(),
  canEvolve: z.boolean(),
  canManageParticipation: z.boolean(),
  canInvite: z.boolean(),
  canSuggest: z.boolean(),
  inviteId: z.string().nullable().default(null),
  inviteLabel: z.string().nullable().default(null),
});

export const CreatorProfileSchema = z.object({
  id: z.string(),
  subject: z.string(),
  email: z.string().email(),
  name: z.string(),
  initials: z.string(),
  authProvider: AuthProviderSchema,
  activationStatus: CreatorActivationStatusSchema,
  activatedAt: z.string().nullable().default(null),
});

export const SessionDescriptorSchema = z.object({
  token: z.string(),
  role: z.literal('creator'),
  authMode: AuthModeSchema,
  label: z.string().min(1),
  issuedAt: z.string(),
  expiresAt: z.string().nullable().default(null),
});

export const RoomDetailSchema = z.object({
  summary: RoomSummarySchema,
  hud: RoomHudSchema,
  promptHistory: z.array(PromptHistoryItemSchema),
  messages: z.array(RoomMessageSchema),
  participants: z.array(ParticipantSchema),
  sceneState: SceneStateSchema,
  musicState: MusicStateSchema,
  streamTargets: z.array(StreamTargetSchema),
  participationMode: ParticipationModeSchema,
  suggestions: z.array(RoomSuggestionSchema),
  driftState: DriftStateSchema,
});

export const RoomDetailResponseSchema = z.object({
  room: RoomDetailSchema,
  viewer: ViewerDescriptorSchema,
});

export const CreateRoomInputSchema = z.object({
  starterId: z.string().min(1).optional(),
  name: z.string().min(1),
  scenePrompt: z.string().min(1),
  musicPrompt: z.string().min(1),
  privacy: RoomPrivacySchema,
  participationMode: ParticipationModeSchema.default('off'),
});

export const EvolveRoomInputSchema = z.object({
  prompt: z.string().min(1),
});

export const SendRoomMessageInputSchema = z.object({
  author: z.string().min(1),
  kind: MessageKindSchema.default('collaborator'),
  text: z.string().min(1).max(600),
});

export const InviteRoomInputSchema = z.object({
  invitedBy: z.string().min(1),
  inviteeLabel: z.string().min(1),
});

export const SetParticipationModeInputSchema = z.object({
  mode: ParticipationModeSchema,
});

export const CreateSuggestionInputSchema = z.object({
  author: z.string().min(1),
  text: z.string().min(1).max(400),
});

export const DemoLoginResponseSchema = z.object({
  user: CreatorProfileSchema.pick({
    id: true,
    name: true,
    initials: true,
  }),
  session: SessionDescriptorSchema.extend({
    authMode: z.literal('preview'),
  }),
});

export const VerifyRegistrationCodeInputSchema = z.object({
  code: z.string().trim().min(6).max(64),
});

export const VerifyRegistrationCodeResponseSchema = z.object({
  valid: z.boolean(),
  label: z.string().nullable().default(null),
});

export const ActivateCreatorAccessInputSchema = z.object({
  code: z.string().trim().min(6).max(64),
});

export const CurrentSessionResponseSchema = z.object({
  user: CreatorProfileSchema,
  session: SessionDescriptorSchema,
});

export const ActivateCreatorAccessResponseSchema = CurrentSessionResponseSchema.extend({
  registrationCode: z.object({
    label: z.string().nullable().default(null),
    claimedAt: z.string(),
  }),
});

export const RoomListResponseSchema = z.object({
  rooms: z.array(RoomSummarySchema),
  starters: z.array(RoomStarterSchema),
});

export const RoomInviteResponseSchema = z.object({
  invite: InviteDescriptorSchema,
});

export type RoomSummary = z.infer<typeof RoomSummarySchema>;
export type RoomDetail = z.infer<typeof RoomDetailSchema>;
export type RoomStarter = z.infer<typeof RoomStarterSchema>;
export type RoomSuggestion = z.infer<typeof RoomSuggestionSchema>;
export type RoomMessage = z.infer<typeof RoomMessageSchema>;
export type CreateRoomInput = z.infer<typeof CreateRoomInputSchema>;
export type EvolveRoomInput = z.infer<typeof EvolveRoomInputSchema>;
export type SendRoomMessageInput = z.infer<typeof SendRoomMessageInputSchema>;
export type InviteRoomInput = z.infer<typeof InviteRoomInputSchema>;
export type ViewerDescriptor = z.infer<typeof ViewerDescriptorSchema>;
export type InviteDescriptor = z.infer<typeof InviteDescriptorSchema>;
export type SetParticipationModeInput = z.infer<typeof SetParticipationModeInputSchema>;
export type CreateSuggestionInput = z.infer<typeof CreateSuggestionInputSchema>;
export type ParticipantRole = z.infer<typeof ParticipantRoleSchema>;
export type CreatorProfile = z.infer<typeof CreatorProfileSchema>;
export type SessionDescriptor = z.infer<typeof SessionDescriptorSchema>;
export type VerifyRegistrationCodeInput = z.infer<typeof VerifyRegistrationCodeInputSchema>;
export type ActivateCreatorAccessInput = z.infer<typeof ActivateCreatorAccessInputSchema>;
