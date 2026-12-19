import { createDeck, shuffleCards } from './deck';
import {
  getInitialFlipsRequired,
  type Card,
  type EngineResult,
  type GameState,
  type PlayerIntent,
  type PlayerState,
  type RoundSummary,
  type RuleConfig,
} from './types';

export interface LobbyPlayerSeed {
  id: string;
  name: string;
  isHost: boolean;
  isBot?: boolean;
}

export function createLobbyGameState(
  players: readonly LobbyPlayerSeed[],
  rules: RuleConfig,
): GameState {
  return {
    phase: 'LOBBY',
    roundNumber: 0,
    rules: { ...rules },
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      isHost: p.isHost,
      isBot: Boolean(p.isBot),
      grid: [],
      frozenColumns: [],
      roundScores: [],
      totalScore: 0,
      initialFlipsDone: 0,
      connected: true,
    })),
    currentPlayerIndex: 0,
    turnStep: 'DRAW',
    deck: [],
    discardPile: [],
    drawnCard: null,
    drawnFrom: null,
    endingPlayerId: null,
    finalTurnsTaken: [],
    pendingSwapOwnIndex: null,
    activePeek: null,
    lastEvent: 'Waiting in lobby',
    lastRoundSummary: null,
    winnerId: null,
    turnStartedAt: Date.now(),
  };
}

export function startRound(prev: GameState): EngineResult {
  if (prev.players.length < 2 || prev.players.length > 8) {
    return { ok: false, error: 'Skyjojo requires between 2 and 8 players.' };
  }

  const deck = createDeck(prev.rules);
  // Cryptographically randomize player turn order at the start of every round
  const orderedPlayers = shuffleCards(prev.players);
  const players: PlayerState[] = orderedPlayers.map((p) => {
    const grid: (Card | null)[] = [];
    for (let i = 0; i < 12; i += 1) {
      const card = deck.pop();
      if (!card) {
        throw new Error('Deck exhausted while dealing');
      }
      grid.push({ ...card, faceUp: false });
    }
    return {
      ...p,
      grid,
      frozenColumns: [],
      initialFlipsDone: 0,
    };
  });

  const firstDiscard = deck.pop();
  if (!firstDiscard) {
    return { ok: false, error: 'Deck exhausted before initial discard.' };
  }
  firstDiscard.faceUp = true;

  return {
    ok: true,
    state: {
      ...prev,
      phase: 'INITIAL_FLIP',
      roundNumber: prev.roundNumber + 1,
      players,
      currentPlayerIndex: 0,
      turnStep: 'DRAW',
      deck,
      discardPile: [firstDiscard],
      drawnCard: null,
      drawnFrom: null,
      endingPlayerId: null,
      finalTurnsTaken: [],
      pendingSwapOwnIndex: null,
      activePeek: null,
      lastEvent: `Round ${prev.roundNumber + 1} started! Flip ${getInitialFlipsRequired(prev.rules)} cards to begin.`,
      lastRoundSummary: null,
      winnerId: null,
      turnStartedAt: Date.now(),
    },
  };
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    rules: { ...state.rules },
    players: state.players.map((p) => ({
      ...p,
      grid: p.grid.map((c) => (c ? { ...c } : null)),
      frozenColumns: [...p.frozenColumns],
      roundScores: [...p.roundScores],
    })),
    deck: state.deck.map((c) => ({ ...c })),
    discardPile: state.discardPile.map((c) => ({ ...c })),
    drawnCard: state.drawnCard ? { ...state.drawnCard } : null,
    finalTurnsTaken: [...state.finalTurnsTaken],
    activePeek: state.activePeek
      ? { ...state.activePeek, indices: [...state.activePeek.indices] }
      : null,
  };
}

function cardsMatchForClear(cards: readonly Card[]): boolean {
  if (cards.some((c) => !c.faceUp)) return false;
  const nonWild = cards.filter((c) => c.action !== 'wildcard');
  if (nonWild.length === 0) return true;
  const target = nonWild[0]?.value;
  return nonWild.every((c) => c.value === target);
}

