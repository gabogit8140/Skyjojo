import { describe, expect, it } from 'vitest';
import { computeBotIntent } from '../engine/bot';
import { createDeck } from '../engine/deck';
import { applyIntent, createLobbyGameState, startRound } from '../engine/rules';
import { BLITZ_RULES, DEFAULT_RULES, type Card, type GameState, type RuleConfig } from '../engine/types';

const CLASSIC_RULES: RuleConfig = {
  ...DEFAULT_RULES,
  specialCards: false,
  rowClear: false,
  noDoublePenalty: false,
};

function makeCard(id: string, value: number, faceUp = true, action: Card['action'] = null): Card {
  return { id, value, action, faceUp };
}

function setupPlayingTwoPlayer(rules: RuleConfig = CLASSIC_RULES): GameState {
  const lobby = createLobbyGameState(
    [
      { id: 'p1', name: 'Alice', isHost: true },
      { id: 'p2', name: 'Bob', isHost: false },
    ],
    rules,
  );
  const started = startRound(lobby);
  if (!started.ok) throw new Error(started.error);

  let s = started.state;
  // Give deterministic opening values so Alice (sum 15) starts ahead of Bob (sum 2)
  const alice = s.players.find((p) => p.id === 'p1')!;
  const bob = s.players.find((p) => p.id === 'p2')!;
  alice.grid[0] = makeCard('a0', 10, false);
  alice.grid[1] = makeCard('a1', 5, false);
  bob.grid[0] = makeCard('b0', 1, false);
  bob.grid[1] = makeCard('b1', 1, false);

  for (const [pid, idx] of [
    ['p1', 0],
    ['p1', 1],
    ['p2', 0],
    ['p2', 1],
  ] as const) {
    const res = applyIntent(s, pid, { type: 'FLIP_INITIAL', index: idx });
    if (!res.ok) throw new Error(res.error);
    s = res.state;
  }
  return s;
}

