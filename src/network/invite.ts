import { PassphraseSchema, RoomCodeSchema, RoomNameSchema } from '../engine/schemas';

export interface InvitePayload {
  roomCode: string;
  passphrase: string;
  roomName?: string;
}

/**
 * Builds a shareable invite link storing room credentials strictly in the URL
 * `#fragment` so they are never transmitted to static hosting servers.
 */
export function buildInviteUrl(
  roomCode: string,
  passphrase: string,
  roomName?: string,
): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('join', roomCode.trim().toUpperCase());
  params.set('k', passphrase.trim());
  const cleanName = roomName?.trim();
  if (cleanName && RoomNameSchema.safeParse(cleanName).success) {
    params.set('n', cleanName);
  }
  return `${base}#${params.toString()}`;
}

/**
 * Unified parser accepting:
 * - `#join=CODE&k=PASS` (canonical Skyjojo invite URL or fragment)
 * - `#room=CODE&pass=PASS` (legacy alias)
 * - Full URLs (`https://.../#join=CODE&k=PASS` or `?join=CODE&k=PASS`)
 * - Compact `CODE:PASS` QR payloads
 */
export function parseAnyInviteInput(raw: string): InvitePayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Try extracting `#fragment` or `?query` or direct `key=val` string
  let candidateParams: URLSearchParams | null = null;
  const hashIdx = trimmed.indexOf('#');
  if (hashIdx >= 0) {
    candidateParams = new URLSearchParams(trimmed.slice(hashIdx + 1));
  } else if (trimmed.includes('?')) {
    candidateParams = new URLSearchParams(trimmed.slice(trimmed.indexOf('?') + 1));
  } else if (trimmed.includes('=')) {
    candidateParams = new URLSearchParams(trimmed.replace(/^#/, ''));
  } else if (trimmed.includes(':') && !trimmed.startsWith('http')) {
    const colonIdx = trimmed.indexOf(':');
    const rawC = trimmed.slice(0, colonIdx);
    const rawK = trimmed.slice(colonIdx + 1);
    const cRes = RoomCodeSchema.safeParse(rawC.trim().toUpperCase());
    const kRes = PassphraseSchema.safeParse(rawK.trim());
    if (cRes.success && kRes.success) {
      return { roomCode: cRes.data, passphrase: kRes.data };
    }
  }

  if (!candidateParams) return null;

  const rawCode = (candidateParams.get('join') ?? candidateParams.get('room'))
    ?.trim()
    .toUpperCase();
  const rawKey = (candidateParams.get('k') ?? candidateParams.get('pass'))?.trim();
  if (!rawCode || !rawKey) return null;

  const codeResult = RoomCodeSchema.safeParse(rawCode);
  const keyResult = PassphraseSchema.safeParse(rawKey);
  if (!codeResult.success || !keyResult.success) return null;

  const rawName = candidateParams.get('n')?.trim();
  const nameResult = rawName ? RoomNameSchema.safeParse(rawName) : null;

  return {
    roomCode: codeResult.data,
    passphrase: keyResult.data,
    ...(nameResult?.success ? { roomName: nameResult.data } : {}),
  };
}

export function parseInviteHash(hash: string): InvitePayload | null {
  return parseAnyInviteInput(hash);
}

export async function generateInviteQrDataUrl(url: string): Promise<string> {
  const QRCode = await import('qrcode');
  return QRCode.toDataURL(url, {
    width: 280,
    margin: 3,
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
    errorCorrectionLevel: 'H',
  });
}

/**
 * Decodes a Skyjojo InvitePayload from raw RGBA pixel data using `jsqr`
 * with `attemptBoth` polarity handling (works on both light & dark glossy screens).
 */
export async function decodeInviteFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<InvitePayload | null> {
  const { default: jsQR } = await import('jsqr');
  const decoded = jsQR(data, width, height, {
    inversionAttempts: 'attemptBoth',
  });
  if (!decoded?.data) return null;
  return parseAnyInviteInput(decoded.data);
}
