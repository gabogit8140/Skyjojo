import { describe, expect, it } from 'vitest';
import { applyRamiIntent, createRamiGame } from '../engine/rami/rules';
import { sanitizeRamiStateForPlayer } from '../engine/rami/sanitize';
import { applyIntent, createLobbyGameState, startRound } from '../engine/rules';
import { sanitizeStateForPlayer } from '../engine/sanitize';
import { DEFAULT_RULES } from '../engine/types';
import { AdmissionController } from '../network/admission';
import { parseClientMessage, parseHostMessage } from '../network/protocol';

describe('Room Player Interactions (Deep Integration Tests)', () => {
  it('holds unknown guests in waiting room, rejects unauthorized actions, and approves cleanly', () => {
    const admission = new AdmissionController(8);

    // Unknown peer requests entry -> held in pending
    const joinRes = admission.handleJoinRequest('peer-alice', 'Alice', 'client-alice-1234', 1);
    expect(joinRes.status).toBe('pending');
    expect(admission.listPending()).toHaveLength(1);
    expect(admission.isAuthorized('peer-alice')).toBe(false);
    expect(admission.getAuthorizedPlayerId('peer-alice')).toBeNull();

    // Host approves Alice
    const approved = admission.approvePeer('peer-alice', 1);
    expect(approved).not.toBeNull();
    expect(approved?.displayName).toBe('Alice');
    expect(admission.listPending()).toHaveLength(0);
    expect(admission.isAuthorized('peer-alice')).toBe(true);
    expect(admission.getAuthorizedPlayerId('peer-alice')).toBe(approved?.playerId);
  });

  it('auto-approves returning saved members on room reopen while blocking strangers and kicked peers', () => {
    const admission = new AdmissionController(8);
    admission.preApproveMembers(
      ['Alice', 'Bob'],
      [{ clientId: 'client-alice-1234', displayName: 'Alice' }],
    );

    // Alice reconnects with a BRAND NEW peerId -> auto-approved by clientId
    const aliceRejoin = admission.handleJoinRequest('peer-alice-new', 'Alice', 'client-alice-1234', 1);
    expect(aliceRejoin.status).toBe('already_approved');
    expect(admission.isAuthorized('peer-alice-new')).toBe(true);

    // Bob reconnects matched by saved room displayName (case-insensitive) -> auto-approved
    const bobRejoin = admission.handleJoinRequest('peer-bob-new', 'bob', 'client-bob-9999', 2);
    expect(bobRejoin.status).toBe('already_approved');
    expect(admission.isAuthorized('peer-bob-new')).toBe(true);

    // Unknown stranger Charlie -> MUST still wait for host approval
    const charlieJoin = admission.handleJoinRequest('peer-charlie', 'Charlie', 'client-charlie-5555', 3);
    expect(charlieJoin.status).toBe('pending');
    expect(admission.isAuthorized('peer-charlie')).toBe(false);

    // Host kicks Bob -> Bob CANNOT rejoin even though his name was pre-approved earlier
    const kicked = admission.kickPeer('peer-bob-new');
    expect(kicked?.displayName).toBe('bob');
    expect(admission.isAuthorized('peer-bob-new')).toBe(false);
    const bobRetry = admission.handleJoinRequest('peer-bob-retry', 'Bob', 'client-bob-9999', 2);
    expect(bobRetry.status).toBe('rejected');
  });

  it('rebinds already-approved guest seamlessly when WebRTC assigns a new peerId mid-session', () => {
    const admission = new AdmissionController(8);
    admission.handleJoinRequest('peer-1', 'Alice', 'client-alice-abcd', 1);
    const first = admission.approvePeer('peer-1', 1)!;

    // Same clientId reconnects with new peerId -> reuses exact same playerId without waiting room
    const rebound = admission.handleJoinRequest('peer-2', 'Alice', 'client-alice-abcd', 2);
    expect(rebound.status).toBe('already_approved');
    if (rebound.status !== 'already_approved') return;
    expect(rebound.entry.playerId).toBe(first.playerId);
    expect(admission.isAuthorized('peer-2')).toBe(true);
    expect(admission.isAuthorized('peer-1')).toBe(false);
  });

  it('validates room launch and game switch wire messages strictly with Zod', () => {
    expect(parseClientMessage({ type: 'START_GAME_REQUEST' })).toEqual({
      type: 'START_GAME_REQUEST',
    });
    expect(parseClientMessage({ type: 'GAME_SWITCH_REQUEST', gameType: 'rami' })).toEqual({
      type: 'GAME_SWITCH_REQUEST',
      gameType: 'rami',
    });
    expect(parseClientMessage({ type: 'GAME_SWITCH_REQUEST', gameType: 'flip7' })).toEqual({
      type: 'GAME_SWITCH_REQUEST',
      gameType: 'flip7',
    });
    expect(parseClientMessage({ type: 'GAME_SWITCH_REQUEST', gameType: 'chess' })).toBeNull();
    expect(parseHostMessage({ type: 'GAME_SWITCH_BROADCAST', gameType: 'skyjo' })).toEqual({
      type: 'GAME_SWITCH_BROADCAST',
      gameType: 'skyjo',
    });
  });

  it('runs a full 3-player Skyjojo room session with turn enforcement and anti-cheat masking', () => {
    const lobby = createLobbyGameState(
      [
        { id: 'host-1', name: 'François', isHost: true },
        { id: 'p-alice', name: 'Alice', isHost: false },
        { id: 'p-bob', name: 'Bob', isHost: false },
      ],
      DEFAULT_RULES,
    );
    const started = startRound(lobby);
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    let state = started.state;

    // All 3 players flip their 2 initial cards
    for (const p of state.players) {
      const f1 = applyIntent(state, p.id, { type: 'FLIP_INITIAL', index: 0 });
      expect(f1.ok).toBe(true);
      if (!f1.ok) return;
      const f2 = applyIntent(f1.state, p.id, { type: 'FLIP_INITIAL', index: 1 });
      expect(f2.ok).toBe(true);
      if (!f2.ok) return;
      state = f2.state;
    }

    expect(state.phase).toBe('PLAYING');
    const active = state.players[state.currentPlayerIndex]!;
    const inactive = state.players[(state.currentPlayerIndex + 1) % state.players.length]!;

    // Out-of-turn draw MUST be rejected
    expect(applyIntent(state, inactive.id, { type: 'DRAW_DECK' }).ok).toBe(false);

    // Active player draws -> opponent sanitized view hides drawn card
    const drawRes = applyIntent(state, active.id, { type: 'DRAW_DECK' });
    expect(drawRes.ok).toBe(true);
    if (!drawRes.ok) return;
    state = drawRes.state;

    const activeView = sanitizeStateForPlayer(state, active.id);
    const inactiveView = sanitizeStateForPlayer(state, inactive.id);
    expect(activeView.drawnCard).not.toBeNull();
    expect(inactiveView.drawnCard).toBeNull();

    // Active player places drawn card on slot 2 -> turn advances cleanly to next player
    const prevIdx = state.currentPlayerIndex;
    const placeRes = applyIntent(state, active.id, { type: 'PLACE_DRAWN', index: 2 });
    expect(placeRes.ok).toBe(true);
    if (!placeRes.ok) return;
    expect(placeRes.state.currentPlayerIndex).toBe((prevIdx + 1) % state.players.length);
  });

  it('runs a full 2-player Rami room cycle with turn handoff and anti-cheat privacy', () => {
    let state = createRamiGame([
      { id: 'host-1', name: 'François', isBot: false },
      { id: 'p-palolo', name: 'Palolo', isBot: false },
    ]);

    // Turn 1: François draws -> sees lastDrawnCardId; Palolo cannot
    const d1 = applyRamiIntent(state, 'host-1', { type: 'DRAW_DECK' });
    expect(d1.ok).toBe(true);
    if (!d1.ok) return;
    state = d1.state;
    expect(sanitizeRamiStateForPlayer(state, 'host-1').lastDrawnCardId).toBeTruthy();
    expect(sanitizeRamiStateForPlayer(state, 'p-palolo').lastDrawnCardId).toBeNull();

    // Out-of-turn discard by Palolo MUST fail
    const paloloCard = state.players[1]!.hand[0]!;
    expect(applyRamiIntent(state, 'p-palolo', { type: 'DISCARD', cardId: paloloCard.id }).ok).toBe(
      false,
    );

    // François discards -> Palolo's turn immediately begins in DRAW step
    const disc1 = applyRamiIntent(state, 'host-1', {
      type: 'DISCARD',
      cardId: state.players[0]!.hand[0]!.id,
    });
    expect(disc1.ok).toBe(true);
    if (!disc1.ok) return;
    state = disc1.state;
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.turnStep).toBe('DRAW');
    expect(state.lastDrawnCardId).toBeNull();

    // Turn 2: Palolo takes discard -> discards -> returns to François
    const d2 = applyRamiIntent(state, 'p-palolo', { type: 'DRAW_DISCARD' });
    expect(d2.ok).toBe(true);
    if (!d2.ok) return;
    const disc2 = applyRamiIntent(d2.state, 'p-palolo', {
      type: 'DISCARD',
      cardId: d2.state.players[1]!.hand[0]!.id,
    });
    expect(disc2.ok).toBe(true);
    if (!disc2.ok) return;
    expect(disc2.state.currentPlayerIndex).toBe(0);
    expect(disc2.state.turnStep).toBe('DRAW');
  });

  it('enforces per-peer rate limiting to prevent message floods', () => {
    const admission = new AdmissionController(8);
    const now = 1_000_000;
    for (let i = 0; i < 15; i += 1) {
      expect(admission.checkRateLimit('peer-flood', now)).toBe(true);
    }
    expect(admission.checkRateLimit('peer-flood', now)).toBe(false);
    // Resets cleanly after 1 second window
    expect(admission.checkRateLimit('peer-flood', now + 1001)).toBe(true);
  });
});