export function applyClears(player: PlayerState, discardPile: Card[], rules: RuleConfig): number {
  const groupsToClear: number[][] = [];

  // Check 4 vertical columns (3 cards each)
  for (let col = 0; col < 4; col += 1) {
    const indices = [col, col + 4, col + 8];
    const cards = indices.map((idx) => player.grid[idx] ?? null);
    if (cards.every((c): c is Card => c !== null) && cardsMatchForClear(cards)) {
      groupsToClear.push(indices);
    }
  }

  // Optional: check 3 horizontal rows (4 cards each) against pre-clear board state
  // so a simultaneous cross (column + row) clears both!
  if (rules.rowClear) {
    for (let row = 0; row < 3; row += 1) {
      const base = row * 4;
      const indices = [base, base + 1, base + 2, base + 3];
      const cards = indices.map((idx) => player.grid[idx] ?? null);
      if (cards.every((c): c is Card => c !== null) && cardsMatchForClear(cards)) {
        groupsToClear.push(indices);
      }
    }
  }

  const uniqueIndices = new Set<number>();
  for (const group of groupsToClear) {
    for (const idx of group) uniqueIndices.add(idx);
  }
  for (const idx of uniqueIndices) {
    const removed = player.grid[idx];
    if (removed) {
      discardPile.push({ ...removed, faceUp: true });
      player.grid[idx] = null;
    }
  }

  return groupsToClear.length;
}

function allCardsRevealed(player: PlayerState): boolean {
  return player.grid.every((c) => c === null || c.faceUp);
}

function replenishDeckIfNeeded(state: GameState): void {
  if (state.deck.length > 0) return;
  if (state.discardPile.length <= 1) return;
  const top = state.discardPile.pop();
  const recycled = shuffleCards(
    state.discardPile.map((c) => ({ ...c, faceUp: false })),
  );
  state.deck = recycled;
  state.discardPile = top ? [top] : [];
}

function hasAnyOpponentSwappableCard(state: GameState, playerId: string): boolean {
  return state.players.some(
    (p) =>
      p.id !== playerId &&
      p.grid.some((c, idx) => c !== null && !p.frozenColumns.includes(idx % 4)),
  );
}

function hasAnyOwnCard(player: PlayerState): boolean {
  return player.grid.some((c) => c !== null);
}

function hasFaceDownCards(player: PlayerState): boolean {
  return player.grid.some((c) => c !== null && !c.faceUp);
}

function finalizeRound(state: GameState): void {
  for (const player of state.players) {
    for (const card of player.grid) {
      if (card && !card.faceUp) {
        card.faceUp = true;
      }
    }
    applyClears(player, state.discardPile, state.rules);
  }

  const rawScores = new Map<string, number>();
  for (const player of state.players) {
    const sum = player.grid.reduce((acc, c) => acc + (c ? c.value : 0), 0);
    rawScores.set(player.id, sum);
  }

  const endingId = state.endingPlayerId ?? state.players[0]?.id ?? '';
  const endingRaw = rawScores.get(endingId) ?? 0;
  const otherLowest = Math.min(
    ...state.players
      .filter((p) => p.id !== endingId)
      .map((p) => rawScores.get(p.id) ?? Number.POSITIVE_INFINITY),
  );

  const endingPlayer = state.players.find((p) => p.id === endingId);
  const hasShieldInGrid =
    endingPlayer?.grid.some((c) => c !== null && c.action === 'freeze') ?? false;

  let doubledPlayerId: string | null = null;
  let shieldedPlayerId: string | null = null;

  const summaryScores: RoundSummary['scores'] = {};

  for (const player of state.players) {
    const raw = rawScores.get(player.id) ?? 0;
    let finalScore = raw;

    if (
      player.id === endingId &&
      !state.rules.noDoublePenalty &&
      raw > 0 &&
      endingRaw >= otherLowest
    ) {
      if (hasShieldInGrid) {
        shieldedPlayerId = player.id;
      } else {
        finalScore = raw * 2;
        doubledPlayerId = player.id;
      }
    }

    player.roundScores.push(finalScore);
    player.totalScore += finalScore;
    summaryScores[player.id] = {
      raw,
      final: finalScore,
      total: player.totalScore,
    };
  }

  state.lastRoundSummary = {
    roundNumber: state.roundNumber,
    endingPlayerId: endingId,
    doubledPlayerId,
    shieldedPlayerId,
    scores: summaryScores,
  };

  const reachedTarget = state.players.some((p) => p.totalScore >= state.rules.targetScore);
  if (reachedTarget) {
    const sorted = [...state.players].sort((a, b) => a.totalScore - b.totalScore);
    state.winnerId = sorted[0]?.id ?? null;
    state.phase = 'GAME_END';
    const winnerName = sorted[0]?.name ?? 'Someone';
    state.lastEvent = `Game Over! ${winnerName} wins with ${sorted[0]?.totalScore ?? 0} pts!`;
  } else {
    state.phase = 'ROUND_END';
    state.lastEvent = `Round ${state.roundNumber} complete!`;
  }
}

