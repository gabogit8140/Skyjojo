import { z } from 'zod';
import { RoomCodeSchema } from '../engine/schemas';

export const RoomGameTypeSchema = z.enum(['skyjo', 'flip7', 'rami']);
export type RoomGameType = z.infer<typeof RoomGameTypeSchema>;

const STORAGE_KEY = 'skyjojo_room_games_v1';
const MAX_ROOMS = 12;

const SavedSlotSchema = z.object({
  gameType: RoomGameTypeSchema,
  savedAt: z.number().int().nonnegative(),
  roundNumber: z.number().int().min(0).optional(),
  state: z.unknown(),
});

const RoomBucketSchema = z.object({
  roomCode: RoomCodeSchema,
  activeGame: RoomGameTypeSchema,
  updatedAt: z.number().int().nonnegative(),
  games: z.object({
    skyjo: SavedSlotSchema.optional(),
    flip7: SavedSlotSchema.optional(),
    rami: SavedSlotSchema.optional(),
  }),
});

const AllRoomGamesSchema = z.record(z.string(), RoomBucketSchema);

export type SavedRoomGameSlot = z.infer<typeof SavedSlotSchema>;
export type RoomGamesBucket = z.infer<typeof RoomBucketSchema>;

function readAll(): Record<string, RoomGamesBucket> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = AllRoomGamesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, RoomGamesBucket>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(all)
      .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_ROOMS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function normalizeCode(roomCode: string): string | null {
  const parsed = RoomCodeSchema.safeParse(roomCode.trim().toUpperCase());
  return parsed.success ? parsed.data : null;
}

export function loadRoomGames(roomCode: string): RoomGamesBucket | null {
  const code = normalizeCode(roomCode);
  if (!code) return null;
  const all = readAll();
  return all[code] ?? null;
}

export function listSavedGameTypesForRoom(roomCode: string): RoomGameType[] {
  const bucket = loadRoomGames(roomCode);
  if (!bucket) return [];
  const result: RoomGameType[] = [];
  if (bucket.games.skyjo) result.push('skyjo');
  if (bucket.games.flip7) result.push('flip7');
  if (bucket.games.rami) result.push('rami');
  return result;
}

export function setRoomActiveGame(roomCode: string, activeGame: RoomGameType): void {
  const code = normalizeCode(roomCode);
  if (!code) return;
  const all = readAll();
  const existing = all[code];
  all[code] = {
    roomCode: code,
    activeGame,
    updatedAt: Date.now(),
    games: existing?.games ?? {},
  };
  writeAll(all);
}

export function saveRoomGameSnapshot(
  roomCode: string,
  gameType: RoomGameType,
  state: unknown,
  roundNumber?: number,
): RoomGameType[] {
  const code = normalizeCode(roomCode);
  if (!code) return [];
  const all = readAll();
  const existing = all[code];
  const slot: SavedRoomGameSlot = {
    gameType,
    savedAt: Date.now(),
    ...(typeof roundNumber === 'number' ? { roundNumber } : {}),
    state,
  };
  const nextBucket: RoomGamesBucket = {
    roomCode: code,
    activeGame: existing?.activeGame ?? gameType,
    updatedAt: Date.now(),
    games: {
      ...(existing?.games ?? {}),
      [gameType]: slot,
    },
  };
  all[code] = nextBucket;
  writeAll(all);
  return listSavedGameTypesForRoom(code);
}

export function loadRoomGameSnapshot<T>(roomCode: string, gameType: RoomGameType): T | null {
  const bucket = loadRoomGames(roomCode);
  const slot = bucket?.games[gameType];
  if (!slot || slot.state === undefined || slot.state === null) return null;
  return slot.state as T;
}

export function clearRoomGameSnapshot(roomCode: string, gameType: RoomGameType): RoomGameType[] {
  const code = normalizeCode(roomCode);
  if (!code) return [];
  const all = readAll();
  const existing = all[code];
  if (!existing) return [];
  const nextGames = { ...existing.games };
  delete nextGames[gameType];
  all[code] = {
    ...existing,
    updatedAt: Date.now(),
    games: nextGames,
  };
  writeAll(all);
  return listSavedGameTypesForRoom(code);
}
