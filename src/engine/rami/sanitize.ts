import type { RamiCard, RamiGameState } from './types';

function hiddenPlaceholder(id: string): RamiCard {
  return {
    id: `hidden-${id}`,
    rank: 0,
    suit: null,
    isJoker: false,
  };
}

/**
 * Anti-cheat projection of a RamiGameState for a specific player:
 * preserves opponent hand counts and deck count without leaking card identities.
 */
export function sanitizeRamiStateForPlayer(
  state: RamiGameState,
  viewerId: string,
): RamiGameState {
  const activePlayer = state.players[state.currentPlayerIndex];
  const isViewerActive = viewerId === activePlayer?.id;
  return {
    ...state,
    lastDrawnCardId: isViewerActive ? state.lastDrawnCardId ?? null : null,
    deck: state.deck.map((_, i) => hiddenPlaceholder(`d-${i}`)),
    players: state.players.map((p) => ({
      ...p,
      hand:
        p.id === viewerId
          ? p.hand.map((c) => ({ ...c }))
          : p.hand.map((_, i) => hiddenPlaceholder(`${p.id}-${i}`)),
    })),
    melds: state.melds.map((m) => ({
      ...m,
      cards: m.cards.map((c) => ({ ...c })),
    })),
    // Privacy: staged (trial) melds before opening confirmation are ONLY visible to the active player
    stagedMelds: isViewerActive
      ? state.stagedMelds.map((m) => ({
          ...m,
          cards: m.cards.map((c) => ({ ...c })),
        }))
      : [],
    stagedOpening: isViewerActive ? state.stagedOpening : false,
    lastEvent:
      !isViewerActive && state.stagedOpening && activePlayer
        ? `${activePlayer.name} is thinking…`
        : state.lastEvent,
  };
}
