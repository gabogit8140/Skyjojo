import { shuffleCards } from '../deck';
import type { Flip7Action, Flip7Card, Flip7Magic, Flip7Modifier } from './types';

function createOpaqueFlip7Id(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `f7-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

const MODIFIERS: readonly Flip7Modifier[] = ['+2', '+4', '+6', '+8', '+10', 'x2'];
const ACTIONS: ReadonlyArray<{ action: Flip7Action; count: number }> = [
  { action: 'freeze', count: 3 },
  { action: 'flip3', count: 3 },
  { action: 'second_chance', count: 3 },
];
const MAGICS: ReadonlyArray<{ magic: Flip7Magic; count: number }> = [
  { magic: 'oracle', count: 2 },
  { magic: 'wild', count: 2 },
  { magic: 'lucky_bonus', count: 2 },
  { magic: 'swap_high', count: 2 },
];

/**
 * Official 94-card Flip 7 deck (+ 8 optional Magic Cards = 102 total):
 * - Numbers (79): one 0, one 1, two 2s, ..., twelve 12s
 * - Modifiers (6): +2, +4, +6, +8, +10, x2
 * - Actions (9): 3x Freeze, 3x Flip Three, 3x Second Chance
 * - Magic (8 optional): 2x Oracle, 2x Wild, 2x Lucky +5, 2x Swap High
 */
export function createFlip7Deck(magicEnabled = false): Flip7Card[] {
  const cards: Flip7Card[] = [];

  cards.push({ id: createOpaqueFlip7Id(), kind: 'number', value: 0 });
  for (let value = 1; value <= 12; value += 1) {
    for (let copy = 0; copy < value; copy += 1) {
      cards.push({ id: createOpaqueFlip7Id(), kind: 'number', value });
    }
  }

  for (const modifier of MODIFIERS) {
    cards.push({ id: createOpaqueFlip7Id(), kind: 'modifier', modifier });
  }

  for (const entry of ACTIONS) {
    for (let i = 0; i < entry.count; i += 1) {
      cards.push({ id: createOpaqueFlip7Id(), kind: 'action', action: entry.action });
    }
  }

  if (magicEnabled) {
    for (const entry of MAGICS) {
      for (let i = 0; i < entry.count; i += 1) {
        cards.push({ id: createOpaqueFlip7Id(), kind: 'magic', magic: entry.magic });
      }
    }
  }

  return shuffleCards(cards);
}
