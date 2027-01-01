import { cardHandValue, evaluateMeld } from './melds';
import type { RamiCard, RamiGameState } from './types';

export interface RamiSuggestion {
  label: string;
  cardIds: string[];
  points: number;
  isPureRun: boolean;
}

/**
 * Finds all valid meld suggestions currently available in a player's hand,
 * prioritizing strict pure runs (tierce franche) when the player hasn't opened yet.
 */
export function findRamiSuggestions(
  state: RamiGameState,
  hand: readonly RamiCard[],
  opened: boolean,
): RamiSuggestion[] {
  const suggestions: RamiSuggestion[] = [];
  const seenKeys = new Set<string>();

  const pushIfValid = (cards: RamiCard[]) => {
    const evaluated = evaluateMeld(cards);
    if (!evaluated) return;
    const key = cards
      .map((c) => c.id)
      .sort()
      .join('|');
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    suggestions.push({
      label: evaluated.kind === 'run' ? 'Suite' : 'Brelan',
      cardIds: cards.map((c) => c.id),
      points: evaluated.points,
      isPureRun: evaluated.isPureRun,
    });
  };

  // 1. Pure same-suit runs (3+ consecutive natural cards, no Joker)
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
      let end = i + 2;
      while (end < sorted.length && sorted[end]!.rank === sorted[end - 1]!.rank + 1) {
        if (end - i >= 2) {
          pushIfValid(sorted.slice(i, end + 1));
        }
        end += 1;
      }
    }
    // Check Q-K-A (Ace high)
    const q = uniq.get(12);
    const k = uniq.get(13);
    const a = uniq.get(1);
    if (q && k && a) pushIfValid([q, k, a]);
  }

  // 2. Sets of 3–4 natural cards of distinct suits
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
    if (group.length >= 3) pushIfValid(group.slice(0, 3));
    if (group.length >= 4) pushIfValid(group.slice(0, 4));
  }

  // 3. Sets of 2 naturals + 1 Joker
  const joker = hand.find((c) => c.isJoker);
  if (joker) {
    for (const group of byRank.values()) {
      if (group.length === 2) {
        pushIfValid([group[0]!, group[1]!, joker]);
      }
    }
    // 2 cards of same suit with gap <= 2 + Joker
    for (const suitCards of bySuit.values()) {
      const uniq = Array.from(new Map(suitCards.map((c) => [c.rank, c])).values()).sort(
        (a, b) => a.rank - b.rank,
      );
      for (let i = 0; i + 1 < uniq.length; i += 1) {
        const diff = uniq[i + 1]!.rank - uniq[i]!.rank;
        if (diff === 1 || diff === 2) {
          pushIfValid([uniq[i]!, uniq[i + 1]!, joker]);
        }
      }
    }
  }

  const hasStagedPure = state.stagedMelds.some((m) => m.isPureRun);
  suggestions.sort((a, b) => {
    if (!opened && !hasStagedPure && a.isPureRun !== b.isPureRun) {
      return a.isPureRun ? -1 : 1;
    }
    return b.points - a.points;
  });

  return suggestions;
}

/** Picks the highest-penalty non-Joker card to discard when no meld is ready */
export function findSuggestedDiscard(hand: readonly RamiCard[]): RamiCard | null {
  if (hand.length === 0) return null;
  const sorted = [...hand].sort((a, b) => cardHandValue(b) - cardHandValue(a));
  return sorted.find((c) => !c.isJoker) ?? sorted[0] ?? null;
}
