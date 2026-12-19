import {
  getInitialFlipsRequired,
  type Card,
  type GameState,
  type PlayerIntent,
  type PlayerState,
} from './types';

function findColumnClearSlot(player: PlayerState, candidate: Card): number | null {
  for (let col = 0; col < 4; col += 1) {
    const indices = [col, col + 4, col + 8];
    const cards = indices.map((idx) => ({ idx, card: player.grid[idx] ?? null }));
    if (cards.some((x) => x.card === null)) continue;

    const faceUpMatches = cards.filter(
      (x) => x.card !== null && x.card.faceUp,
    );
    if (faceUpMatches.length === 2) {
      const combined: Card[] = [
        faceUpMatches[0]!.card!,
        faceUpMatches[1]!.card!,
        candidate,
      ];
      const nonWild = combined.filter((c) => c.action !== 'wildcard');
      const targetVal = nonWild[0]?.value;
      const allMatch =
        nonWild.length === 0 || nonWild.every((c) => c.value === targetVal);
      if (allMatch) {
        const targetSlot = cards.find((x) => !faceUpMatches.includes(x));
        if (targetSlot) return targetSlot.idx;
      }
    }
  }
  return null;
}

function findHighestVisibleIndex(player: PlayerState): { index: number; value: number } | null {
  let bestIdx = -1;
  let bestVal = Number.NEGATIVE_INFINITY;
  player.grid.forEach((c, idx) => {
    if (c && c.faceUp && c.action !== 'wildcard' && c.action !== 'freeze' && c.value > bestVal) {
      bestVal = c.value;
      bestIdx = idx;
    }
  });
  return bestIdx >= 0 ? { index: bestIdx, value: bestVal } : null;
}

function findFirstFaceDownIndex(player: PlayerState): number | null {
  const idx = player.grid.findIndex((c) => c !== null && !c.faceUp);
  return idx >= 0 ? idx : null;
}

/**
 * 100% local, zero-API, zero-token heuristic AI for Skyjojo bots.
 * Hunts column clears, grabs low cards (<= 3), swaps high cards onto opponents,
 * and shields its best columns.
 */
export function computeBotIntent(state: GameState, botId: string): PlayerIntent | null {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot) return null;

  if (state.phase === 'INITIAL_FLIP') {
    if (bot.initialFlipsDone >= getInitialFlipsRequired(state.rules)) return null;
    const hidden = findFirstFaceDownIndex(bot);
    return hidden !== null ? { type: 'FLIP_INITIAL', index: hidden } : null;
  }

  if (state.phase !== 'PLAYING') return null;
  const active = state.players[state.currentPlayerIndex];
  if (!active || active.id !== botId) return null;

  switch (state.turnStep) {
    case 'DRAW': {
      const hasAnyCard = bot.grid.some((c) => c !== null);
      const top = state.discardPile[state.discardPile.length - 1] ?? null;
      if (top && hasAnyCard) {
        if (findColumnClearSlot(bot, top) !== null) {
          return { type: 'DRAW_DISCARD' };
        }
        if (top.action === 'wildcard' || top.action === 'freeze' || top.value <= 2) {
          return { type: 'DRAW_DISCARD' };
        }
        const highest = findHighestVisibleIndex(bot);
        if (top.value <= 4 && highest && highest.value >= 8) {
          return { type: 'DRAW_DISCARD' };
        }
      }
      return { type: 'DRAW_DECK' };
    }

    case 'DECIDE_DRAWN': {
      const drawn = state.drawnCard;
      if (!drawn) return null;

      // 1. Always take a column clear if available
      const clearIdx = findColumnClearSlot(bot, drawn);
      if (clearIdx !== null) {
        return { type: 'PLACE_DRAWN', index: clearIdx };
      }

      const highest = findHighestVisibleIndex(bot);
      const hidden = findFirstFaceDownIndex(bot);

      // 2. Always place special cards or great low cards
      if (drawn.action !== null || drawn.value <= 3) {
        if (highest && highest.value > drawn.value) {
          return { type: 'PLACE_DRAWN', index: highest.index };
        }
        if (hidden !== null) {
          return { type: 'PLACE_DRAWN', index: hidden };
        }
      }

      // 3. Medium card replaces high visible card
      if (highest && highest.value >= drawn.value + 3) {
        return { type: 'PLACE_DRAWN', index: highest.index };
      }

      // 4. If drawn from deck and not helpful, discard & flip
      if (state.drawnFrom === 'deck') {
        return { type: 'DISCARD_DRAWN' };
      }

      // Must place (taken from discard)
      if (highest) return { type: 'PLACE_DRAWN', index: highest.index };
      if (hidden !== null) return { type: 'PLACE_DRAWN', index: hidden };
      const anyIdx = bot.grid.findIndex((c) => c !== null);
      return anyIdx >= 0 ? { type: 'PLACE_DRAWN', index: anyIdx } : null;
    }

    case 'FLIP_AFTER_DISCARD': {
      const hidden = findFirstFaceDownIndex(bot);
      return hidden !== null ? { type: 'FLIP_CARD', index: hidden } : null;
    }

    case 'RESOLVE_SWAP_OWN': {
      const highest = findHighestVisibleIndex(bot);
      if (highest && highest.value >= 6) {
        return { type: 'SELECT_SWAP_OWN', index: highest.index };
      }
      return { type: 'SKIP_ACTION' };
    }

    case 'RESOLVE_SWAP_TARGET': {
      let bestTarget: { playerId: string; index: number; value: number } | null = null;
      for (const opp of state.players) {
        if (opp.id === botId) continue;
        for (let idx = 0; idx < opp.grid.length; idx += 1) {
          const c = opp.grid[idx];
          if (!c || !c.faceUp) continue;
          if (opp.frozenColumns.includes(idx % 4)) continue;
          if (!bestTarget || c.value < bestTarget.value) {
            bestTarget = { playerId: opp.id, index: idx, value: c.value };
          }
        }
      }
      if (bestTarget) {
        return {
          type: 'SELECT_SWAP_TARGET',
          targetPlayerId: bestTarget.playerId,
          targetIndex: bestTarget.index,
        };
      }
      return { type: 'SKIP_ACTION' };
    }

    case 'RESOLVE_PEEK':
      return { type: 'FINISH_PEEK' };

    case 'RESOLVE_FREEZE': {
      // Freeze the column with the lowest visible sum
      let bestCol = 0;
      let bestSum = Number.POSITIVE_INFINITY;
      for (let col = 0; col < 4; col += 1) {
        if (bot.frozenColumns.includes(col)) continue;
        const sum = [col, col + 4, col + 8].reduce((acc, idx) => {
          const c = bot.grid[idx];
          return acc + (c && c.faceUp ? c.value : 5);
        }, 0);
        if (sum < bestSum) {
          bestSum = sum;
          bestCol = col;
        }
      }
      return { type: 'FREEZE_COLUMN', col: bestCol };
    }
  }
}
