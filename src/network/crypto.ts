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
 * public WebRTC relays.
 */
export async function deriveRoomTopic(
  roomCode: string,
  passphrase: string,
): Promise<string> {
  const normalized = `skyjojo-v1:${roomCode.trim().toUpperCase()}:${passphrase.trim()}`;
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return `sj-${hex.slice(0, 32)}`;
}
