import type { RamiCard, RamiMeld } from './types';

/** Penalty value when remaining in hand at round end */
export function cardHandValue(card: RamiCard): number {
  if (card.isJoker) return 20;
  if (card.rank === 1) return 11;
  if (card.rank >= 10) return 10;
  return card.rank;
}

/** Point value of a card when counted inside a valid meld (Ace = 1 in A-2-3, 11 in Q-K-A) */
export function rankMeldValue(effectiveRank: number): number {
  if (effectiveRank === 1) return 1;
  if (effectiveRank === 14) return 11;
  if (effectiveRank >= 10) return 10;
  return effectiveRank;
}

export interface EvaluatedMeld {
  kind: 'run' | 'set';
  orderedCards: RamiCard[];
  effectiveRanks?: number[];
  /** STRICT rule: true ONLY when run has >= 3 cards and ZERO jokers */
  isPureRun: boolean;
  points: number;
}

function tryEvaluateSet(cards: readonly RamiCard[]): EvaluatedMeld | null {
  if (cards.length < 3 || cards.length > 4) return null;
  const naturals = cards.filter((c) => !c.isJoker);
  const jokers = cards.filter((c) => c.isJoker);
  if (naturals.length < 2) return null;
  if (jokers.length > 1) return null;

  const targetRank = naturals[0]!.rank;
  if (!naturals.every((c) => c.rank === targetRank)) return null;

  const suits = new Set(naturals.map((c) => c.suit));
  if (suits.size !== naturals.length) return null;

  const effectiveVal = targetRank === 1 ? 11 : Math.min(10, targetRank);
  return {
    kind: 'set',
    orderedCards: [...naturals, ...jokers],
    isPureRun: false,
    // Joker is worth 0 points inside a meld
    points: effectiveVal * naturals.length,
  };
}

function tryEvaluateRunWithAceHigh(
  cards: readonly RamiCard[],
  aceHigh: boolean,
): EvaluatedMeld | null {
  if (cards.length < 3) return null;
  const naturals = cards.filter((c) => !c.isJoker);
  const jokers = cards.filter((c) => c.isJoker);
  if (naturals.length < 2) return null;

  // All natural cards must share the same suit
  const suit = naturals[0]!.suit;
  if (!suit || !naturals.every((c) => c.suit === suit)) return null;

  const natMapped = naturals
    .map((c) => ({
      card: c,
      eff: c.rank === 1 && aceHigh ? 14 : c.rank,
    }))
    .sort((a, b) => a.eff - b.eff);

  // Reject duplicate ranks in a run
  for (let i = 1; i < natMapped.length; i += 1) {
    if (natMapped[i]!.eff === natMapped[i - 1]!.eff) return null;
  }

  // Count internal gaps between natural cards
  let gapsNeeded = 0;
  for (let i = 1; i < natMapped.length; i += 1) {
    gapsNeeded += natMapped[i]!.eff - natMapped[i - 1]!.eff - 1;
  }
  if (gapsNeeded > jokers.length) return null;

  const minEff = natMapped[0]!.eff;
  const maxEff = natMapped[natMapped.length - 1]!.eff;
  let extraJokers = jokers.length - gapsNeeded;

  // Place internal jokers first, then extend upward (up to 14), then downward (down to 1)
  const slots: Array<{ card: RamiCard; eff: number }> = [];
  let jokerCursor = 0;

  for (let i = 0; i < natMapped.length; i += 1) {
    const curr = natMapped[i]!;
    if (i > 0) {
      const prev = natMapped[i - 1]!;
      for (let r = prev.eff + 1; r < curr.eff; r += 1) {
        slots.push({ card: jokers[jokerCursor++]!, eff: r });
      }
    }
    slots.push(curr);
  }

  let highCursor = maxEff + 1;
  while (extraJokers > 0 && highCursor <= 14) {
    slots.push({ card: jokers[jokerCursor++]!, eff: highCursor++ });
    extraJokers -= 1;
  }

  let lowCursor = minEff - 1;
  while (extraJokers > 0 && lowCursor >= 1) {
    slots.unshift({ card: jokers[jokerCursor++]!, eff: lowCursor-- });
    extraJokers -= 1;
  }

  if (extraJokers > 0) return null;
  // Never wrap K-A-2 (enforced automatically because ranks stay within 1..14)
  if (slots.length !== cards.length) return null;

  // Joker is worth 0 points inside a meld
  const points = slots.reduce((sum, s) => sum + (s.card.isJoker ? 0 : rankMeldValue(s.eff)), 0);

  return {
    kind: 'run',
    orderedCards: slots.map((s) => s.card),
    effectiveRanks: slots.map((s) => s.eff),
    // STRICT TIERCE FRANCHE: >= 3 cards, ZERO jokers in the meld!
    isPureRun: jokers.length === 0 && slots.length >= 3,
    points,
  };
}

export function evaluateMeld(cards: readonly RamiCard[]): EvaluatedMeld | null {
  if (cards.length < 3) return null;
  const setEval = tryEvaluateSet(cards);
  if (setEval) return setEval;

  // Prefer Ace-high (Q-K-A) when both are valid (higher point total for opening)
  const highRun = tryEvaluateRunWithAceHigh(cards, true);
  const lowRun = tryEvaluateRunWithAceHigh(cards, false);
  if (highRun && lowRun) {
    return highRun.points >= lowRun.points ? highRun : lowRun;
  }
  return highRun ?? lowRun;
}

export function computeStagedOpeningStatus(
  stagedMelds: readonly RamiMeld[],
  threshold: number,
): { points: number; hasPureRun: boolean; canOpen: boolean } {
  let points = 0;
  let hasPureRun = false;

  for (const meld of stagedMelds) {
    const evaluated = evaluateMeld(meld.cards);
    if (evaluated) {
      points += evaluated.points;
      if (evaluated.isPureRun) {
        hasPureRun = true;
      }
    }
  }

  return {
    points,
    hasPureRun,
    canOpen: hasPureRun && points >= threshold,
  };
}

export function sortHandByRun(hand: readonly RamiCard[]): RamiCard[] {
  const suitOrder: Record<string, number> = {
    spades: 0,
    hearts: 1,
    diamonds: 2,
    clubs: 3,
  };
  return [...hand].sort((a, b) => {
    if (a.isJoker && b.isJoker) return 0;
    if (a.isJoker) return 1;
    if (b.isJoker) return -1;
    const sa = suitOrder[a.suit ?? ''] ?? 9;
    const sb = suitOrder[b.suit ?? ''] ?? 9;
    if (sa !== sb) return sa - sb;
    return a.rank - b.rank;
  });
}

export function sortHandBySet(hand: readonly RamiCard[]): RamiCard[] {
  const suitOrder: Record<string, number> = {
    spades: 0,
    hearts: 1,
    diamonds: 2,
    clubs: 3,
  };
  return [...hand].sort((a, b) => {
    if (a.isJoker && b.isJoker) return 0;
    if (a.isJoker) return 1;
    if (b.isJoker) return -1;
    if (a.rank !== b.rank) return a.rank - b.rank;
    return (suitOrder[a.suit ?? ''] ?? 9) - (suitOrder[b.suit ?? ''] ?? 9);
  });
}
