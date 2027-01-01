import { shuffleCards } from '../deck';
import type { RamiCard, RamiSuit } from './types';

export const RAMI_SUITS: readonly RamiSuit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

function createOpaqueRamiId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `rm-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Official 108-card French Rami deck:
 * 2 standard 52-card decks + 4 Jokers.
 */
export function createRamiDeck(): RamiCard[] {
  const cards: RamiCard[] = [];

  for (let deckIdx = 0; deckIdx < 2; deckIdx += 1) {
    for (const suit of RAMI_SUITS) {
      for (let rank = 1; rank <= 13; rank += 1) {
        cards.push({
          id: createOpaqueRamiId(),
          rank,
          suit,
          isJoker: false,
        });
      }
    }
    cards.push({ id: createOpaqueRamiId(), rank: 0, suit: null, isJoker: true });
    cards.push({ id: createOpaqueRamiId(), rank: 0, suit: null, isJoker: true });
  }

  return shuffleCards(cards);
}

export function cardRankLabel(rank: number, isJoker = false): string {
  if (isJoker) return '🃏';
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

export function suitGlyph(suit: RamiSuit | null): string {
  switch (suit) {
    case 'spades':
      return '♠';
    case 'hearts':
      return '♥';
    case 'diamonds':
      return '♦';
    case 'clubs':
      return '♣';
    default:
      return '★';
  }
}

export function isRedSuit(suit: RamiSuit | null): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}