function advanceTurn(state: GameState): void {
  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer) return;

  const cleared = applyClears(currentPlayer, state.discardPile, state.rules);
  if (cleared > 0) {
    state.lastEvent = `${currentPlayer.name} cleared ${cleared > 1 ? `${cleared} lines` : 'a line'}!`;
  }

  state.drawnCard = null;
  state.drawnFrom = null;
  state.pendingSwapOwnIndex = null;
  state.activePeek = null;
  state.turnStep = 'DRAW';
  state.turnStartedAt = Date.now();

  if (state.endingPlayerId === null) {
    if (allCardsRevealed(currentPlayer)) {
      state.endingPlayerId = currentPlayer.id;
      state.finalTurnsTaken = [];
      state.lastEvent = `${currentPlayer.name} revealed all cards! Final turn for everyone else.`;
    }
  } else {
    if (!state.finalTurnsTaken.includes(currentPlayer.id)) {
      state.finalTurnsTaken.push(currentPlayer.id);
    }
    const othersCount = state.players.length - 1;
    if (state.finalTurnsTaken.length >= othersCount) {
      finalizeRound(state);
      return;
    }
  }

  state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  // Skip the ending player if wrap-around hits them
  if (
    state.endingPlayerId !== null &&
    state.players[state.currentPlayerIndex]?.id === state.endingPlayerId
  ) {
    finalizeRound(state);
  }
}

function triggerSpecialCardIfAny(
  state: GameState,
  currentPlayer: PlayerState,
  card: Card,
): boolean {
  if (!state.rules.specialCards || !card.action) return false;
  if (
    card.action === 'swap' &&
    hasAnyOwnCard(currentPlayer) &&
    hasAnyOpponentSwappableCard(state, currentPlayer.id)
  ) {
    state.turnStep = 'RESOLVE_SWAP_OWN';
    state.lastEvent = `${currentPlayer.name} played Swap! Pick one of your cards to trade.`;
    return true;
  }
  if (card.action === 'peek' && hasFaceDownCards(currentPlayer)) {
    state.turnStep = 'RESOLVE_PEEK';
    state.activePeek = { playerId: currentPlayer.id, indices: [], remaining: 2 };
    state.lastEvent = `${currentPlayer.name} played Peek! Secretly inspect up to 2 face-down cards.`;
    return true;
  }
  if (card.action === 'freeze' && currentPlayer.frozenColumns.length < 4) {
    state.turnStep = 'RESOLVE_FREEZE';
    state.lastEvent = `${currentPlayer.name} played Freeze Shield! Choose a column to lock.`;
    return true;
  }
  return false;
}

