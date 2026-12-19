import type { GameState, PlayerViewState, SanitizedCard } from './types';

/**
 * Produces an anti-cheat sanitized projection of the canonical GameState for a
 * specific viewer. Face-down cards NEVER include their value or action unless
 * the viewer is currently using the Peek action on that exact slot.
 */
export function sanitizeStateForPlayer(
  state: GameState,
  viewerId: string,
): PlayerViewState {
  const peekIndices =
    state.activePeek && state.activePeek.playerId === viewerId
      ? new Set(state.activePeek.indices)
      : null;

  const isViewerCurrent = state.players[state.currentPlayerIndex]?.id === viewerId;

  return {
    viewerId,
    phase: state.phase,
    roundNumber: state.roundNumber,
    rules: { ...state.rules },
    players: state.players.map((p) => {
      let visibleSum = 0;
      const sanitizedGrid: (SanitizedCard | null)[] = p.grid.map((card, idx) => {
        if (!card) return null;
        if (card.faceUp) {
          visibleSum += card.value;
          return {
            id: card.id,
            value: card.value,
            action: card.action,
            faceUp: true,
          };
        }
        const isPeekedByViewer = p.id === viewerId && (peekIndices?.has(idx) ?? false);
        if (isPeekedByViewer) {
          return {
            id: card.id,
            value: card.value,
            action: card.action,
            faceUp: false,
            peeked: true,
          };
        }
        return {
          id: card.id,
          value: null,
          action: null,
          faceUp: false,
        };
      });

      return {
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        isBot: Boolean(p.isBot),
        grid: sanitizedGrid,
        frozenColumns: [...p.frozenColumns],
        roundScores: [...p.roundScores],
        totalScore: p.totalScore,
        initialFlipsDone: p.initialFlipsDone,
        connected: p.connected,
        visibleSum,
      };
    }),
    currentPlayerIndex: state.currentPlayerIndex,
    turnStep: state.turnStep,
    deckCount: state.deck.length,
    discardTop: state.discardPile[state.discardPile.length - 1] ?? null,
    discardCount: state.discardPile.length,
    drawnCard:
      state.drawnCard && (isViewerCurrent || state.drawnFrom === 'discard')
        ? { ...state.drawnCard }
        : null,
    drawnFrom: state.drawnFrom,
    endingPlayerId: state.endingPlayerId,
    pendingSwapOwnIndex: isViewerCurrent ? state.pendingSwapOwnIndex : null,
    peekRemaining:
      state.activePeek && state.activePeek.playerId === viewerId
        ? state.activePeek.remaining
        : 0,
    lastEvent: state.lastEvent,
    lastRoundSummary: state.lastRoundSummary,
    winnerId: state.winnerId,
    turnStartedAt: state.turnStartedAt,
  };
}
