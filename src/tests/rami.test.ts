import { describe, expect, it } from 'vitest';
import { applyManualOrder, reorderCardIds } from '../components/rami/handReorder';
import { computeRamiBotIntent } from '../engine/rami/bot';
import { createRamiDeck } from '../engine/rami/deck';
import { computeStagedOpeningStatus, evaluateMeld } from '../engine/rami/melds';
import { applyRamiIntent, createRamiGame } from '../engine/rami/rules';
import { sanitizeRamiStateForPlayer } from '../engine/rami/sanitize';
import type { RamiCard, RamiSuit } from '../engine/rami/types';
import { parseClientMessage, parseHostMessage } from '../network/protocol';

function c(id: string, rank: number, suit: RamiSuit | null, isJoker = false): RamiCard {
  return { id, rank, suit, isJoker };
}

describe('Rami Engine (Strict Tierce Franche)', () => {
  it('creates exact 108-card deck (2x52 + 4 Jokers) with opaque unique IDs', () => {
    const deck = createRamiDeck();
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((x) => x.id)).size).toBe(108);
    expect(deck.filter((x) => x.isJoker)).toHaveLength(4);
    expect(deck.filter((x) => !x.isJoker)).toHaveLength(104);
  });

  it('enforces STRICT tierce franche (no Joker inside, no K-A-2 wrap)', () => {
    // Valid pure runs
    const lowRun = evaluateMeld([c('1', 1, 'spades'), c('2', 2, 'spades'), c('3', 3, 'spades')]);
    expect(lowRun?.isPureRun).toBe(true);
    expect(lowRun?.points).toBe(6);

    const highRun = evaluateMeld([c('1', 12, 'clubs'), c('2', 13, 'clubs'), c('3', 1, 'clubs')]);
    expect(highRun?.isPureRun).toBe(true);
    expect(highRun?.points).toBe(31);

    // STRICT: 4-5-6-Joker is a valid run meld AFTER opening, NOT a pure tierce franche, and Joker = 0 pts!
    const runWithJoker = evaluateMeld([
      c('1', 4, 'hearts'),
      c('2', 5, 'hearts'),
      c('3', 6, 'hearts'),
      c('j', 0, null, true),
    ]);
    expect(runWithJoker).not.toBeNull();
    expect(runWithJoker?.isPureRun).toBe(false);
    expect(runWithJoker?.points).toBe(15);

    // Joker is worth 0 points in both sets and runs
    expect(evaluateMeld([c('ks', 13, 'spades'), c('kh', 13, 'hearts'), c('j1', 0, null, true)])?.points).toBe(20);
    expect(evaluateMeld([c('h10', 10, 'hearts'), c('hj', 11, 'hearts'), c('j2', 0, null, true)])?.points).toBe(20);

    // Wrap K-A-2 is forbidden
    expect(evaluateMeld([c('1', 13, 'spades'), c('2', 1, 'spades'), c('3', 2, 'spades')])).toBeNull();

    // Opening status check: >= 51 pts (22 + 30 = 52, Joker = 0 pts!) but NO strict pure run
    const cannotOpenWithoutPure = computeStagedOpeningStatus(
      [
        {
          id: 'm1',
          ownerId: 'p1',
          kind: 'run',
          cards: [
            c('1', 4, 'hearts'),
            c('2', 5, 'hearts'),
            c('3', 6, 'hearts'),
            c('4', 7, 'hearts'),
            c('j', 0, null, true),
          ],
          isPureRun: false,
        },
        {
          id: 'm2',
          ownerId: 'p1',
          kind: 'set',
          cards: [c('a', 13, 'spades'), c('b', 13, 'hearts'), c('c', 13, 'clubs')],
          isPureRun: false,
        },
      ],
      51,
    );
    expect(cannotOpenWithoutPure.points).toBe(52);
    expect(cannotOpenWithoutPure.hasPureRun).toBe(false);
    expect(cannotOpenWithoutPure.canOpen).toBe(false);
  });

  it('requires BOTH strict tierce franche AND 51 pts to confirm opening, then allows extending & Joker swap', () => {
    const game = createRamiGame(
      [
        { id: 'p1', name: 'Alice' },
        { id: 'p2', name: 'Bob' },
      ],
      { openingThreshold: 51, targetScore: 200 },
    );
    const alice = game.players[0]!;
    alice.hand = [
      c('h10', 10, 'hearts'),
      c('hj', 11, 'hearts'),
      c('hq', 12, 'hearts'),
      c('hk', 13, 'hearts'), // 40 pts pure run
      c('ks', 13, 'spades'),
      c('kh', 13, 'hearts'),
      c('jk', 0, null, true), // 20 pts set (Joker = 0 pts!)
      c('c2', 2, 'clubs'),
      c('kc', 13, 'clubs'), // natural K♣ to reclaim Joker after opening
    ];
    game.currentPlayerIndex = 0;
    game.turnStep = 'PLAY';

    // Stage pure run (40 pts -> not enough yet)
    const r1 = applyRamiIntent(game, 'p1', { type: 'STAGE_MELD', cardIds: ['h10', 'hj', 'hq', 'hk'] });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(applyRamiIntent(r1.state, 'p1', { type: 'CONFIRM_OPENING' }).ok).toBe(false);

    // Stage set with Joker (+20 -> 60 pts + pure run ✓)
    const r2 = applyRamiIntent(r1.state, 'p1', { type: 'STAGE_MELD', cardIds: ['ks', 'kh', 'jk'] });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;

    const r3 = applyRamiIntent(r2.state, 'p1', { type: 'CONFIRM_OPENING' });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    expect(r3.state.players[0]!.opened).toBe(true);

    // Reclaim Joker from the King set using natural K♣
    const setMeld = r3.state.melds.find((m) => m.kind === 'set')!;
    const r4 = applyRamiIntent(r3.state, 'p1', {
      type: 'SWAP_JOKER',
      meldId: setMeld.id,
      cardId: 'kc',
    });
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;
    expect(r4.state.players[0]!.hand.some((x) => x.isJoker)).toBe(true);
  });

  it('MULTIPLAYER SYNC & UNSTAGE: hands off turn properly to player 2, masks hands, and validates wire messages', () => {
    let hostState = createRamiGame(
      [
        { id: 'host-1', name: 'Alice', isBot: false },
        { id: 'guest-2', name: 'Bob', isBot: false },
      ],
      { openingThreshold: 51, targetScore: 200 },
    );

    // 1. Host draws a card -> guest cannot see host's hand, deck cards, or lastDrawnCardId
    const d1 = applyRamiIntent(hostState, 'host-1', { type: 'DRAW_DECK' });
    expect(d1.ok).toBe(true);
    if (!d1.ok) return;
    hostState = d1.state;
    expect(hostState.lastDrawnCardId).toBe(hostState.players[0]!.hand[hostState.players[0]!.hand.length - 1]!.id);

    const viewForGuest = sanitizeRamiStateForPlayer(hostState, 'guest-2');
    expect(viewForGuest.lastDrawnCardId).toBeNull();
    expect(viewForGuest.players[0]!.hand.every((x) => x.id.startsWith('hidden-'))).toBe(true);
    expect(viewForGuest.players[1]!.hand.every((x) => !x.id.startsWith('hidden-'))).toBe(true);
    expect(viewForGuest.deck.every((x) => x.id.startsWith('hidden-'))).toBe(true);

    // 2. Host discards -> turn MUST pass immediately to guest-2 in DRAW step and clear lastDrawnCardId
    const discardCard = hostState.players[0]!.hand[0]!;
    const disc1 = applyRamiIntent(hostState, 'host-1', {
      type: 'DISCARD',
      cardId: discardCard.id,
    });
    expect(disc1.ok).toBe(true);
    if (!disc1.ok) return;
    hostState = disc1.state;

    expect(hostState.currentPlayerIndex).toBe(1);
    expect(hostState.turnStep).toBe('DRAW');
    expect(hostState.lastDrawnCardId).toBeNull();

    // Host cannot play out of turn anymore
    expect(applyRamiIntent(hostState, 'host-1', { type: 'DRAW_DECK' }).ok).toBe(false);

    // 3. Guest sends RAMI_INTENT over wire schema -> host validates & executes
    const wireDraw = parseClientMessage({ type: 'RAMI_INTENT', intent: { type: 'DRAW_DECK' } });
    expect(wireDraw).not.toBeNull();
    const guestDraw = applyRamiIntent(hostState, 'guest-2', { type: 'DRAW_DECK' });
    expect(guestDraw.ok).toBe(true);
    if (!guestDraw.ok) return;
    hostState = guestDraw.state;

    // 4. Broadcast RAMI_STATE_SYNC passes strict HostToClientMessage validation
    const syncMsg = parseHostMessage({
      type: 'RAMI_STATE_SYNC',
      state: sanitizeRamiStateForPlayer(hostState, 'guest-2'),
    });
    expect(syncMsg).not.toBeNull();

    // 5. UNSTAGE_MELD returns a single staged meld back to hand cleanly
    hostState.players[1]!.hand = [
      c('s1', 4, 'hearts'),
      c('s2', 5, 'hearts'),
      c('s3', 6, 'hearts'),
      c('s4', 9, 'clubs'),
    ];
    const staged = applyRamiIntent(hostState, 'guest-2', {
      type: 'STAGE_MELD',
      cardIds: ['s1', 's2', 's3'],
    });
    expect(staged.ok).toBe(true);
    if (!staged.ok) return;
    expect(staged.state.stagedMelds).toHaveLength(1);
    // Privacy check: guest-2 (active) sees their trial meld; host-1 (opponent) MUST NOT see it!
    expect(sanitizeRamiStateForPlayer(staged.state, 'guest-2').stagedMelds).toHaveLength(1);
    expect(sanitizeRamiStateForPlayer(staged.state, 'host-1').stagedMelds).toHaveLength(0);
    expect(sanitizeRamiStateForPlayer(staged.state, 'host-1').stagedOpening).toBe(false);
    const meldId = staged.state.stagedMelds[0]!.id;
    const unstaged = applyRamiIntent(staged.state, 'guest-2', {
      type: 'UNSTAGE_MELD',
      meldId,
    });
    expect(unstaged.ok).toBe(true);
    if (!unstaged.ok) return;
    expect(unstaged.state.stagedMelds).toHaveLength(0);
    expect(unstaged.state.players[1]!.hand).toHaveLength(4);
  });

  it('reorders cards manually and preserves order across draws and discards', () => {
    const hand = [c('a', 2, 'hearts'), c('b', 5, 'clubs'), c('c', 9, 'spades'), c('d', 1, 'diamonds')];
    const reordered = reorderCardIds(['a', 'b', 'c', 'd'], 'd', 'b');
    expect(reordered).toEqual(['a', 'd', 'b', 'c']);
    // Card 'b' discarded, new card 'e' drawn -> appended at the end
    const updatedHand = [hand[0]!, hand[2]!, hand[3]!, c('e', 13, 'hearts')];
    expect(applyManualOrder(updatedHand, reordered).map((x) => x.id)).toEqual(['a', 'd', 'c', 'e']);
  });

  it('DEEP FUZZ: 50 bot-vs-bot Rami rounds complete cleanly without errors', () => {
    for (let i = 0; i < 50; i += 1) {
      let state = createRamiGame(
        [
          { id: 'b1', name: 'Bot 1', isBot: true },
          { id: 'b2', name: 'Bot 2', isBot: true },
          { id: 'b3', name: 'Bot 3', isBot: true },
        ],
        { openingThreshold: i % 2 === 0 ? 51 : 30, targetScore: 100 },
      );

      let steps = 0;
      while (state.phase === 'PLAYING' && steps < 400) {
        steps += 1;
        const activeId = state.players[state.currentPlayerIndex]!.id;
        const intent = computeRamiBotIntent(state, activeId);
        expect(intent).not.toBeNull();
        if (!intent) break;
        const res = applyRamiIntent(state, activeId, intent);
        expect(res.ok).toBe(true);
        if (!res.ok) break;
        state = res.state;
      }

      for (const p of state.players) {
        expect(Number.isFinite(p.totalScore)).toBe(true);
        expect(p.totalScore).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
