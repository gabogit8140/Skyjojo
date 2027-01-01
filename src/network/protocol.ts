import { z } from 'zod';
import type { RamiGameState } from '../engine/rami/types';
import { DisplayNameSchema, PlayerIntentSchema, RoomNameSchema } from '../engine/schemas';
import type { PlayerViewState } from '../engine/types';
import { RoomGameTypeSchema, type RoomGameType } from '../storage/savedRoomGames';

export const MAX_WIRE_PAYLOAD_BYTES = 160_000;

export const ReactionIdSchema = z.enum(['fire', 'devil', 'cry', 'gg', 'ice', 'bolt']);
export type ReactionId = z.infer<typeof ReactionIdSchema>;

export const ChatTextSchema = z
  .string()
  .trim()
  .min(1, 'Message cannot be empty')
  .max(160, 'Message must be 160 characters or fewer')
  .refine((val) => !/[\u0000-\u001F\u007F]/.test(val), 'Invalid control characters');

export const VoiceDataUrlSchema = z
  .string()
  .min(32)
  .max(140_000)
  .regex(
    /^data:audio\/[a-zA-Z0-9.+-]+(?:;[^,]*)?;base64,[A-Za-z0-9+/=\s]+$/,
    'Invalid encoded audio clip',
  );

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  audioDataUrl?: string;
  durationMs?: number;
  reactionId?: ReactionId;
}

export interface ReactionBroadcast {
  id: string;
  senderId: string;
  senderName: string;
  reactionId: ReactionId;
}

export const RamiIntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('DRAW_DECK') }),
  z.object({ type: z.literal('DRAW_DISCARD') }),
  z.object({ type: z.literal('STAGE_MELD'), cardIds: z.array(z.string().min(1).max(64)).min(3).max(15) }),
  z.object({ type: z.literal('UNSTAGE_MELD'), meldId: z.string().min(1).max(64) }),
  z.object({ type: z.literal('CANCEL_STAGED') }),
  z.object({ type: z.literal('CONFIRM_OPENING') }),
  z.object({
    type: z.literal('EXTEND_MELD'),
    meldId: z.string().min(1).max(64),
    cardId: z.string().min(1).max(64),
  }),
  z.object({
    type: z.literal('SWAP_JOKER'),
    meldId: z.string().min(1).max(64),
    cardId: z.string().min(1).max(64),
  }),
  z.object({ type: z.literal('DISCARD'), cardId: z.string().min(1).max(64) }),
  z.object({ type: z.literal('START_NEXT_ROUND') }),
  z.object({ type: z.literal('REMATCH') }),
]);

export const ClientToHostMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('JOIN_REQUEST'),
    displayName: DisplayNameSchema,
    clientId: z.string().min(8).max(64),
  }),
  z.object({
    type: z.literal('PLAYER_INTENT'),
    intent: PlayerIntentSchema,
  }),
  z.object({
    type: z.literal('RAMI_INTENT'),
    intent: RamiIntentSchema,
  }),
  z.object({
    type: z.literal('CHAT_SEND'),
    text: ChatTextSchema,
  }),
  z.object({
    type: z.literal('REACTION_SEND'),
    reactionId: ReactionIdSchema,
  }),
  z.object({
    type: z.literal('VOICE_SEND'),
    audioDataUrl: VoiceDataUrlSchema,
    durationMs: z.number().int().min(150).max(8000),
  }),
  z.object({
    type: z.literal('ROOM_NAME_SEND'),
    roomName: RoomNameSchema,
  }),
  z.object({
    type: z.literal('START_GAME_REQUEST'),
  }),
  z.object({
    type: z.literal('GAME_SWITCH_REQUEST'),
    gameType: RoomGameTypeSchema,
  }),
]);

export type ClientToHostMessage = z.infer<typeof ClientToHostMessageSchema>;

