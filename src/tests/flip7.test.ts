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
});