export function applyIntent(
  prevState: GameState,
  playerId: string,
  intent: PlayerIntent,
): EngineResult {
  const state = cloneState(prevState);

  if (intent.type === 'START_NEXT_ROUND') {
    const actor = state.players.find((p) => p.id === playerId);
    if (!actor?.isHost) {
      return { ok: false, error: 'Only the host can start the next round.' };
    }
    if (state.phase !== 'ROUND_END' && state.phase !== 'LOBBY') {
      return { ok: false, error: 'Cannot start a round in the current phase.' };
    }
    return startRound(state);
  }

  if (intent.type === 'REMATCH') {
    const actor = state.players.find((p) => p.id === playerId);
    if (!actor?.isHost) {
      return { ok: false, error: 'Only the host can start a rematch.' };
    }
    if (state.phase !== 'GAME_END') {
      return { ok: false, error: 'Rematch is only available after game over.' };
    }
    const reset: GameState = {
      ...state,
      roundNumber: 0,
      winnerId: null,
      lastRoundSummary: null,
      players: state.players.map((p) => ({
        ...p,
        roundScores: [],
        totalScore: 0,
        frozenColumns: [],
        initialFlipsDone: 0,
      })),
    };
    return startRound(reset);
  }

  if (state.phase === 'INITIAL_FLIP') {
    const requiredFlips = getInitialFlipsRequired(state.rules);
    if (intent.type !== 'FLIP_INITIAL') {
      return { ok: false, error: `Flip ${requiredFlips} of your cards first.` };
    }
    const player = state.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Unknown player.' };
    if (player.initialFlipsDone >= requiredFlips) {
      return { ok: false, error: `You already flipped ${requiredFlips} cards.` };
    }
    const card = player.grid[intent.index];
    if (!card || card.faceUp) {
      return { ok: false, error: 'Choose a face-down card.' };
    }
    card.faceUp = true;
    player.initialFlipsDone += 1;

    const allDone = state.players.every((p) => p.initialFlipsDone >= requiredFlips);
    if (allDone) {
      let bestIdx = 0;
      let bestSum = Number.NEGATIVE_INFINITY;
      state.players.forEach((p, idx) => {
        const sum = p.grid.reduce((acc, c) => acc + (c && c.faceUp ? c.value : 0), 0);
        if (sum > bestSum) {
          bestSum = sum;
          bestIdx = idx;
        }
      });
      state.phase = 'PLAYING';
      state.currentPlayerIndex = bestIdx;
      state.turnStep = 'DRAW';
      state.turnStartedAt = Date.now();
      state.lastEvent = `${state.players[bestIdx]?.name ?? 'Player'} has the highest opening sum (${bestSum}) and goes first!`;
    } else {
      state.lastEvent = `${player.name} flipped card ${player.initialFlipsDone}/${requiredFlips}.`;
    }
    return { ok: true, state };
  }

  if (state.phase !== 'PLAYING') {
    return { ok: false, error: 'Game is not currently active.' };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }

  switch (intent.type) {
    case 'DRAW_DECK': {
      if (state.turnStep !== 'DRAW') {
        return { ok: false, error: 'You cannot draw right now.' };
      }
      replenishDeckIfNeeded(state);
      const card = state.deck.pop();
      if (!card) return { ok: false, error: 'Deck is empty.' };
      card.faceUp = true;
      state.drawnCard = card;
      state.drawnFrom = 'deck';
      state.turnStep = 'DECIDE_DRAWN';
      state.lastEvent = `${currentPlayer.name} drew a card from the deck.`;
      return { ok: true, state };
    }

    case 'DRAW_DISCARD': {
      if (state.turnStep !== 'DRAW') {
        return { ok: false, error: 'You cannot draw right now.' };
      }
      if (!currentPlayer.grid.some((c) => c !== null)) {
        return { ok: false, error: 'You have no slots left to place a discard card.' };
      }
      const card = state.discardPile.pop();
      if (!card) return { ok: false, error: 'Discard pile is empty.' };
      card.faceUp = true;
      state.drawnCard = card;
      state.drawnFrom = 'discard';
      state.turnStep = 'DECIDE_DRAWN';
      state.lastEvent = `${currentPlayer.name} took ${card.action ? card.action.toUpperCase() : card.value} from discard.`;
      return { ok: true, state };
    }

    case 'PLACE_DRAWN': {
      if (state.turnStep !== 'DECIDE_DRAWN' || !state.drawnCard) {
        return { ok: false, error: 'No drawn card to place.' };
      }
      const existing = currentPlayer.grid[intent.index];
      if (!existing) {
        return { ok: false, error: 'Cannot place a card into a cleared slot.' };
      }
      const placed = { ...state.drawnCard, faceUp: true };
      currentPlayer.grid[intent.index] = placed;
      state.discardPile.push({ ...existing, faceUp: true });
      state.drawnCard = null;
      state.drawnFrom = null;

      // Trigger special action if this is a Skyjojo+ action card
      if (triggerSpecialCardIfAny(state, currentPlayer, placed)) {
        return { ok: true, state };
      }

      state.lastEvent = `${currentPlayer.name} swapped in a card.`;
      advanceTurn(state);
      return { ok: true, state };
    }

    case 'DISCARD_DRAWN': {
      if (state.turnStep !== 'DECIDE_DRAWN' || !state.drawnCard) {
        return { ok: false, error: 'No drawn card to discard.' };
      }
      if (state.drawnFrom !== 'deck') {
        return { ok: false, error: 'Cards taken from discard must be placed in your grid.' };
      }
      state.discardPile.push({ ...state.drawnCard, faceUp: true });
      state.drawnCard = null;
      state.drawnFrom = null;

      if (!hasFaceDownCards(currentPlayer)) {
        state.lastEvent = `${currentPlayer.name} discarded the drawn card.`;
        advanceTurn(state);
        return { ok: true, state };
      }

      state.turnStep = 'FLIP_AFTER_DISCARD';
      state.lastEvent = `${currentPlayer.name} discarded and must flip a face-down card.`;
      return { ok: true, state };
    }

    case 'FLIP_CARD': {
      if (state.turnStep !== 'FLIP_AFTER_DISCARD') {
        return { ok: false, error: 'You cannot flip a card right now.' };
      }
      const target = currentPlayer.grid[intent.index];
      if (!target || target.faceUp) {
        return { ok: false, error: 'Select one of your face-down cards.' };
      }
      target.faceUp = true;

      // Flipping a face-down Magic Card on your own board also activates its power!
      if (triggerSpecialCardIfAny(state, currentPlayer, target)) {
        return { ok: true, state };
      }

      state.lastEvent = `${currentPlayer.name} flipped a ${target.value}.`;
      advanceTurn(state);
      return { ok: true, state };
    }

    case 'SELECT_SWAP_OWN': {
      if (state.turnStep !== 'RESOLVE_SWAP_OWN') {
        return { ok: false, error: 'Not in swap selection step.' };
      }
      if (!currentPlayer.grid[intent.index]) {
        return { ok: false, error: 'Pick a non-empty slot in your grid.' };
      }
      state.pendingSwapOwnIndex = intent.index;
      state.turnStep = 'RESOLVE_SWAP_TARGET';
      state.lastEvent = `${currentPlayer.name} chose their card — now pick an opponent's card.`;
      return { ok: true, state };
    }

    case 'SELECT_SWAP_TARGET': {
      if (state.turnStep !== 'RESOLVE_SWAP_TARGET' || state.pendingSwapOwnIndex === null) {
        return { ok: false, error: 'Pick your own card first.' };
      }
      if (intent.targetPlayerId === currentPlayer.id) {
        return { ok: false, error: 'You must target another player.' };
      }
      const opponent = state.players.find((p) => p.id === intent.targetPlayerId);
      if (!opponent) return { ok: false, error: 'Target player not found.' };
      const targetCol = intent.targetIndex % 4;
      if (opponent.frozenColumns.includes(targetCol)) {
        return { ok: false, error: 'That column is protected by a Freeze Shield!' };
      }
      const ownCard = currentPlayer.grid[state.pendingSwapOwnIndex];
      const oppCard = opponent.grid[intent.targetIndex];
      if (!ownCard || !oppCard) {
        return { ok: false, error: 'Both swap slots must contain cards.' };
      }
      currentPlayer.grid[state.pendingSwapOwnIndex] = oppCard;
      opponent.grid[intent.targetIndex] = ownCard;
      applyClears(opponent, state.discardPile, state.rules);
      if (state.endingPlayerId === null && allCardsRevealed(opponent)) {
        state.endingPlayerId = opponent.id;
        state.finalTurnsTaken = [opponent.id];
      }
      state.lastEvent = `${currentPlayer.name} swapped a card with ${opponent.name}!`;
      advanceTurn(state);
      return { ok: true, state };
    }

    case 'PEEK_CARD': {
      if (state.turnStep !== 'RESOLVE_PEEK' || !state.activePeek) {
        return { ok: false, error: 'Not in Peek mode.' };
      }
      if (state.activePeek.remaining <= 0) {
        return { ok: false, error: 'No peeks remaining. Tap Done.' };
      }
      const card = currentPlayer.grid[intent.index];
      if (!card || card.faceUp || state.activePeek.indices.includes(intent.index)) {
        return { ok: false, error: 'Select a face-down card you have not peeked yet.' };
      }
      state.activePeek.indices.push(intent.index);
      state.activePeek.remaining -= 1;
      return { ok: true, state };
    }

    case 'FINISH_PEEK': {
      if (state.turnStep !== 'RESOLVE_PEEK') {
        return { ok: false, error: 'Not in Peek mode.' };
      }
      state.lastEvent = `${currentPlayer.name} finished peeking.`;
      advanceTurn(state);
      return { ok: true, state };
    }

    case 'FREEZE_COLUMN': {
      if (state.turnStep !== 'RESOLVE_FREEZE') {
        return { ok: false, error: 'Not in Freeze Shield mode.' };
      }
      if (!Number.isInteger(intent.col) || intent.col < 0 || intent.col >= 4) {
        return { ok: false, error: 'Invalid column index.' };
      }
      if (currentPlayer.frozenColumns.includes(intent.col)) {
        return { ok: false, error: 'That column is already shielded.' };
      }
      currentPlayer.frozenColumns.push(intent.col);
      state.lastEvent = `${currentPlayer.name} shielded column ${intent.col + 1}!`;
      advanceTurn(state);
      return { ok: true, state };
    }

    case 'SKIP_ACTION': {
      if (
        state.turnStep !== 'RESOLVE_SWAP_OWN' &&
        state.turnStep !== 'RESOLVE_SWAP_TARGET' &&
        state.turnStep !== 'RESOLVE_PEEK' &&
        state.turnStep !== 'RESOLVE_FREEZE'
      ) {
        return { ok: false, error: 'No optional action to skip.' };
      }
      state.lastEvent = `${currentPlayer.name} skipped the special action.`;
      advanceTurn(state);
      return { ok: true, state };
    }

    default:
      return { ok: false, error: 'Unsupported action.' };
  }
}
