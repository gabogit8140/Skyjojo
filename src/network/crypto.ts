const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const WORD_LIST = [
  'amber', 'azure', 'cedar', 'cloud', 'comet', 'coral', 'delta', 'ember',
  'fjord', 'frost', 'grove', 'haven', 'ivory', 'jade', 'lotus', 'lunar',
  'maple', 'misty', 'noble', 'oasis', 'olive', 'opal', 'pearl', 'pine',
  'prism', 'quartz', 'river', 'robin', 'sage', 'solar', 'spark', 'swift',
];

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function generateRoomCode(length = 6): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[(bytes[i] ?? 0) % CODE_ALPHABET.length];
  }
  return out;
}

export function generatePassphrase(): string {
  const bytes = randomBytes(3);
  const w1 = WORD_LIST[(bytes[0] ?? 0) % WORD_LIST.length] ?? 'coral';
  const w2 = WORD_LIST[(bytes[1] ?? 0) % WORD_LIST.length] ?? 'spark';
  const num = 10 + ((bytes[2] ?? 0) % 90);
  return `${w1}-${w2}-${num}`;
}

export function generateClientId(): string {
  const bytes = randomBytes(12);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Derives a privacy-preserving signaling topic hash using SHA-256 so neither
 * the raw room code nor the passphrase is ever broadcast in plaintext to
 * public relays.
 */
export async function deriveRoomTopic(
  roomCode: string,
  passphrase: string,
): Promise<string> {
  const normalized = `skyjojo-v3:${roomCode.trim().toUpperCase()}:${passphrase.trim()}`;
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return `sj-${hex.slice(0, 32)}`;
}

/**
 * Derives a 256-bit AES-GCM key via PBKDF2-SHA256 from the room code and passphrase
 * so every WebSocket packet is authenticated & end-to-end encrypted in the browser.
 */
export async function deriveRoomAesKey(
  roomCode: string,
  passphrase: string,
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase.trim()),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const salt = enc.encode(`skyjojo-aes-salt-v3:${roomCode.trim().toUpperCase()}`);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 60_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptRoomPayload(
  key: CryptoKey,
  plaintext: string,
): Promise<string> {
  const iv = randomBytes(12);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
    key,
    encoded,
  );
  return `${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(cipherBuf))}`;
}

export async function decryptRoomPayload(
  key: CryptoKey,
  packed: string,
): Promise<string | null> {
  try {
    const dot = packed.indexOf('.');
    if (dot <= 0) return null;
    const iv = base64ToBytes(packed.slice(0, dot));
    const data = base64ToBytes(packed.slice(dot + 1));
    if (iv.length !== 12 || data.length < 16) return null;
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
      key,
      data as Uint8Array<ArrayBuffer>,
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return null;
  }
}
