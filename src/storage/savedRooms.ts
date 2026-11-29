import { z } from 'zod';
import { DisplayNameSchema, PassphraseSchema, RoomCodeSchema } from '../engine/schemas';

const STORAGE_KEY = 'skyjojo_saved_rooms_v1';
const MAX_SAVED_ROOMS = 8;

export const SavedRoomSchema = z.object({
  roomCode: RoomCodeSchema,
  passphrase: PassphraseSchema,
  role: z.enum(['host', 'guest']),
  selfName: DisplayNameSchema,
  memberNames: z.array(DisplayNameSchema).max(8),
  updatedAt: z.number().int().nonnegative(),
});

const SavedRoomsListSchema = z.array(SavedRoomSchema).max(MAX_SAVED_ROOMS);

export type SavedRoom = z.infer<typeof SavedRoomSchema>;

export function loadSavedRooms(): SavedRoom[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = SavedRoomsListSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function upsertSavedRoom(entry: Omit<SavedRoom, 'updatedAt'>): SavedRoom[] {
  const current = loadSavedRooms();
  const normalizedCode = entry.roomCode.trim().toUpperCase();
  const existing = current.find((r) => r.roomCode === normalizedCode);

  const mergedMembers = Array.from(
    new Set([...(existing?.memberNames ?? []), ...entry.memberNames]),
  ).slice(0, 8);

  const updated: SavedRoom = {
    roomCode: normalizedCode,
    passphrase: entry.passphrase.trim(),
    role: entry.role,
    selfName: entry.selfName,
    memberNames: mergedMembers,
    updatedAt: Date.now(),
  };

  const validation = SavedRoomSchema.safeParse(updated);
  if (!validation.success) return current;

  const nextList = [
    validation.data,
    ...current.filter((r) => r.roomCode !== normalizedCode),
  ].slice(0, MAX_SAVED_ROOMS);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // Ignore storage quota errors
  }
  return nextList;
}

export function removeSavedRoom(roomCode: string): SavedRoom[] {
  const normalizedCode = roomCode.trim().toUpperCase();
  const nextList = loadSavedRooms().filter((r) => r.roomCode !== normalizedCode);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // Ignore storage errors
  }
  return nextList;
}
