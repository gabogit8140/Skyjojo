import type { RamiCard } from '../../engine/rami/types';

/**
 * Move `fromId` to the position currently occupied by `toId` inside `ids`.
 * Returns the original array reference if either ID is missing or identical.
 */
export function reorderCardIds(ids: string[], fromId: string, toId: string): string[] {
  if (fromId === toId) return ids;
  const fromIdx = ids.indexOf(fromId);
  const toIdx = ids.indexOf(toId);
  if (fromIdx < 0 || toIdx < 0) return ids;
  const next = [...ids];
  const [moved] = next.splice(fromIdx, 1);
  if (moved === undefined) return ids;
  next.splice(toIdx, 0, moved);
  return next;
}

/**
 * Order a Rami hand according to a user-maintained manual card ID sequence.
 * Cards removed from hand are skipped; newly drawn cards are appended at the end.
 */
export function applyManualOrder(hand: RamiCard[], manualOrder: string[]): RamiCard[] {
  const byId = new Map<string, RamiCard>();
  for (const card of hand) {
    byId.set(card.id, card);
  }
  const ordered: RamiCard[] = [];
  const seen = new Set<string>();
  for (const id of manualOrder) {
    const card = byId.get(id);
    if (card && !seen.has(id)) {
      ordered.push(card);
      seen.add(id);
    }
  }
  for (const card of hand) {
    if (!seen.has(card.id)) {
      ordered.push(card);
    }
  }
  return ordered;
}
