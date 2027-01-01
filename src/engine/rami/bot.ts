import { cardHandValue, computeStagedOpeningStatus, evaluateMeld } from './melds';
import type { RamiCard, RamiGameState, RamiIntent } from './types';

function findPureRun(hand: readonly RamiCard[]): RamiCard[] | null {
  const bySuit = new Map<string, RamiCard[]>();
  for (const c of hand) {
    if (c.isJoker || !c.suit) continue;
    const list = bySuit.get(c.suit) ?? [];
    list.push(c);
    bySuit.set(c.suit, list);
  }
  for (const suitCards of bySuit.values()) {
    const uniq = new Map<number, RamiCard>();
    for (const c of suitCards) {
      if (!uniq.has(c.rank)) uniq.set(c.rank, c);
    }
    const sorted = Array.from(uniq.values()).sort((a, b) => a.rank - b.rank);
    for (let i = 0; i + 2 < sorted.length; i += 1) {
      const slice = sorted.slice(i, i + 3);
      if (slice[1]!.rank === slice[0]!.rank + 1 && slice[2]!.rank === slice[1]!.rank + 1) {
        return slice;
      }
    }
    // Check Q-K-A
    const q = uniq.get(12);
    const k = uniq.get(13);
    const a = uniq.get(1);
    if (q && k && a) return [q, k, a];
  }
  return null;
}

function findSet(hand: readonly RamiCard[]): RamiCard[] | null {
  const byRank = new Map<number, RamiCard[]>();
  for (const c of hand) {
    if (c.isJoker || !c.suit) continue;
    const list = byRank.get(c.rank) ?? [];
    if (!list.some((x) => x.suit === c.suit)) {
      list.push(c);
    }
    byRank.set(c.rank, list);
  }
  for (const group of byRank.values()) {
    if (group.length >= 3) return group.slice(0, 3);
  }
  return null;
}

export function computeRamiBotIntent(
  state: RamiGameState,
  botId: string,
): RamiIntent | null {
  if (state.phase !== 'PLAYING') return null;
  const bot = state.players[state.currentPlayerIndex];
  if (!bot || bot.id !== botId) return null;

  if (state.turnStep === 'DRAW') {
    return { type: 'DRAW_DECK' };
  }

  // If staged opening is already valid, confirm it!
  if (!bot.opened && state.stagedMelds.length > 0) {
    const status = computeStagedOpeningStatus(
      state.stagedMelds,
      state.config.openingThreshold,
    );
    if (status.canOpen) {
      return { type: 'CONFIRM_OPENING' };
    }
    const anotherRun = findPureRun(bot.hand);
    if (anotherRun) {
      return { type: 'STAGE_MELD', cardIds: anotherRun.map((c) => c.id) };
    }
    const anotherSet = findSet(bot.hand);
    if (anotherSet) {
      return { type: 'STAGE_MELD', cardIds: anotherSet.map((c) => c.id) };
    }
    return { type: 'CANCEL_STAGED' };
  }

  if (bot.opened) {
    // Try extending any existing meld with a single card
    for (const c of bot.hand) {
      for (const m of state.melds) {
        if (evaluateMeld([...m.cards, c])) {
          return { type: 'EXTEND_MELD', meldId: m.id, cardId: c.id };
        }
      }
    }
    // Try laying down a new run or set
    const run = findPureRun(bot.hand);
    if (run) return { type: 'STAGE_MELD', cardIds: run.map((c) => c.id) };
    const set = findSet(bot.hand);
    if (set) return { type: 'STAGE_MELD', cardIds: set.map((c) => c.id) };
  } else {
    // Not opened yet: check if we have a pure run (+ optional sets) meeting threshold
    const pureRun = findPureRun(bot.hand);
    if (pureRun) {
      const rest = bot.hand.filter((c) => !pureRun.some((r) => r.id === c.id));
      const set = findSet(rest);
      const pts =
        (evaluateMeld(pureRun)?.points ?? 0) + (set ? (evaluateMeld(set)?.points ?? 0) : 0);
      if (pts >= state.config.openingThreshold) {
        return { type: 'STAGE_MELD', cardIds: pureRun.map((c) => c.id) };
      }
    }
  }

  // Otherwise discard highest penalty non-joker card
  const sorted = [...bot.hand].sort((a, b) => cardHandValue(b) - cardHandValue(a));
  const nonJoker = sorted.find((c) => !c.isJoker) ?? sorted[0];
  return nonJoker ? { type: 'DISCARD', cardId: nonJoker.id } : null;
}
