import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyClears, applyIntent, createLobbyGameState, startRound } from '../engine/rules';
import { sanitizeStateForPlayer } from '../engine/sanitize';
import { DisplayNameSchema, PassphraseSchema, RoomCodeSchema } from '../engine/schemas';
import { DEFAULT_RULES } from '../engine/types';
import { AdmissionController } from '../network/admission';
import {
  decryptRoomPayload,
  deriveRoomAesKey,
  deriveRoomTopic,
  encryptRoomPayload,
} from '../network/crypto';
import { buildInviteUrl, parseAnyInviteInput, parseInviteHash } from '../network/invite';
import {
  MAX_WIRE_PAYLOAD_BYTES,
  parseClientMessage,
  parseHostMessage,
} from '../network/protocol';
import { dataUrlToArrayBuffer, encodeNormalizedWav16Base64 } from '../audio/voiceBrag';

describe('Skyjojo Automated Security Checks', () => {
  it('ANTI-CHEAT: sanitizeStateForPlayer never leaks face-down values or other players Peek cards', () => {
    const lobby = createLobbyGameState(
      [
        { id: 'p1', name: 'Alice', isHost: true },
        { id: 'p2', name: 'Bob', isHost: false },
      ],
      DEFAULT_RULES,
    );
    const started = startRound(lobby);
    if (!started.ok) throw new Error(started.error);

    const state = started.state;
    // Simulate Alice peeking at her own card index 3
    state.activePeek = { playerId: 'p1', indices: [3], remaining: 1 };

    const viewForAlice = sanitizeStateForPlayer(state, 'p1');
    const viewForBob = sanitizeStateForPlayer(state, 'p2');

    const aliceInAliceView = viewForAlice.players.find((p) => p.id === 'p1')!;
    const bobInAliceView = viewForAlice.players.find((p) => p.id === 'p2')!;
    const aliceInBobView = viewForBob.players.find((p) => p.id === 'p1')!;

    // Alice can see index 3 (her own peeked card), but NOT her other face-down cards or Bob's
    expect(aliceInAliceView.grid[3]?.peeked).toBe(true);
    expect(aliceInAliceView.grid[3]?.value).not.toBeNull();
    expect(aliceInAliceView.grid[4]?.value).toBeNull();
    expect(aliceInAliceView.grid[4]?.action).toBeNull();
    for (const card of bobInAliceView.grid) {
      expect(card?.value).toBeNull();
      expect(card?.action).toBeNull();
    }

    // Bob MUST NOT see Alice's peeked card index 3!
    expect(aliceInBobView.grid[3]?.value).toBeNull();
    expect(aliceInBobView.grid[3]?.action).toBeNull();
    expect(aliceInBobView.grid[3]?.peeked).toBeUndefined();
  });

  it('AUTHORIZATION: AdmissionController enforces Waiting Room approval, lock, kick, and rate limit', () => {
    const ctrl = new AdmissionController(8);

    // Unapproved peer cannot act
    expect(ctrl.isAuthorized('peer-1')).toBe(false);
    expect(ctrl.getAuthorizedPlayerId('peer-1')).toBeNull();

    // Join request places peer in pending queue (still unauthorized!)
    const req = ctrl.handleJoinRequest('peer-1', 'Charlie', 'client-abcdef1234', 1);
    expect(req.status).toBe('pending');
    expect(ctrl.isAuthorized('peer-1')).toBe(false);

    // Host approves peer -> now authorized
    const approved = ctrl.approvePeer('peer-1');
    expect(approved).not.toBeNull();
    expect(ctrl.isAuthorized('peer-1')).toBe(true);

    // Host locks room -> new peer rejected
    ctrl.setLocked(true);
    const lockedReq = ctrl.handleJoinRequest('peer-2', 'Dave', 'client-99999999', 2);
    expect(lockedReq.status).toBe('rejected');

    // Host kicks peer-1 -> immediately unauthorized and cannot rejoin
    ctrl.kickPeer('peer-1');
    expect(ctrl.isAuthorized('peer-1')).toBe(false);
    ctrl.setLocked(false);
    const rejoin = ctrl.handleJoinRequest('peer-1', 'Charlie', 'client-abcdef1234', 1);
    expect(rejoin.status).toBe('rejected');

    // Rate limiting blocks spam (> 15 msgs in 1 second)
    const now = 1_700_000_000_000;
    for (let i = 0; i < 15; i += 1) {
      expect(ctrl.checkRateLimit('peer-3', now)).toBe(true);
    }
    expect(ctrl.checkRateLimit('peer-3', now)).toBe(false);
  });

  it('ADMISSION RESILIENCE: deduplicates pending peers, rebinds approved clientId, and enforces kick by clientId', () => {
    const ctrl = new AdmissionController(8);

    // Same clientId retries from a new peerId -> only 1 pending entry (latest peerId)
    expect(ctrl.handleJoinRequest('peer-old', 'Eve', 'client-eve-1234', 1).status).toBe('pending');
    expect(ctrl.handleJoinRequest('peer-new', 'Eve', 'client-eve-1234', 1).status).toBe('pending');
    expect(ctrl.listPending()).toHaveLength(1);
    expect(ctrl.listPending()[0]?.peerId).toBe('peer-new');

    // Host approves the latest peerId -> approved and authorized
    const approved = ctrl.approvePeer('peer-new');
    expect(approved?.playerId).toBe('p-client-eve-1');
    expect(ctrl.isAuthorized('peer-new')).toBe(true);

    // Guest reconnects with fresh peerId but same clientId -> seamlessly rebound to approved!
    const rebound = ctrl.handleJoinRequest('peer-reconn', 'Eve', 'client-eve-1234', 2);
    expect(rebound.status).toBe('already_approved');
    expect(ctrl.isAuthorized('peer-reconn')).toBe(true);
    expect(ctrl.isAuthorized('peer-new')).toBe(false);
    expect(ctrl.listPending()).toHaveLength(0);

    // Kick blocks the clientId even when rejoining from a brand-new peerId
    ctrl.kickPeer('peer-reconn');
    expect(ctrl.handleJoinRequest('peer-fresh', 'Eve', 'client-eve-1234', 1).status).toBe(
      'rejected',
    );
  });

  it('INPUT & PROTOCOL VALIDATION: rejects XSS, out-of-turn spoofing, invalid indices, and oversized payloads', () => {
    // XSS payloads in names & codes
    expect(DisplayNameSchema.safeParse('<script>alert(1)</script>').success).toBe(false);
    expect(DisplayNameSchema.safeParse('<img src=x onerror=alert(1)>').success).toBe(false);
    expect(RoomCodeSchema.safeParse('ABC;DROP').success).toBe(false);
    expect(PassphraseSchema.safeParse('ab').success).toBe(false);
    expect(parseInviteHash('#join=<script>&k=valid-pass')).toBeNull();

    // Oversized wire payload rejected
    const hugePayload = JSON.stringify({
      type: 'JOIN_REQUEST',
      displayName: 'A'.repeat(MAX_WIRE_PAYLOAD_BYTES + 100),
      clientId: '12345678',
    });
    expect(parseClientMessage(hugePayload)).toBeNull();

    // Out-of-bounds grid index rejected by Zod wire schema
    expect(
      parseClientMessage({
        type: 'PLAYER_INTENT',
        intent: { type: 'PLACE_DRAWN', index: 99 },
      }),
    ).toBeNull();

    // Oversized chat message (>160 chars) & invalid reaction ID rejected by Zod
    expect(
      parseClientMessage({
        type: 'CHAT_SEND',
        text: 'x'.repeat(161),
      }),
    ).toBeNull();
    expect(
      parseClientMessage({
        type: 'REACTION_SEND',
        reactionId: 'invalid-emoji',
      }),
    ).toBeNull();
    expect(
      parseClientMessage({
        type: 'CHAT_SEND',
        text: 'Nice column clear!',
      }),
    ).not.toBeNull();

    // Out-of-turn & non-host spoofing rejected by engine
    const lobby = createLobbyGameState(
      [
        { id: 'p1', name: 'Alice', isHost: true },
        { id: 'p2', name: 'Bob', isHost: false },
      ],
      DEFAULT_RULES,
    );
    expect(applyIntent(lobby, 'p2', { type: 'START_NEXT_ROUND' }).ok).toBe(false);

    const started = startRound(lobby);
    if (!started.ok) throw new Error(started.error);
    expect(applyIntent(started.state, 'spoofed-id', { type: 'FLIP_INITIAL', index: 0 }).ok).toBe(
      false,
    );
  });

  it('PRIVACY & CSP: room topic is SHA-256 hashed and index.html enforces strict CSP + no-referrer', async () => {
    const code = 'SKY999';
    const pass = 'secret-passphrase-42';
    const topic = await deriveRoomTopic(code, pass);

    expect(topic).toMatch(/^sj-[0-9a-f]{32}$/);
    expect(topic).not.toContain(code);
    expect(topic).not.toContain(pass);

    // AES-256-GCM E2EE round-trip & tamper/wrong-key rejection
    const key = await deriveRoomAesKey(code, pass);
    const wrongKey = await deriveRoomAesKey(code, 'wrong-passphrase-99');
    const cipher = await encryptRoomPayload(key, '{"type":"CHAT_SEND","text":"Hello!"}');
    expect(cipher).not.toContain('Hello!');
    expect(await decryptRoomPayload(key, cipher)).toBe('{"type":"CHAT_SEND","text":"Hello!"}');
    expect(await decryptRoomPayload(wrongKey, cipher)).toBeNull();
    expect(await decryptRoomPayload(key, `${cipher}tamper`)).toBeNull();

    // QR / Invite URL parser supports canonical #join=...&k=... and full URLs
    const parsedCanonical = parseAnyInviteInput(
      'https://gabogit8140.github.io/Skyjojo/#join=SKY999&k=coral-fox-42',
    );
    expect(parsedCanonical).toEqual({ roomCode: 'SKY999', passphrase: 'coral-fox-42' });
    expect(buildInviteUrl !== undefined).toBe(true);

    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf-8');
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("object-src 'none'");
    expect(html).toContain('name="referrer" content="no-referrer"');
    expect(html).toContain('viewport-fit=cover');
  });

  it('AUDIO PIPELINE: normalizes quiet 48kHz mic input into loud 16-bit 8kHz PCM WAV valid over wire schema', () => {
    const sampleRate = 48_000;
    const durationSec = 3.5;
    const quietInput = new Float32Array(Math.floor(sampleRate * durationSec));
    for (let i = 0; i < quietInput.length; i += 1) {
      // Simulate quiet iPhone mic (peak only 0.04 = -28 dBFS)
      quietInput[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.04;
    }

    const wavDataUrl = encodeNormalizedWav16Base64(quietInput, sampleRate);
    expect(wavDataUrl.startsWith('data:audio/wav;base64,')).toBe(true);

    // Must pass strict Zod VOICE_SEND wire schema
    const parsedWire = parseClientMessage({
      type: 'VOICE_SEND',
      audioDataUrl: wavDataUrl,
      durationMs: 3500,
    });
    expect(parsedWire).not.toBeNull();

    // Verify RIFF/WAVE 16-bit 8000 Hz header and boosted non-zero Int16 waveform amplitude!
    const decoded = dataUrlToArrayBuffer(wavDataUrl);
    expect(decoded).not.toBeNull();
    const view = new DataView(decoded!.buffer);
    expect(view.getUint16(20, true)).toBe(1); // Linear PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(8000); // 8000 Hz W3C baseline
    expect(view.getUint16(34, true)).toBe(16); // 16-bit signed PCM

    let maxInt16 = 0;
    for (let off = 44; off + 2 <= view.byteLength; off += 2) {
      const sample = Math.abs(view.getInt16(off, true));
      if (sample > maxInt16) maxInt16 = sample;
    }
    // 0.04 * 10x boost = 0.40 * 32767 = ~13100 (loud & clear, never 0!)
    expect(maxInt16).toBeGreaterThan(10_000);
  });

  it('AUDIT REGRESSIONS: opaque card IDs, hidden deck draws, h2c validation, colon passphrases, cross clears, and capacity', () => {
    const lobby = createLobbyGameState(
      [
        { id: 'p1', name: 'Alice', isHost: true },
        { id: 'p2', name: 'Bob', isHost: false },
      ],
      { ...DEFAULT_RULES, specialCards: true, rowClear: true },
    );
    const started = startRound(lobby);
    if (!started.ok) throw new Error(started.error);

    // 1. Opaque card IDs never leak action names
    for (const card of started.state.deck) {
      expect(card.id).toMatch(/^c-[0-9a-f]{16}$/);
      expect(card.id).not.toContain('wildcard');
      expect(card.id).not.toContain('swap');
      expect(card.id).not.toContain('peek');
      expect(card.id).not.toContain('freeze');
    }

    // 2. Secret deck draws are masked for non-active players
    started.state.phase = 'PLAYING';
    started.state.currentPlayerIndex = 0;
    const activeId = started.state.players[0]!.id;
    const otherId = started.state.players[1]!.id;
    started.state.drawnFrom = 'deck';
    started.state.drawnCard = { id: 'c-secret', value: -2, action: null, faceUp: true };
    expect(sanitizeStateForPlayer(started.state, activeId).drawnCard?.value).toBe(-2);
    expect(sanitizeStateForPlayer(started.state, otherId).drawnCard).toBeNull();

    // 3. HostToClientMessage Zod validator accepts valid messages and rejects malformed spoofs
    expect(
      parseHostMessage({ type: 'JOIN_APPROVED', playerId: 'p-123', roomLocked: false }),
    ).not.toBeNull();
    expect(parseHostMessage({ type: 'STATE_SYNC', view: { bogus: true } })).toBeNull();
    expect(parseHostMessage({ type: 'FAKE_TYPE' })).toBeNull();

    // 4. CODE:PASS preserves colons inside passphrase
    expect(parseAnyInviteInput('SKY999:alpha:beta:42')).toEqual({
      roomCode: 'SKY999',
      passphrase: 'alpha:beta:42',
    });

    // 5. Simultaneous column + row clear clears both!
    const alice = started.state.players[0]!;
    alice.grid = Array.from({ length: 12 }, (_, idx) => ({
      id: `c-${idx}`,
      value: idx % 4 === 0 || idx < 4 ? 5 : 9,
      action: null,
      faceUp: true,
    }));
    const clears = applyClears(alice, [], { ...DEFAULT_RULES, rowClear: true });
    expect(clears).toBe(2);
    expect(alice.grid[0]).toBeNull(); // intersection
    expect(alice.grid[3]).toBeNull(); // end of row 0
    expect(alice.grid[8]).toBeNull(); // bottom of col 0
    expect(alice.grid[11]).not.toBeNull(); // untouched

    // 6. approvePeer enforces maxPlayers capacity
    const ctrl = new AdmissionController(2);
    ctrl.handleJoinRequest('peer-x', 'Frank', 'client-frank-1234', 1);
    expect(ctrl.approvePeer('peer-x', 2)).toBeNull();
    expect(ctrl.approvePeer('peer-x', 1)).not.toBeNull();

    // 7. GAME_SWITCH_BROADCAST passes strict HostToClientMessage validation
    expect(parseHostMessage({ type: 'GAME_SWITCH_BROADCAST', gameType: 'rami' })).not.toBeNull();
    expect(parseHostMessage({ type: 'GAME_SWITCH_BROADCAST', gameType: 'flip7' })).not.toBeNull();
    expect(parseHostMessage({ type: 'GAME_SWITCH_BROADCAST', gameType: 'invalid' })).toBeNull();
  });
});
