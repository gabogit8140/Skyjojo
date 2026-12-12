import { z } from 'zod';
import { DisplayNameSchema, PlayerIntentSchema, RoomNameSchema } from '../engine/schemas';
import type { PlayerViewState } from '../engine/types';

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
  | { type: 'ERROR_NOTICE'; message: string };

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