export type HostToClientMessage =
  | { type: 'JOIN_PENDING'; hostName: string; roomName?: string }
  | { type: 'JOIN_APPROVED'; playerId: string; roomLocked: boolean; roomName?: string }
  | { type: 'JOIN_REJECTED'; reason: string }
  | { type: 'KICKED'; reason: string }
  | { type: 'STATE_SYNC'; view: PlayerViewState }
  | { type: 'CHAT_BROADCAST'; message: ChatMessage }
  | { type: 'REACTION_BROADCAST'; reaction: ReactionBroadcast }
  | { type: 'ROOM_NAME_BROADCAST'; roomName: string }
  | { type: 'GAME_SWITCH_BROADCAST'; gameType: RoomGameType }
  | { type: 'RAMI_STATE_SYNC'; state: RamiGameState }
  | { type: 'ERROR_NOTICE'; message: string };

const ChatMessageSchema = z.object({
  id: z.string().min(1).max(64),
  senderId: z.string().min(1).max(64),
  senderName: z.string().min(1).max(40),
  text: z.string().max(240),
  timestamp: z.number(),
  audioDataUrl: VoiceDataUrlSchema.optional(),
  durationMs: z.number().int().min(150).max(8000).optional(),
  reactionId: ReactionIdSchema.optional(),
});

const ReactionBroadcastSchema = z.object({
  id: z.string().min(1).max(64),
  senderId: z.string().min(1).max(64),
  senderName: z.string().min(1).max(40),
  reactionId: ReactionIdSchema,
});

export const HostToClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('JOIN_PENDING'),
    hostName: z.string().min(1).max(40),
    roomName: RoomNameSchema.optional(),
  }),
  z.object({
    type: z.literal('JOIN_APPROVED'),
    playerId: z.string().min(1).max(64),
    roomLocked: z.boolean(),
    roomName: RoomNameSchema.optional(),
  }),
  z.object({
    type: z.literal('JOIN_REJECTED'),
    reason: z.string().max(200),
  }),
  z.object({
    type: z.literal('KICKED'),
    reason: z.string().max(200),
  }),
  z.object({
    type: z.literal('STATE_SYNC'),
    view: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal('CHAT_BROADCAST'),
    message: ChatMessageSchema,
  }),
  z.object({
    type: z.literal('REACTION_BROADCAST'),
    reaction: ReactionBroadcastSchema,
  }),
  z.object({
    type: z.literal('ROOM_NAME_BROADCAST'),
    roomName: RoomNameSchema,
  }),
  z.object({
    type: z.literal('GAME_SWITCH_BROADCAST'),
    gameType: RoomGameTypeSchema,
  }),
  z.object({
    type: z.literal('RAMI_STATE_SYNC'),
    state: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal('ERROR_NOTICE'),
    message: z.string().max(240),
  }),
]);

export function parseHostMessage(raw: unknown): HostToClientMessage | null {
  try {
    const serialized = typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (!serialized || serialized.length > MAX_WIRE_PAYLOAD_BYTES) {
      return null;
    }
    const parsedJson: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const result = HostToClientMessageSchema.safeParse(parsedJson);
    if (!result.success) return null;
    if (result.data.type === 'STATE_SYNC') {
      const v = result.data.view;
      if (
        typeof v.phase !== 'string' ||
        typeof v.viewerId !== 'string' ||
        !Array.isArray(v.players)
      ) {
        return null;
      }
    }
    if (result.data.type === 'RAMI_STATE_SYNC') {
      const s = result.data.state;
      if (
        typeof s.phase !== 'string' ||
        typeof s.currentPlayerIndex !== 'number' ||
        !Array.isArray(s.players)
      ) {
        return null;
      }
    }
    return result.data as HostToClientMessage;
  } catch {
    return null;
  }
}

export function parseClientMessage(raw: unknown): ClientToHostMessage | null {
  try {
    const serialized = typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (!serialized || serialized.length > MAX_WIRE_PAYLOAD_BYTES) {
      return null;
    }
    const parsedJson: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const result = ClientToHostMessageSchema.safeParse(parsedJson);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