describe('Skyjojo Core Engine', () => {
  it('builds a valid 150-card Classic deck and 162-card Skyjojo+ deck', () => {
    const classic = createDeck(CLASSIC_RULES);
    expect(classic).toHaveLength(150);
    expect(classic.filter((c) => c.value === -2)).toHaveLength(5);
    expect(classic.filter((c) => c.value === 0)).toHaveLength(15);
    expect(classic.filter((c) => c.value === 12)).toHaveLength(10);

    const plus = createDeck({ ...CLASSIC_RULES, specialCards: true });
    expect(plus).toHaveLength(162);
    expect(plus.filter((c) => c.action === 'wildcard')).toHaveLength(4);
    expect(plus.filter((c) => c.action === 'swap')).toHaveLength(3);
    expect(plus.filter((c) => c.action === 'peek')).toHaveLength(3);
    expect(plus.filter((c) => c.action === 'freeze')).toHaveLength(2);
  });

  it('starts PLAYING with highest opening sum after 2 initial flips', () => {
    const state = setupPlayingTwoPlayer();
    expect(state.phase).toBe('PLAYING');
    expect(state.players[state.currentPlayerIndex]?.id).toBe('p1'); // Alice had 15 > Bob's 2
  });

  it('clears a vertical column of 3 matching cards (including with Wildcard)', () => {
    const state = setupPlayingTwoPlayer({ ...CLASSIC_RULES, specialCards: true });
    const alice = state.players.find((p) => p.id === 'p1')!;
    // Put two 7s in column 0 (indices 0 and 4), and draw a Wildcard to place at index 8
    alice.grid[0] = makeCard('c0', 7, true);
    alice.grid[4] = makeCard('c4', 7, true);
    alice.grid[8] = makeCard('c8', 9, false);
    state.deck.push(makeCard('wild-1', 0, false, 'wildcard'));

    const d = applyIntent(state, 'p1', { type: 'DRAW_DECK' });
    expect(d.ok).toBe(true);
    if (!d.ok) return;

    const p = applyIntent(d.state, 'p1', { type: 'PLACE_DRAWN', index: 8 });
    expect(p.ok).toBe(true);
    if (!p.ok) return;

    const aliceAfter = p.state.players.find((pl) => pl.id === 'p1')!;
    expect(aliceAfter.grid[0]).toBeNull();
    expect(aliceAfter.grid[4]).toBeNull();
    expect(aliceAfter.grid[8]).toBeNull();
  });

  it('clears a horizontal row of 4 matching cards when rowClear is enabled', () => {
    const state = setupPlayingTwoPlayer({ ...CLASSIC_RULES, rowClear: true });
    const alice = state.players.find((p) => p.id === 'p1')!;
    alice.grid[0] = makeCard('r0', 4, true);
    alice.grid[1] = makeCard('r1', 4, true);
    alice.grid[2] = makeCard('r2', 4, true);
    alice.grid[3] = makeCard('r3', 11, false);
    state.deck.push(makeCard('d4', 4, false));

    const d = applyIntent(state, 'p1', { type: 'DRAW_DECK' });
    if (!d.ok) throw new Error(d.error);
    const p = applyIntent(d.state, 'p1', { type: 'PLACE_DRAWN', index: 3 });
    expect(p.ok).toBe(true);
    if (!p.ok) return;

    const aliceAfter = p.state.players.find((pl) => pl.id === 'p1')!;
    expect(aliceAfter.grid.slice(0, 4)).toEqual([null, null, null, null]);
  });

  it('resolves Swap and blocks swapping into a Freeze-Shielded column', () => {
    const state = setupPlayingTwoPlayer({ ...CLASSIC_RULES, specialCards: true });
    const alice = state.players.find((p) => p.id === 'p1')!;
    const bob = state.players.find((p) => p.id === 'p2')!;
    // Bob freezes column 0
    bob.frozenColumns = [0];
    alice.grid[2] = makeCard('a2', 12, true);
    bob.grid[0] = makeCard('b0', -2, true);
    bob.grid[1] = makeCard('b1', -1, true);
    state.deck.push(makeCard('sw-1', 2, false, 'swap'));

    const d = applyIntent(state, 'p1', { type: 'DRAW_DECK' });
    if (!d.ok) throw new Error(d.error);
    const p = applyIntent(d.state, 'p1', { type: 'PLACE_DRAWN', index: 3 });
    if (!p.ok) throw new Error(p.error);
    expect(p.state.turnStep).toBe('RESOLVE_SWAP_OWN');

    const own = applyIntent(p.state, 'p1', { type: 'SELECT_SWAP_OWN', index: 2 });
    if (!own.ok) throw new Error(own.error);
    expect(own.state.turnStep).toBe('RESOLVE_SWAP_TARGET');

    // Attempt to swap with Bob's frozen column 0 -> rejected!
    const blocked = applyIntent(own.state, 'p1', {
      type: 'SELECT_SWAP_TARGET',
      targetPlayerId: 'p2',
      targetIndex: 0,
    });
    expect(blocked.ok).toBe(false);

    // Swap with Bob's unfrozen column 1 -> succeeds!
    const okSwap = applyIntent(own.state, 'p1', {
      type: 'SELECT_SWAP_TARGET',
      targetPlayerId: 'p2',
      targetIndex: 1,
    });
    expect(okSwap.ok).toBe(true);
    if (!okSwap.ok) return;
    expect(okSwap.state.players.find((pl) => pl.id === 'p1')!.grid[2]?.value).toBe(-1);
    expect(okSwap.state.players.find((pl) => pl.id === 'p2')!.grid[1]?.value).toBe(12);
  });

  it('applies Double-Penalty when going out without lowest score even when holding a Freeze Shield card', () => {
    const runEndRound = (withShield: boolean) => {
      const state = setupPlayingTwoPlayer({ ...CLASSIC_RULES, specialCards: true });
      const alice = state.players.find((p) => p.id === 'p1')!;
      const bob = state.players.find((p) => p.id === 'p2')!;
      // Alice has 11 cards face-up totaling 20, 1 card face-down
      alice.grid = Array.from({ length: 12 }, (_, i) =>
        i === 0
          ? makeCard('a0', 0, true, withShield ? 'freeze' : null)
          : i === 11
            ? makeCard('a11', 2, false)
            : makeCard(`a${i}`, 2, true),
      );
      // Bob has all 0s (total 0 < Alice's 22)
      bob.grid = Array.from({ length: 12 }, (_, i) =>
        makeCard(`b${i}`, 0, i < 11),
      );

      // Alice draws 2 and places on index 11 -> reveals all cards (total 22)
      state.deck.push(makeCard('draw-a', 2, false));
      let s = applyIntent(state, 'p1', { type: 'DRAW_DECK' });
      if (!s.ok) throw new Error(s.error);
      s = applyIntent(s.state, 'p1', { type: 'PLACE_DRAWN', index: 11 });
      if (!s.ok) throw new Error(s.error);

      // Bob takes final turn (draws 0 and places on index 11)
      s.state.deck.push(makeCard('draw-b', 0, false));
      s = applyIntent(s.state, 'p2', { type: 'DRAW_DECK' });
      if (!s.ok) throw new Error(s.error);
      s = applyIntent(s.state, 'p2', { type: 'PLACE_DRAWN', index: 11 });
      if (!s.ok) throw new Error(s.error);
      return s.state;
    };

    const unshielded = runEndRound(false);
    expect(unshielded.phase).toBe('ROUND_END');
    expect(unshielded.lastRoundSummary?.doubledPlayerId).toBe('p1');
    expect(unshielded.lastRoundSummary?.scores['p1']?.final).toBe(
      (unshielded.lastRoundSummary?.scores['p1']?.raw ?? 0) * 2,
    );

    // Shield card is a dedicated column-swap protection card and MUST NOT bypass x2 penalty!
    const withShieldCard = runEndRound(true);
    expect(withShieldCard.phase).toBe('ROUND_END');
    expect(withShieldCard.lastRoundSummary?.doubledPlayerId).toBe('p1');
    expect(withShieldCard.lastRoundSummary?.shieldedPlayerId).toBeNull();
    expect(withShieldCard.lastRoundSummary?.scores['p1']?.final).toBe(
      (withShieldCard.lastRoundSummary?.scores['p1']?.raw ?? 0) * 2,
    );
  });

  it('local zero-API AI Bot hunts column clears from Discard and supports Quick Rematch', () => {
    const state = setupPlayingTwoPlayer(CLASSIC_RULES);
    const alice = state.players.find((p) => p.id === 'p1')!;
    alice.isBot = true;
    alice.grid[0] = makeCard('c0', 9, true);
    alice.grid[4] = makeCard('c4', 9, true);
    alice.grid[8] = makeCard('c8', 3, false);
    state.discardPile.push(makeCard('disc-9', 9, true));

    // Bot sees 9 on discard completing a column clear -> takes discard!
    expect(computeBotIntent(state, 'p1')).toEqual({ type: 'DRAW_DISCARD' });
    const drawn = applyIntent(state, 'p1', { type: 'DRAW_DISCARD' });
    if (!drawn.ok) throw new Error(drawn.error);
    // Bot places 9 on index 8 to clear the column!
    expect(computeBotIntent(drawn.state, 'p1')).toEqual({ type: 'PLACE_DRAWN', index: 8 });

    // Quick Rematch resets scores and starts Round 1 cleanly
    const gameOverState: GameState = {
      ...state,
      phase: 'GAME_END',
      roundNumber: 4,
      players: state.players.map((p) => ({ ...p, totalScore: 105, roundScores: [30, 25, 25, 25] })),
    };
    const rematch = applyIntent(gameOverState, 'p1', { type: 'REMATCH' });
    expect(rematch.ok).toBe(true);
    if (!rematch.ok) return;
    expect(rematch.state.phase).toBe('INITIAL_FLIP');
    expect(rematch.state.roundNumber).toBe(1);
    expect(rematch.state.players.every((p) => p.totalScore === 0 && p.roundScores.length === 0)).toBe(
      true,
    );
  });

  it('Blitz Mode requires 4 initial flips per player, 15s shot clock, and 50-pt target', () => {
    const lobby = createLobbyGameState(
      [
        { id: 'p1', name: 'Alice', isHost: true },
        { id: 'p2', name: 'Bob', isHost: false },
      ],
      BLITZ_RULES,
    );
    const started = startRound(lobby);
    if (!started.ok) throw new Error(started.error);

    let s = started.state;
    expect(s.rules.turnTimerSeconds).toBe(15);
    expect(s.rules.targetScore).toBe(50);

    // Flip 2 cards each -> still INITIAL_FLIP in Blitz Mode (needs 4!)
    for (const [pid, idx] of [
      ['p1', 0],
      ['p1', 1],
      ['p2', 0],
      ['p2', 1],
    ] as const) {
      const r = applyIntent(s, pid, { type: 'FLIP_INITIAL', index: idx });
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    expect(s.phase).toBe('INITIAL_FLIP');

    // Flip cards 3 and 4 each -> transitions to PLAYING!
    for (const [pid, idx] of [
      ['p1', 2],
      ['p1', 3],
      ['p2', 2],
      ['p2', 3],
    ] as const) {
      const r = applyIntent(s, pid, { type: 'FLIP_INITIAL', index: idx });
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    expect(s.phase).toBe('PLAYING');
  });

  it('activates a Magic Card power when flipped face-up on your own board during your turn', () => {
    const state = setupPlayingTwoPlayer({ ...CLASSIC_RULES, specialCards: true });
    const alice = state.players.find((p) => p.id === 'p1')!;
    // Place a face-down Freeze Shield card already on Alice's board at index 5
    alice.grid[5] = makeCard('board-freeze', 0, false, 'freeze');
    state.deck.push(makeCard('normal-deck', 9, false));

    const d = applyIntent(state, 'p1', { type: 'DRAW_DECK' });
    if (!d.ok) throw new Error(d.error);
    const disc = applyIntent(d.state, 'p1', { type: 'DISCARD_DRAWN' });
    if (!disc.ok) throw new Error(disc.error);
    expect(disc.state.turnStep).toBe('FLIP_AFTER_DISCARD');

    // Flip the face-down Freeze Shield on Alice's board -> must enter RESOLVE_FREEZE!
    const flipped = applyIntent(disc.state, 'p1', { type: 'FLIP_CARD', index: 5 });
    expect(flipped.ok).toBe(true);
    if (!flipped.ok) return;
    expect(flipped.state.turnStep).toBe('RESOLVE_FREEZE');
  });
});
