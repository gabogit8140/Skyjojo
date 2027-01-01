import { describe, expect, it } from 'vitest';
import { computeFlip7BotIntent } from '../engine/flip7/bot';
import { createFlip7Deck } from '../engine/flip7/deck';
import {
  applyFlip7Intent,
  computeFlip7RoundScore,
  createFlip7Game,
  FLIP7_BONUS_POINTS,
} from '../engine/flip7/rules';

describe('Flip 7 Engine', () => {
  it('creates the exact official 94-card deck with opaque IDs', () => {
    const deck = createFlip7Deck();
    expect(deck).toHaveLength(94);

    const numCounts = new Map<number, number>();
    let modCount = 0;
    let actionCount = 0;
    const ids = new Set<string>();

    for (const card of deck) {
      ids.add(card.id);
      if (card.kind === 'number') {
        numCounts.set(card.value, (numCounts.get(card.value) ?? 0) + 1);
      } else if (card.kind === 'modifier') {
        modCount += 1;
      } else {
        actionCount += 1;
      }
    }

    expect(ids.size).toBe(94);
    expect(numCounts.get(0)).toBe(1);
    for (let v = 1; v <= 12; v += 1) {
      expect(numCounts.get(v)).toBe(v);
    }
    expect(modCount).toBe(6);
    expect(actionCount).toBe(9);
  });

  it('scores x2 on number cards only, plus flat modifiers and +15 Flip 7 bonus', () => {
    const game = createFlip7Game([
      { id: 'p1', name: 'Alice', isHost: true },
      { id: 'p2', name: 'Bob', isHost: false },
    ]);
    const p1 = game.players[0]!;
    p1.numbers = [1, 2, 3, 4, 5, 6, 7]; // sum = 28
    p1.modifiers = ['x2', '+10'];
    p1.luckyBonus = 0;
    p1.achievedFlip7 = true;
    p1.status = 'active';
    // (28 * 2) + 10 + 15 = 81
    expect(computeFlip7RoundScore(p1)).toBe(56 + 10 + FLIP7_BONUS_POINTS);

    p1.status = 'busted';
    expect(computeFlip7RoundScore(p1)).toBe(0);
  });

  it('saves a player from busting with Second Chance and triggers Flip 7 round end on 7 unique numbers', () => {
    const game = createFlip7Game([
      { id: 'p1', name: 'Alice', isHost: true },
      { id: 'p2', name: 'Bob', isHost: false },
    ]);
    const p1 = game.players[0]!;
    p1.numbers = [1, 2, 3, 4, 5, 6];
    p1.modifiers = [];
    p1.luckyBonus = 0;
    p1.secondChance = true;
    p1.status = 'active';
    game.currentPlayerIndex = 0;

    // Duplicate 6 should be absorbed by Second Chance!
    game.deck = [{ id: 'dup-6', kind: 'number', value: 6 }];
    const savedRes = applyFlip7Intent(game, 'p1', { type: 'HIT' });
    expect(savedRes.ok).toBe(true);
    if (!savedRes.ok) return;
    expect(savedRes.state.players[0]!.secondChance).toBe(false);
    expect(savedRes.state.players[0]!.status).toBe('active');

    // Now draw 7 -> 7 unique numbers -> instant FLIP 7 round end!
    savedRes.state.currentPlayerIndex = 0;
    savedRes.state.deck = [{ id: 'num-7', kind: 'number', value: 7 }];
    const f7Res = applyFlip7Intent(savedRes.state, 'p1', { type: 'HIT' });
    expect(f7Res.ok).toBe(true);
    if (!f7Res.ok) return;
    expect(f7Res.state.phase).toBe('ROUND_END');
    expect(f7Res.state.lastRoundSummary?.flip7PlayerId).toBe('p1');
    expect(f7Res.state.players[0]!.totalScore).toBe(28 + FLIP7_BONUS_POINTS);
  });

  it('handles Freeze action card targeting and returns valid bot intents', () => {
    const game = createFlip7Game([
      { id: 'p1', name: 'Alice', isHost: true },
      { id: 'p2', name: 'Bob', isHost: false, isBot: true },
    ]);
    // Ensure deterministic active state regardless of random opening deal (e.g. starter Freeze)
    game.players[0]!.status = 'active';
    game.players[1]!.status = 'active';
    game.currentPlayerIndex = 0;
    game.deck = [{ id: 'act-frz', kind: 'action', action: 'freeze' }];

    const hitRes = applyFlip7Intent(game, 'p1', { type: 'HIT' });
    expect(hitRes.ok).toBe(true);
    if (!hitRes.ok) return;
    expect(hitRes.state.pendingAction?.action).toBe('freeze');

    const freezeRes = applyFlip7Intent(hitRes.state, 'p1', {
      type: 'SELECT_ACTION_TARGET',
      targetPlayerId: 'p2',
    });
    expect(freezeRes.ok).toBe(true);
    if (!freezeRes.ok) return;
    expect(freezeRes.state.players[1]!.status).toBe('frozen');

    // Bot returns null when frozen
    expect(computeFlip7BotIntent(freezeRes.state, 'p2')).toBeNull();
  });

  it('creates 102-card Magic deck and resolves Wild, Oracle (keep-turn), Lucky +5, and Swap High', () => {
    const magicDeck = createFlip7Deck(true);
    expect(magicDeck).toHaveLength(102);
    expect(magicDeck.filter((c) => c.kind === 'magic')).toHaveLength(8);

    const game = createFlip7Game(
      [
        { id: 'p1', name: 'Alice', isHost: true },
        { id: 'p2', name: 'Bob', isHost: false },
      ],
      200,
      true,
    );
    const p1 = game.players[0]!;
    const p2 = game.players[1]!;
    p1.numbers = [1, 2, 3, 4, 5, 6];
    p1.wildCount = 0;
    p1.luckyBonus = 0;
    p1.modifiers = [];
    p1.secondChance = false;
    p1.status = 'active';
    p2.numbers = [12];
    p2.status = 'active';
    game.currentPlayerIndex = 0;

    // 1. Oracle keeps the turn and reveals top 2 cards
    game.deck = [
      { id: 'n-8', kind: 'number', value: 8 },
      { id: 'n-9', kind: 'number', value: 9 },
      { id: 'm-oracle', kind: 'magic', magic: 'oracle' },
    ];
    const oracleRes = applyFlip7Intent(game, 'p1', { type: 'HIT' });
    expect(oracleRes.ok).toBe(true);
    if (!oracleRes.ok) return;
    expect(oracleRes.state.currentPlayerIndex).toBe(0);
    expect(oracleRes.state.peekedTop).toHaveLength(2);

    // 2. Lucky +5 adds flat +5 bonus (not doubled by x2)
    oracleRes.state.deck = [{ id: 'm-lucky', kind: 'magic', magic: 'lucky_bonus' }];
    oracleRes.state.players[0]!.modifiers = ['x2'];
    const luckyRes = applyFlip7Intent(oracleRes.state, 'p1', { type: 'HIT' });
    expect(luckyRes.ok).toBe(true);
    if (!luckyRes.ok) return;
    expect(luckyRes.state.players[0]!.luckyBonus).toBe(5);
    // (1+2+3+4+5+6)*2 + 5 = 47
    expect(computeFlip7RoundScore(luckyRes.state.players[0]!)).toBe(47);

    // 3. Swap High swaps Alice's 1 with Bob's 12
    luckyRes.state.currentPlayerIndex = 0;
    luckyRes.state.deck = [{ id: 'm-swap', kind: 'magic', magic: 'swap_high' }];
    const swapRes = applyFlip7Intent(luckyRes.state, 'p1', { type: 'HIT' });
    expect(swapRes.ok).toBe(true);
    if (!swapRes.ok) return;
    expect(swapRes.state.players[0]!.numbers).toContain(12);
    expect(swapRes.state.players[1]!.numbers).toContain(1);

    // 4. Wild completes Flip 7 immediately!
    swapRes.state.currentPlayerIndex = 0;
    swapRes.state.deck = [{ id: 'm-wild', kind: 'magic', magic: 'wild' }];
    const wildRes = applyFlip7Intent(swapRes.state, 'p1', { type: 'HIT' });
    expect(wildRes.ok).toBe(true);
    if (!wildRes.ok) return;
    expect(wildRes.state.phase).toBe('ROUND_END');
    expect(wildRes.state.lastRoundSummary?.flip7PlayerId).toBe('p1');
  });

  it('DEEP FUZZ AUDIT: 50 full bot-vs-bot Flip 7 games (Magic ON & OFF) terminate cleanly with no errors', () => {
    for (let g = 0; g < 50; g += 1) {
      let state = createFlip7Game(
        [
          { id: 'b1', name: 'Bot 1', isHost: true, isBot: true },
          { id: 'b2', name: 'Bot 2', isHost: false, isBot: true },
          { id: 'b3', name: 'Bot 3', isHost: false, isBot: true },
          { id: 'b4', name: 'Bot 4', isHost: false, isBot: true },
        ],
        200,
        g % 2 === 0,
      );

      let steps = 0;
      while (state.phase !== 'GAME_END' && steps < 2000) {
        steps += 1;
        if (state.phase === 'ROUND_END') {
          const next = applyFlip7Intent(state, 'b1', { type: 'START_NEXT_ROUND' });
          expect(next.ok).toBe(true);
          if (!next.ok) break;
          state = next.state;
          continue;
        }
        const actorId = state.pendingAction
          ? state.pendingAction.actorId
          : state.players[state.currentPlayerIndex]!.id;
        const intent = computeFlip7BotIntent(state, actorId);
        expect(intent).not.toBeNull();
        if (!intent) break;
        const res = applyFlip7Intent(state, actorId, intent);
        expect(res.ok).toBe(true);
        if (!res.ok) break;
        state = res.state;
      }

      expect(state.phase).toBe('GAME_END');
      expect(state.winnerId).not.toBeNull();
      for (const p of state.players) {
        expect(Number.isFinite(p.totalScore)).toBe(true);
        expect(p.totalScore).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
