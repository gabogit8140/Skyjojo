import { z } from 'zod';

const SAFE_NAME_REGEX = /^[\p{L}\p{N}\s._'-]+$/u;
const ROOM_CODE_REGEX = /^[A-Z0-9]{4,12}$/;

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(1, 'Name is required')
  .max(20, 'Name must be 20 characters or fewer')
  .refine((val) => !/[<>]/.test(val), 'Invalid characters in name')
  .refine((val) => SAFE_NAME_REGEX.test(val), 'Use letters, numbers, spaces, or . _ -');

export const RoomNameSchema = z
  .string()
  .trim()
  .min(1, 'Room name is required')
  .max(32, 'Room name must be 32 characters or fewer')
  .refine((val) => !/[<>]/.test(val), 'Invalid characters in room name')
  .refine((val) => !/[\u0000-\u001F\u007F]/.test(val), 'Invalid control characters');

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(ROOM_CODE_REGEX, 'Room code must be 4–12 letters or digits');

export const PassphraseSchema = z
  .string()
  .trim()
  .min(4, 'Passphrase must be at least 4 characters')
  .max(64, 'Passphrase must be 64 characters or fewer')
  .refine((val) => !/[\u0000-\u001F\u007F]/.test(val), 'Invalid control characters');

export const RuleConfigSchema = z.object({
  blitzMode: z.boolean().default(false),
  specialCards: z.boolean(),
  rowClear: z.boolean(),
  noDoublePenalty: z.boolean(),
  turnTimerSeconds: z.union([z.literal(0), z.literal(15), z.literal(30), z.literal(45)]),
  targetScore: z.union([z.literal(50), z.literal(100), z.literal(150)]),
});

const GridIndexSchema = z.number().int().min(0).max(11);
const ColumnIndexSchema = z.number().int().min(0).max(3);
const PlayerIdSchema = z.string().min(1).max(64);

export const PlayerIntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('FLIP_INITIAL'), index: GridIndexSchema }),
  z.object({ type: z.literal('DRAW_DECK') }),
  z.object({ type: z.literal('DRAW_DISCARD') }),
  z.object({ type: z.literal('PLACE_DRAWN'), index: GridIndexSchema }),
  z.object({ type: z.literal('DISCARD_DRAWN') }),
  z.object({ type: z.literal('FLIP_CARD'), index: GridIndexSchema }),
  z.object({ type: z.literal('SELECT_SWAP_OWN'), index: GridIndexSchema }),
  z.object({
    type: z.literal('SELECT_SWAP_TARGET'),
    targetPlayerId: PlayerIdSchema,
    targetIndex: GridIndexSchema,
  }),
  z.object({ type: z.literal('PEEK_CARD'), index: GridIndexSchema }),
  z.object({ type: z.literal('FINISH_PEEK') }),
  z.object({ type: z.literal('FREEZE_COLUMN'), col: ColumnIndexSchema }),
  z.object({ type: z.literal('SKIP_ACTION') }),
  z.object({ type: z.literal('START_NEXT_ROUND') }),
  z.object({ type: z.literal('REMATCH') }),
]);

export function sanitizeDisplayName(raw: string): string | null {
  const parsed = DisplayNameSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
