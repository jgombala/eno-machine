import { z } from 'zod';

export const RoomPrivacySchema = z.enum(['private', 'invite_only', 'public']);
export const RoomStatusSchema = z.enum(['draft', 'live', 'scheduled', 'paused']);
export const MessageKindSchema = z.enum(['collaborator', 'audience', 'system']);
export const ParticipantRoleSchema = z.enum(['host', 'collaborator', 'audience']);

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

export const RoomDetailSchema = z.object({
  summary: RoomSummarySchema,
  hud: RoomHudSchema,
  promptHistory: z.array(PromptHistoryItemSchema),
  messages: z.array(RoomMessageSchema),
  participants: z.array(ParticipantSchema),
  sceneState: SceneStateSchema,
  musicState: MusicStateSchema,
  streamTargets: z.array(StreamTargetSchema),
});

export const CreateRoomInputSchema = z.object({
  name: z.string().min(1),
  scenePrompt: z.string().min(1),
  musicPrompt: z.string().min(1),
  privacy: RoomPrivacySchema,
});

export const EvolveRoomInputSchema = z.object({
  prompt: z.string().min(1),
});

export const SendRoomMessageInputSchema = z.object({
  author: z.string().min(1),
  kind: MessageKindSchema.default('collaborator'),
  text: z.string().min(1),
});

export const InviteRoomInputSchema = z.object({
  invitedBy: z.string().min(1),
  inviteeLabel: z.string().min(1),
});

export type RoomSummary = z.infer<typeof RoomSummarySchema>;
export type RoomDetail = z.infer<typeof RoomDetailSchema>;
export type CreateRoomInput = z.infer<typeof CreateRoomInputSchema>;
export type EvolveRoomInput = z.infer<typeof EvolveRoomInputSchema>;
export type SendRoomMessageInput = z.infer<typeof SendRoomMessageInputSchema>;
export type InviteRoomInput = z.infer<typeof InviteRoomInputSchema>;
