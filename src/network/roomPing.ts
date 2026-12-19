import mqtt, { type MqttClient } from 'mqtt';
import { z } from 'zod';
import { DisplayNameSchema, RoomCodeSchema, RoomNameSchema } from '../engine/schemas';
import type { SavedRoom } from '../storage/savedRooms';
import {
  decryptRoomPayload,
  deriveRoomAesKey,
  deriveRoomTopic,
  encryptRoomPayload,
  generateClientId,
} from './crypto';

const PING_BROKER_URLS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const WakePingSchema = z.object({
  id: z.string().min(4).max(32),
  type: z.literal('WAKE_PING'),
  roomCode: RoomCodeSchema,
  roomName: RoomNameSchema.optional(),
  senderName: DisplayNameSchema,
  sentAt: z.number(),
});

export type RoomWakePing = z.infer<typeof WakePingSchema>;

/**
 * Broadcasts an AES-256-GCM encrypted "Let's Play Again!" wake-up ping to a saved room's
 * wake channel so friends with that saved room receive an instant live invite banner.
 */
export async function sendRoomWakePing(
  roomCode: string,
  passphrase: string,
  senderName: string,
  roomName?: string,
): Promise<void> {
  const [roomTopic, aesKey] = await Promise.all([
    deriveRoomTopic(roomCode, passphrase),
    deriveRoomAesKey(roomCode, passphrase),
  ]);
  const wakeTopic = `skyjojo/v3/${roomTopic}/wake`;
  const cleanRoomName = roomName?.trim();
  const payload: RoomWakePing = {
    id: generateClientId().slice(0, 14),
    type: 'WAKE_PING',
    roomCode: roomCode.trim().toUpperCase(),
    ...(cleanRoomName && RoomNameSchema.safeParse(cleanRoomName).success
      ? { roomName: cleanRoomName }
      : {}),
    senderName: senderName.trim(),
    sentAt: Date.now(),
  };
  const cipher = await encryptRoomPayload(aesKey, JSON.stringify(payload));

  await Promise.all(
    PING_BROKER_URLS.map(
      (url) =>
        new Promise<void>((resolve) => {
          const client = mqtt.connect(url, { clean: true, connectTimeout: 4000 });
          const timer = globalThis.setTimeout(() => {
            client.end(true);
            resolve();
          }, 4200);
          client.on('connect', () => {
            client.publish(wakeTopic, cipher, { qos: 1 }, () => {
              globalThis.clearTimeout(timer);
              globalThis.setTimeout(() => {
                client.end();
                resolve();
              }, 180);
            });
          });
          client.on('error', () => {
            globalThis.clearTimeout(timer);
            client.end(true);
            resolve();
          });
        }),
    ),
  );
}

/**
 * Passively listens for encrypted Play-Again wake pings across all of the user's Saved Rooms.
 */
export function subscribeToSavedRoomPings(
  rooms: readonly SavedRoom[],
  onPing: (ping: RoomWakePing, matchedRoom: SavedRoom) => void,
): () => void {
  if (rooms.length === 0) return () => {};

  let disposed = false;
  const clients: MqttClient[] = [];
  const seenIds = new Set<string>();
  const seenQueue: string[] = [];

  const rememberSeen = (id: string): boolean => {
    if (seenIds.has(id)) return false;
    seenIds.add(id);
    seenQueue.push(id);
    if (seenQueue.length > 300) {
      const oldest = seenQueue.shift();
      if (oldest) seenIds.delete(oldest);
    }
    return true;
  };

  void (async () => {
    let entries: Array<{ room: SavedRoom; wakeTopic: string; aesKey: CryptoKey }>;
    try {
      const settled = await Promise.allSettled(
        rooms.map(async (room) => {
          const [roomTopic, aesKey] = await Promise.all([
            deriveRoomTopic(room.roomCode, room.passphrase),
            deriveRoomAesKey(room.roomCode, room.passphrase),
          ]);
          return {
            room,
            wakeTopic: `skyjojo/v3/${roomTopic}/wake`,
            aesKey,
          };
        }),
      );
      entries = settled
        .filter(
          (r): r is PromiseFulfilledResult<{ room: SavedRoom; wakeTopic: string; aesKey: CryptoKey }> =>
            r.status === 'fulfilled',
        )
        .map((r) => r.value);
    } catch {
      return;
    }

    if (disposed || entries.length === 0) return;

    const topicMap = new Map(entries.map((e) => [e.wakeTopic, e]));

    for (const url of PING_BROKER_URLS) {
      const client = mqtt.connect(url, {
        clean: true,
        connectTimeout: 5000,
        reconnectPeriod: 5000,
      });
      clients.push(client);

      client.on('connect', () => {
        if (disposed) {
          client.end(true);
          return;
        }
        for (const e of entries) {
          client.subscribe(e.wakeTopic, { qos: 0 });
        }
      });

      client.on('message', (topic, buf) => {
        const entry = topicMap.get(topic);
        if (!entry || disposed) return;
        void (async () => {
          const plain = await decryptRoomPayload(entry.aesKey, buf.toString('utf8'));
          if (!plain || disposed) return;
          try {
            const parsed = WakePingSchema.safeParse(JSON.parse(plain));
            if (!parsed.success) return;
            if (!rememberSeen(parsed.data.id)) return;
            // Ignore our own pings if display name matches & sent within 5s
            if (
              parsed.data.senderName === entry.room.selfName &&
              Math.abs(Date.now() - parsed.data.sentAt) < 4000
            ) {
              return;
            }
            onPing(parsed.data, entry.room);
          } catch {
            // Ignore malformed wake packet
          }
        })();
      });

      client.on('error', () => {
        // Silent fallback
      });
    }
  })();

  return () => {
    disposed = true;
    for (const c of clients) {
      try {
        c.end(true);
      } catch {
        // Ignore
      }
    }
  };
}
