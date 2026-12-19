import { z } from 'zod';
import { PassphraseSchema, RoomCodeSchema, RuleConfigSchema } from '../engine/schemas';
import type { GameState } from '../engine/types';

const STORAGE_KEY = 'skyjojo-saved-match-v1';

const CardSchema = z.object({
  id: z.string(),
  value: z.number(),
  action: z.enum(['wildcard', 'swap', 'peek', 'freeze']).nullable(),
  faceUp: z.boolean(),
});

const SavedMatchSchema = z.object({
  version: z.literal(1),
  savedAt: z.number(),
  mode: z.enum(['online-host', 'local']),
  roomCode: RoomCodeSchema.or(z.literal('')),
  passphrase: PassphraseSchema.or(z.literal('')),
  hostName: z.string().min(1).max(20),
  selfPlayerId: z.string().min(1).max(64),
  gameState: z.object({
    phase: z.enum(['LOBBY', 'INITIAL_FLIP', 'PLAYING', 'ROUND_END', 'GAME_END']),
    roundNumber: z.number().int().min(0),
    rules: RuleConfigSchema,
    players: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        isHost: z.boolean(),
        isBot: z.boolean().optional(),
        grid: z.array(CardSchema.nullable()),
        frozenColumns: z.array(z.number().int()),
        roundScores: z.array(z.number()),
        totalScore: z.number(),
        initialFlipsDone: z.number().int(),
        connected: z.boolean(),
      }),
    ),
    currentPlayerIndex: z.number().int().min(0),
    turnStep: z.enum([
      'DRAW',
      'DECIDE_DRAWN',
      'FLIP_AFTER_DISCARD',
      'RESOLVE_SWAP_OWN',
      'RESOLVE_SWAP_TARGET',
      'RESOLVE_PEEK',
      'RESOLVE_FREEZE',
    ]),
    deck: z.array(CardSchema),
    discardPile: z.array(CardSchema),
    drawnCard: CardSchema.nullable(),
    drawnFrom: z.enum(['deck', 'discard']).nullable(),
    endingPlayerId: z.string().nullable(),
    finalTurnsTaken: z.array(z.string()),
    pendingSwapOwnIndex: z.number().int().nullable(),
    activePeek: z
      .object({
        playerId: z.string(),
        indices: z.array(z.number().int()),
        remaining: z.number().int(),
      })
      .nullable(),
    lastEvent: z.string(),
    lastRoundSummary: z
      .object({
        roundNumber: z.number().int(),
        endingPlayerId: z.string(),
        doubledPlayerId: z.string().nullable(),
        shieldedPlayerId: z.string().nullable(),
        scores: z.record(
          z.string(),
          z.object({ raw: z.number(), final: z.number(), total: z.number() }),
        ),
      })
      .nullable(),
    winnerId: z.string().nullable(),
    turnStartedAt: z.number(),
  }),
}).superRefine((val, ctx) => {
  if (val.mode === 'online-host' && (!val.roomCode || !val.passphrase)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Online saved match requires roomCode and passphrase',
    });
  }
  const { phase, players, currentPlayerIndex } = val.gameState;
  if (phase !== 'LOBBY' && players.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Active saved match must contain players',
    });
  }
  if (phase === 'PLAYING' && currentPlayerIndex >= players.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'currentPlayerIndex out of bounds',
    });
  }
});

export interface SavedMatch {
  version: 1;
  savedAt: number;
  mode: 'online-host' | 'local';
  roomCode: string;
  passphrase: string;
  hostName: string;
  selfPlayerId: string;
  gameState: GameState;
}

export function saveMatchSnapshot(snapshot: Omit<SavedMatch, 'version' | 'savedAt'>): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: SavedMatch = {
      version: 1,
      savedAt: Date.now(),
      ...snapshot,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-mode storage errors
  }
}

export function loadSavedMatch(): SavedMatch | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsedJson: unknown = JSON.parse(raw);
    const validated = SavedMatchSchema.safeParse(parsedJson);
    if (!validated.success) return null;
    return validated.data as SavedMatch;
  } catch {
    return null;
  }
}

export function clearSavedMatch(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
