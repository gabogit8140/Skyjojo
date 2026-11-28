import { PassphraseSchema, RoomCodeSchema } from '../engine/schemas';

export interface InvitePayload {
  roomCode: string;
  passphrase: string;
}

/**
 * Builds a shareable invite link storing room credentials strictly in the URL
 * `#fragment` so they are never transmitted to static hosting servers.
 */
export function buildInviteUrl(roomCode: string, passphrase: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  const params = new URLSearchParams();
  params.set('join', roomCode.trim().toUpperCase());
  params.set('k', passphrase.trim());
  return `${base}#${params.toString()}`;
}

export function parseInviteHash(hash: string): InvitePayload | null {
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  const rawCode = params.get('join');
  const rawKey = params.get('k');
  if (!rawCode || !rawKey) return null;

  const codeResult = RoomCodeSchema.safeParse(rawCode);
  const keyResult = PassphraseSchema.safeParse(rawKey);
  if (!codeResult.success || !keyResult.success) return null;

  return {
    roomCode: codeResult.data,
    passphrase: keyResult.data,
  };
}

export async function generateInviteQrDataUrl(url: string): Promise<string> {
  const QRCode = await import('qrcode');
  return QRCode.toDataURL(url, {
    width: 240,
    margin: 2,
    color: {
      dark: '#0b1320',
      light: '#f8fafc',
    },
    errorCorrectionLevel: 'M',
  });
}
