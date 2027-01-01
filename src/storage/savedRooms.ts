import { z } from 'zod';
import {
  DisplayNameSchema,
  PassphraseSchema,
  RoomCodeSchema,
  RoomNameSchema,
} from '../engine/schemas';

const STORAGE_KEY = 'skyjojo_saved_rooms_v1';
const MAX_SAVED_ROOMS = 8;

export const SavedRoomMemberSchema = z.object({
  clientId: z.string().min(4).max(64),
  displayName: DisplayNameSchema,
});

export const SavedRoomSchema = z.object({
  roomCode: RoomCodeSchema,
  passphrase: PassphraseSchema,
  roomName: RoomNameSchema.optional(),
  role: z.enum(['host', 'guest']),
  selfName: DisplayNameSchema,
  memberNames: z.array(DisplayNameSchema).max(8),
  memberIds: z.array(SavedRoomMemberSchema).max(8).optional(),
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

  const memberIdMap = new Map<string, { clientId: string; displayName: string }>();
  for (const m of existing?.memberIds ?? []) {
    memberIdMap.set(m.clientId, m);
  }
  for (const m of entry.memberIds ?? []) {
    memberIdMap.set(m.clientId, m);
  }
  const mergedMemberIds = Array.from(memberIdMap.values()).slice(0, 8);

  const trimmedName = entry.roomName?.trim();
  const validIncomingName = trimmedName ? RoomNameSchema.safeParse(trimmedName) : null;
  const resolvedName = validIncomingName?.success ? validIncomingName.data : existing?.roomName;

  const updated: SavedRoom = {
    roomCode: normalizedCode,
    passphrase: entry.passphrase.trim(),
    ...(resolvedName ? { roomName: resolvedName } : {}),
    role: entry.role,
    selfName: entry.selfName,
    memberNames: mergedMembers,
    ...(mergedMemberIds.length > 0 ? { memberIds: mergedMemberIds } : {}),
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

export function renameSavedRoom(roomCode: string, newRoomName: string): SavedRoom[] {
  const current = loadSavedRooms();
  const normalizedCode = roomCode.trim().toUpperCase();
  const nameValidation = RoomNameSchema.safeParse(newRoomName);
  if (!nameValidation.success) return current;

  const nextList = current.map((r) =>
    r.roomCode === normalizedCode
      ? { ...r, roomName: nameValidation.data, updatedAt: Date.now() }
      : r,
  );
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // Ignore storage errors
  }
  return nextList;
}

export function removeMemberFromSavedRoom(
  roomCode: string,
  displayName: string,
): SavedRoom[] {
  const current = loadSavedRooms();
  const normalizedCode = roomCode.trim().toUpperCase();
  const target = displayName.trim().toLowerCase();
  const nextList = current.map((r) =>
    r.roomCode === normalizedCode
      ? {
          ...r,
          memberNames: r.memberNames.filter((n) => n.trim().toLowerCase() !== target),
          ...(r.memberIds
            ? {
                memberIds: r.memberIds.filter(
                  (m) => m.displayName.trim().toLowerCase() !== target,
                ),
              }
            : {}),
          updatedAt: Date.now(),
        }
      : r,
  );
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // Ignore storage errors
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
