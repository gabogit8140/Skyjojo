import { shuffleCards } from '../deck';
import { cardHandValue, createRamiDeck, evaluateMeld, computeStagedOpeningStatus, sortHandByRun } from './melds_bridge';
import type {
  RamiCard,
  RamiConfig,
  RamiGameState,
  RamiIntent,
  RamiMeld,
  RamiResult,
  RamiRoundSummary,
} from './types';

function createMeldId(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return `mld-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export const DEFAULT_RAMI_CONFIG: RamiConfig = {
  openingThreshold: 51,
  targetScore: 200,
};

function cloneState(state: RamiGameState): RamiGameState {
  return {
    ...state,
    config: { ...state.config },
    players: state.players.map((p) => ({
      ...p,
      hand: [...p.hand],
      roundScores: [...p.roundScores],
    })),
    deck: [...state.deck],
    discardPile: [...state.discardPile],
    melds: state.melds.map((m) => ({
      ...m,
      cards: [...m.cards],
      effectiveRanks: m.effectiveRanks ? [...m.effectiveRanks] : undefined,
    })),
    stagedMelds: state.stagedMelds.map((m) => ({
      ...m,
      cards: [...m.cards],
      effectiveRanks: m.effectiveRanks ? [...m.effectiveRanks] : undefined,
    })),
  };
}

export function createRamiGame(
  seeds: ReadonlyArray<{ id: string; name: string; isBot?: boolean }>,
  config: RamiConfig = DEFAULT_RAMI_CONFIG,
): RamiGameState {
  return startRamiRound({
    phase: 'PLAYING',
    roundNumber: 0,
    config,
    players: seeds.map((s) => ({
      id: s.id,
      name: s.name,
      isBot: Boolean(s.isBot),
      hand: [],
      opened: false,
      roundScores: [],
      totalScore: 0,
    })),
    currentPlayerIndex: 0,
    turnStep: 'DRAW',
    deck: [],
    discardPile: [],
    melds: [],
    stagedMelds: [],
    stagedOpening: false,
    lastEvent: 'New Rami game!',
    lastRoundSummary: null,
    winnerId: null,
  });
}

export function startRamiRound(base: RamiGameState): RamiGameState {
  const state = cloneState(base);
  state.phase = 'PLAYING';
  state.roundNumber += 1;
  state.deck = createRamiDeck();
  state.discardPile = [];
  state.melds = [];
  state.stagedMelds = [];
  state.stagedOpening = false;
  state.lastDrawnCardId = null;
  state.turnStep = 'DRAW';
  state.lastRoundSummary = null;

  for (const p of state.players) {
    p.hand = [];
    p.opened = false;
    for (let i = 0; i < 13; i += 1) {
      const card = state.deck.pop();
      if (card) p.hand.push(card);
    }
    p.hand = sortHandByRun(p.hand);
  }

  const starterDiscard = state.deck.pop();
  if (starterDiscard) {
    state.discardPile.push(starterDiscard);
  }

  state.currentPlayerIndex = (state.roundNumber - 1) % Math.max(1, state.players.length);
  state.lastEvent = `Round ${state.roundNumber} — ${state.players[state.currentPlayerIndex]?.name} draws!`;
  return state;
}

function replenishDeckIfNeeded(state: RamiGameState): void {
  if (state.deck.length > 0) return;
  if (state.discardPile.length <= 1) return;
  const top = state.discardPile.pop()!;
  state.deck = shuffleCards(state.discardPile);
  state.discardPile = [top];
}

function rollbackStagedMelds(state: RamiGameState, playerIdx: number): void {
  const player = state.players[playerIdx];
  if (!player) return;
  for (const meld of state.stagedMelds) {
    player.hand.push(...meld.cards);
  }
  state.stagedMelds = [];
  state.stagedOpening = false;
  state.lastDrawnCardId = null;
}

function finishRound(state: RamiGameState, winnerId: string, isRamiSec: boolean): void {
  const scores: RamiRoundSummary['scores'] = {};
  for (const p of state.players) {
    const raw = p.id === winnerId ? 0 : p.hand.reduce((acc, c) => acc + cardHandValue(c), 0);
    const roundScore = isRamiSec && p.id !== winnerId ? raw * 2 : raw;
    p.roundScores.push(roundScore);
    p.totalScore += roundScore;
    scores[p.id] = { roundScore, totalScore: p.totalScore };
  }

  state.lastRoundSummary = {
    roundNumber: state.roundNumber,
    winnerId,
    isRamiSec,
    scores,
  };
  state.stagedMelds = [];
  state.stagedOpening = false;
  state.lastDrawnCardId = null;

  const reachedTarget = state.players.some((p) => p.totalScore >= state.config.targetScore);
  if (reachedTarget) {
    const sorted = [...state.players].sort((a, b) => a.totalScore - b.totalScore);
    state.winnerId = sorted[0]?.id ?? null;
    state.phase = 'GAME_END';
    state.lastEvent = `${sorted[0]?.name} wins Rami with ${sorted[0]?.totalScore} pts!`;
  } else {
    state.phase = 'ROUND_END';
    const winner = state.players.find((p) => p.id === winnerId);
    state.lastEvent = isRamiSec
      ? `RAMI SEC! ${winner?.name} wins the round (opponents ×2)!`
      : `${winner?.name} wins round ${state.roundNumber}!`;
  }
}

export function applyRamiIntent(
  currentState: RamiGameState,
  actorId: string,
  intent: RamiIntent,
): RamiResult {
  const state = cloneState(currentState);

  if (intent.type === 'START_NEXT_ROUND') {
    if (state.phase !== 'ROUND_END') {
      return { ok: false, error: 'Round is not over yet.' };
    }
    return { ok: true, state: startRamiRound(state) };
  }

  if (intent.type === 'REMATCH') {
    if (state.phase !== 'GAME_END') {
      return { ok: false, error: 'Game is not over yet.' };
    }
    const resetPlayers = state.players.map((p) => ({
      ...p,
      hand: [],
      opened: false,
      roundScores: [],
      totalScore: 0,
    }));
    return {
      ok: true,
      state: startRamiRound({
        ...state,
        roundNumber: 0,
        players: resetPlayers,
        winnerId: null,
      }),
    };
  }

  if (state.phase !== 'PLAYING') {
    return { ok: false, error: 'Round is not active.' };
  }

  const player = state.players[state.currentPlayerIndex];
  if (!player || player.id !== actorId) {
    return { ok: false, error: 'Not your turn.' };
  }

  switch (intent.type) {
    case 'DRAW_DECK': {
      if (state.turnStep !== 'DRAW') return { ok: false, error: 'Already drew this turn.' };
      replenishDeckIfNeeded(state);
      const card = state.deck.pop();
      if (!card) return { ok: false, error: 'Deck is empty.' };
      player.hand.push(card);
      state.lastDrawnCardId = card.id;
      state.turnStep = 'PLAY';
      state.lastEvent = `${player.name} drew from the deck.`;
      return { ok: true, state };
    }

    case 'DRAW_DISCARD': {
      if (state.turnStep !== 'DRAW') return { ok: false, error: 'Already drew this turn.' };
      const card = state.discardPile.pop();
      if (!card) return { ok: false, error: 'Discard pile is empty.' };
      player.hand.push(card);
      state.lastDrawnCardId = card.id;
      state.turnStep = 'PLAY';
      state.lastEvent = `${player.name} took the discard card.`;
      return { ok: true, state };
    }

    case 'STAGE_MELD': {
      if (state.turnStep !== 'PLAY') return { ok: false, error: 'Draw a card first.' };
      const uniqueIds = Array.from(new Set(intent.cardIds));
      if (uniqueIds.length < 3) {
        return { ok: false, error: 'Select at least 3 cards to form a meld.' };
      }
      const selected: RamiCard[] = [];
      for (const id of uniqueIds) {
        const found = player.hand.find((c) => c.id === id);
        if (!found) return { ok: false, error: 'Card not found in hand.' };
        selected.push(found);
      }
      const evaluated = evaluateMeld(selected);
      if (!evaluated) {
        return { ok: false, error: 'Invalid combination (need a set of 3–4 or a same-suit run).' };
      }

      const newMeld: RamiMeld = {
        id: createMeldId(),
        ownerId: player.id,
        kind: evaluated.kind,
        cards: evaluated.orderedCards,
        effectiveRanks: evaluated.effectiveRanks,
        isPureRun: evaluated.isPureRun,
      };

      player.hand = player.hand.filter((c) => !uniqueIds.includes(c.id));

      if (player.opened) {
        state.melds.push(newMeld);
        state.lastEvent = `${player.name} laid down a ${evaluated.kind === 'run' ? 'run' : 'set'} (${evaluated.points} pts)!`;
        if (player.hand.length === 0) {
          finishRound(state, player.id, false);
        }
        return { ok: true, state };
      }

      // Opening turn: stage the meld until BOTH strict tierce franche & threshold are met
      state.stagedMelds.push(newMeld);
      state.stagedOpening = true;
      const status = computeStagedOpeningStatus(
        state.stagedMelds,
        state.config.openingThreshold,
      );
      if (status.canOpen) {
        state.lastEvent = `${player.name} is ready to open (${status.points} pts + Tierce Franche ✓)!`;
      } else if (!status.hasPureRun) {
        state.lastEvent = `Staged ${status.points}/${state.config.openingThreshold} pts — still need a strict Tierce Franche (no Joker)!`;
      } else {
        state.lastEvent = `Tierce Franche ✓ — ${status.points}/${state.config.openingThreshold} pts staged.`;
      }
      return { ok: true, state };
    }

    case 'UNSTAGE_MELD': {
      const idx = state.stagedMelds.findIndex((m) => m.id === intent.meldId);
      if (idx < 0) return { ok: false, error: 'Staged meld not found.' };
      const [removed] = state.stagedMelds.splice(idx, 1);
      if (removed) {
        player.hand.push(...removed.cards);
      }
      state.stagedOpening = state.stagedMelds.length > 0;
      state.lastEvent = 'Staged meld returned to hand.';
      return { ok: true, state };
    }

    case 'CANCEL_STAGED': {
      if (state.stagedMelds.length === 0) return { ok: true, state };
      rollbackStagedMelds(state, state.currentPlayerIndex);
      state.lastEvent = 'Staged cards returned to hand.';
      return { ok: true, state };
    }

    case 'CONFIRM_OPENING': {
      if (state.turnStep !== 'PLAY' || player.opened) {
        return { ok: false, error: 'Nothing to confirm.' };
      }
      const status = computeStagedOpeningStatus(
        state.stagedMelds,
        state.config.openingThreshold,
      );
      if (!status.hasPureRun) {
        return {
          ok: false,
          error: 'Strict Tierce Franche required: a pure same-suit run (3+ cards, NO Joker).',
        };
      }
      if (status.points < state.config.openingThreshold) {
        return {
          ok: false,
          error: `Opening requires at least ${state.config.openingThreshold} pts (currently ${status.points}).`,
        };
      }
      const isRamiSec = player.hand.length === 0 || (player.hand.length === 1 && state.stagedMelds.length > 0);
      state.melds.push(...state.stagedMelds);
      state.stagedMelds = [];
      state.stagedOpening = false;
      player.opened = true;
      state.lastEvent = `${player.name} opened with ${status.points} pts (Tierce Franche ✓)!`;
      if (player.hand.length === 0) {
        finishRound(state, player.id, isRamiSec);
      }
      return { ok: true, state };
    }

    case 'EXTEND_MELD': {
      if (state.turnStep !== 'PLAY') return { ok: false, error: 'Draw a card first.' };
      if (!player.opened) {
        return { ok: false, error: 'Open with a Tierce Franche first before adding to table melds.' };
      }
      const meld = state.melds.find((m) => m.id === intent.meldId);
      const card = player.hand.find((c) => c.id === intent.cardId);
      if (!meld || !card) return { ok: false, error: 'Meld or card not found.' };
      const evaluated = evaluateMeld([...meld.cards, card]);
      if (!evaluated) return { ok: false, error: 'That card does not fit this combination.' };
      meld.cards = evaluated.orderedCards;
      meld.effectiveRanks = evaluated.effectiveRanks;
      meld.isPureRun = evaluated.isPureRun;
      player.hand = player.hand.filter((c) => c.id !== intent.cardId);
      state.lastEvent = `${player.name} extended a meld!`;
      if (player.hand.length === 0) {
        finishRound(state, player.id, false);
      }
      return { ok: true, state };
    }

    case 'SWAP_JOKER': {
      if (state.turnStep !== 'PLAY') return { ok: false, error: 'Draw a card first.' };
      if (!player.opened) {
        return { ok: false, error: 'Open with a Tierce Franche first to reclaim a Joker.' };
      }
      const meld = state.melds.find((m) => m.id === intent.meldId);
      const card = player.hand.find((c) => c.id === intent.cardId);
      if (!meld || !card || card.isJoker) {
        return { ok: false, error: 'Select a natural card to replace the Joker.' };
      }
      const jokerIdx = meld.cards.findIndex((c) => c.isJoker);
      if (jokerIdx < 0) return { ok: false, error: 'This meld has no Joker.' };

      const candidateCards = [...meld.cards];
      const takenJoker = candidateCards[jokerIdx]!;
      candidateCards[jokerIdx] = card;
      const evaluated = evaluateMeld(candidateCards);
      if (!evaluated) {
        return { ok: false, error: 'That card does not match the Joker position.' };
      }
      meld.cards = evaluated.orderedCards;
      meld.effectiveRanks = evaluated.effectiveRanks;
      meld.isPureRun = evaluated.isPureRun;
      player.hand = player.hand.filter((c) => c.id !== intent.cardId);
      player.hand.push(takenJoker);
      state.lastEvent = `${player.name} reclaimed a Joker!`;
      return { ok: true, state };
    }

    case 'DISCARD': {
      if (state.turnStep !== 'PLAY') return { ok: false, error: 'Draw a card first.' };
      // Cannot keep invalid staged opening cards when ending turn
      if (state.stagedMelds.length > 0) {
        const status = computeStagedOpeningStatus(
          state.stagedMelds,
          state.config.openingThreshold,
        );
        if (status.canOpen) {
          state.melds.push(...state.stagedMelds);
          state.stagedMelds = [];
          state.stagedOpening = false;
          player.opened = true;
        } else {
          rollbackStagedMelds(state, state.currentPlayerIndex);
        }
      }
      const card = player.hand.find((c) => c.id === intent.cardId);
      if (!card) return { ok: false, error: 'Card not found in hand.' };
      player.hand = player.hand.filter((c) => c.id !== intent.cardId);
      state.discardPile.push(card);

      if (player.hand.length === 0) {
        finishRound(state, player.id, !player.opened);
        return { ok: true, state };
      }

      state.turnStep = 'DRAW';
      state.lastDrawnCardId = null;
      state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
      state.lastEvent = `${player.name} discarded — ${state.players[state.currentPlayerIndex]?.name}'s turn!`;
      return { ok: true, state };
    }
  }
}
