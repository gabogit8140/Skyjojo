import type { Card, CardAction, RuleConfig } from './types';

function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const array = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  let value = 0;
  do {
    crypto.getRandomValues(array);
    value = array[0] ?? 0;
  } while (value >= limit);
  return value % maxExclusive;
}

export function shuffleCards<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = cryptoRandomInt(i + 1);
    const temp = copy[i];
    copy[i] = copy[j] as T;
    copy[j] = temp as T;
  }
  return copy;
}

const CLASSIC_DISTRIBUTION: ReadonlyArray<{ value: number; count: number }> = [
  { value: -2, count: 5 },
  { value: -1, count: 10 },
  { value: 0, count: 15 },
  { value: 1, count: 10 },
  { value: 2, count: 10 },
  { value: 3, count: 10 },
  { value: 4, count: 10 },
  { value: 5, count: 10 },
  { value: 6, count: 10 },
  { value: 7, count: 10 },
  { value: 8, count: 10 },
  { value: 9, count: 10 },
  { value: 10, count: 10 },
  { value: 11, count: 10 },
  { value: 12, count: 10 },
];

const SPECIAL_DISTRIBUTION: ReadonlyArray<{
  action: CardAction;
  value: number;
  count: number;
}> = [
  { action: 'wildcard', value: 0, count: 4 },
  { action: 'swap', value: 2, count: 3 },
  { action: 'peek', value: 1, count: 3 },
  { action: 'freeze', value: 0, count: 2 },
];

function createOpaqueCardId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createDeck(rules: RuleConfig): Card[] {
  const cards: Card[] = [];

  for (const entry of CLASSIC_DISTRIBUTION) {
    for (let i = 0; i < entry.count; i += 1) {
      cards.push({
        id: `c-${createOpaqueCardId()}`,
        value: entry.value,
        action: null,
        faceUp: false,
      });
    }
  }

  if (rules.specialCards) {
    for (const entry of SPECIAL_DISTRIBUTION) {
      for (let i = 0; i < entry.count; i += 1) {
        cards.push({
          id: `c-${createOpaqueCardId()}`,
          value: entry.value,
          action: entry.action,
          faceUp: false,
        });
      }
    }
  }

  return shuffleCards(cards);
}
