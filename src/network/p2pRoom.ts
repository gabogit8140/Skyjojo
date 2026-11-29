import { joinRoom } from 'trystero/nostr';
import type { Room } from 'trystero';
import { deriveRoomTopic } from './crypto';
import {
  parseClientMessage,
  type ClientToHostMessage,
  type HostToClientMessage,
} from './protocol';

const APP_ID = 'skyjojo-p2p-v2';

// High-availability, zero-cost public Nostr WebSocket relays (reliable on iOS Safari & 4G/5G)
const NOSTR_RELAY_URLS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://offchain.pub',
  'wss://nostr.mom',
];

// Redundant free public STUN servers for reliable NAT traversal across Wi-Fi / cellular
const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.services.mozilla.com' },
];

export interface P2PConnectionCallbacks {
  onPeerJoin?: (peerId: string) => void;
  onPeerLeave?: (peerId: string) => void;
  onPeerStream?: (peerId: string, stream: MediaStream) => void;
  onClientMessage?: (peerId: string, msg: ClientToHostMessage) => void;
  onHostMessage?: (peerId: string, msg: HostToClientMessage) => void;
}

export interface P2PRoomHandle {
  roomTopic: string;
  sendToHost: (msg: ClientToHostMessage, targetPeerId?: string) => void;
  sendToPeer: (peerId: string, msg: HostToClientMessage) => void;
  broadcastFromHost: (msg: HostToClientMessage) => void;
  getPeerCount: () => number;
  addAudioStream: (stream: MediaStream) => void;
  removeAudioStream: (stream: MediaStream) => void;
  leave: () => void;
}

/**
 * Opens an encrypted WebRTC P2P room using Trystero over Nostr relays (zero API keys, zero tokens).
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
      relayUrls: NOSTR_RELAY_URLS,
      relayRedundancy: 4,
      rtcConfig: {
        iceServers: ICE_SERVERS,
        iceCandidatePoolSize: 4,
      },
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
    sendToHost: (msg, targetPeerId) => {
      void sendClientRaw(JSON.stringify(msg), targetPeerId);
    },
    sendToPeer: (peerId, msg) => {
      void sendHostRaw(JSON.stringify(msg), peerId);
    },
    broadcastFromHost: (msg) => {
      void sendHostRaw(JSON.stringify(msg));
    },
    getPeerCount: () => Object.keys(room.getPeers()).length,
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
