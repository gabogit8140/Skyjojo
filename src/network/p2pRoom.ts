import { joinRoom } from 'trystero/torrent';
import type { Room } from 'trystero';
import { deriveRoomTopic } from './crypto';
import {
  parseClientMessage,
  type ClientToHostMessage,
  type HostToClientMessage,
} from './protocol';

const APP_ID = 'skyjojo-p2p-v1';

export interface P2PConnectionCallbacks {
  onPeerJoin?: (peerId: string) => void;
  onPeerLeave?: (peerId: string) => void;
  onPeerStream?: (peerId: string, stream: MediaStream) => void;
  onClientMessage?: (peerId: string, msg: ClientToHostMessage) => void;
  onHostMessage?: (peerId: string, msg: HostToClientMessage) => void;
}

export interface P2PRoomHandle {
  roomTopic: string;
  sendToHost: (msg: ClientToHostMessage) => void;
  sendToPeer: (peerId: string, msg: HostToClientMessage) => void;
  broadcastFromHost: (msg: HostToClientMessage) => void;
  addAudioStream: (stream: MediaStream) => void;
  removeAudioStream: (stream: MediaStream) => void;
  leave: () => void;
}

/**
 * Opens an encrypted WebRTC P2P room using Trystero (zero API keys, zero tokens).
 * Signaling topic is SHA-256 derived; payloads are AES-GCM encrypted with the room passphrase.
 */
export async function connectP2PRoom(
  roomCode: string,
  passphrase: string,
  callbacks: P2PConnectionCallbacks,
): Promise<P2PRoomHandle> {
  const roomTopic = await deriveRoomTopic(roomCode, passphrase);
  const room: Room = joinRoom(
    {
      appId: APP_ID,
      password: passphrase.trim(),
    },
    roomTopic,
  );

  const [sendClientRaw, getClientRaw] = room.makeAction<string>('c2h');
  const [sendHostRaw, getHostRaw] = room.makeAction<string>('h2c');

  room.onPeerJoin((peerId) => {
    callbacks.onPeerJoin?.(peerId);
  });

  room.onPeerLeave((peerId) => {
    callbacks.onPeerLeave?.(peerId);
  });

  room.onPeerStream((stream, peerId) => {
    callbacks.onPeerStream?.(peerId, stream);
  });

  getClientRaw((raw, peerId) => {
    const parsed = parseClientMessage(raw);
    if (!parsed) return;
    callbacks.onClientMessage?.(peerId, parsed);
  });

  getHostRaw((raw, peerId) => {
    try {
      const parsed = JSON.parse(raw) as HostToClientMessage;
      if (parsed && typeof parsed === 'object' && 'type' in parsed) {
        callbacks.onHostMessage?.(peerId, parsed);
      }
    } catch {
      // Ignore malformed host payload
    }
  });

  return {
    roomTopic,
    sendToHost: (msg) => {
      void sendClientRaw(JSON.stringify(msg));
    },
    sendToPeer: (peerId, msg) => {
      void sendHostRaw(JSON.stringify(msg), peerId);
    },
    broadcastFromHost: (msg) => {
      void sendHostRaw(JSON.stringify(msg));
    },
    addAudioStream: (stream) => {
      room.addStream(stream);
    },
    removeAudioStream: (stream) => {
      room.removeStream(stream);
    },
    leave: () => {
      room.leave();
    },
  };
}
