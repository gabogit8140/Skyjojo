import { shuffleCards } from '../deck';
import { createFlip7Deck } from './deck';
import type {
  Flip7Card,
  Flip7GameState,
  Flip7Intent,
  Flip7Modifier,
  Flip7PlayerState,
  Flip7Result,
  Flip7RoundSummary,
} from './types';

export const FLIP7_TARGET_SCORE = 200;
export const FLIP7_BONUS_POINTS = 15;

const FLAT_MODIFIER_VALUES: Record<Exclude<Flip7Modifier, 'x2'>, number> = {
  '+2': 2,
  '+4': 4,
  '+6': 6,
  '+8': 8,
  '+10': 10,
};

export function getFlip7Progress(player: Flip7PlayerState): number {
  return player.numbers.length + player.wildCount;
}

export function computeFlip7RoundScore(player: Flip7PlayerState): number {
  if (player.status === 'busted') return 0;
  const numSum = player.numbers.reduce((acc, n) => acc + n, 0);
  const hasX2 = player.modifiers.includes('x2');
  const flatSum = player.modifiers.reduce(
    (acc, mod) => (mod === 'x2' ? acc : acc + FLAT_MODIFIER_VALUES[mod]),
    0,
  );
  const bonus = player.achievedFlip7 ? FLIP7_BONUS_POINTS : 0;
  return numSum * (hasX2 ? 2 : 1) + flatSum + player.luckyBonus + bonus;
}

export function createFlip7Game(
  seeds: ReadonlyArray<{ id: string; name: string; isHost: boolean; isBot?: boolean }>,
  targetScore = FLIP7_TARGET_SCORE,
  magicEnabled = true,
): Flip7GameState {
  const players: Flip7PlayerState[] = seeds.map((s) => ({
    id: s.id,
    name: s.name,
    isHost: s.isHost,
    isBot: Boolean(s.isBot),
    numbers: [],
    numberCards: [],
    modifiers: [],
    magicCards: [],
    wildCount: 0,
    luckyBonus: 0,
    secondChance: false,
    status: 'active',
    roundScores: [],
    totalScore: 0,
    achievedFlip7: false,
  }));

  return startFlip7Round({
    phase: 'PLAYING',
    roundNumber: 0,
    targetScore,
    magicEnabled,
    players,
    currentPlayerIndex: 0,
    deck: [],
    discardPile: [],
    peekedTop: [],
    pendingAction: null,
    lastEvent: 'New Flip 7 game ready!',
    lastRoundSummary: null,
    winnerId: null,
    dealerIndex: 0,
  });
}

function cloneState(state: Flip7GameState): Flip7GameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      numbers: [...p.numbers],
      numberCards: [...p.numberCards],
      modifiers: [...p.modifiers],
      magicCards: [...p.magicCards],
      roundScores: [...p.roundScores],
    })),
    deck: [...state.deck],
    discardPile: [...state.discardPile],
    peekedTop: [...state.peekedTop],
    pendingAction: state.pendingAction ? { ...state.pendingAction } : null,
  };
}

function drawCard(state: Flip7GameState): Flip7Card | null {
  if (state.deck.length === 0) {
    if (state.discardPile.length === 0) return null;
    state.deck = shuffleCards(state.discardPile);
    state.discardPile = [];
  }
  return state.deck.pop() ?? null;
}

function discardPlayerCards(player: Flip7PlayerState, discardPile: Flip7Card[]): void {
  for (const card of player.numberCards) {
    discardPile.push(card);
  }
  player.numberCards = [];
}

function finishRound(state: Flip7GameState, flip7PlayerId: string | null): void {
  const scores: Flip7RoundSummary['scores'] = {};
  for (const p of state.players) {
    const rScore = computeFlip7RoundScore(p);
    p.roundScores.push(rScore);
    p.totalScore += rScore;
    scores[p.id] = {
      roundScore: rScore,
      totalScore: p.totalScore,
      status: p.status,
      achievedFlip7: p.achievedFlip7,
    };
    discardPlayerCards(p, state.discardPile);
  }

  state.lastRoundSummary = {
    roundNumber: state.roundNumber,
    flip7PlayerId,
    scores,
  };
  state.pendingAction = null;

  const leaders = [...state.players].sort((a, b) => b.totalScore - a.totalScore);
  if ((leaders[0]?.totalScore ?? 0) >= state.targetScore) {
    state.phase = 'GAME_END';
    state.winnerId = leaders[0]?.id ?? null;
    state.lastEvent = `${leaders[0]?.name ?? 'Winner'} wins Flip 7 with ${leaders[0]?.totalScore ?? 0} points!`;
  } else {
    state.phase = 'ROUND_END';
    state.lastEvent = flip7PlayerId
      ? `FLIP 7! Round ${state.roundNumber} complete (+15 bonus)!`
      : `Round ${state.roundNumber} complete!`;
  }
}

function advanceTurn(state: Flip7GameState): void {
  const flip7Winner = state.players.find((p) => p.achievedFlip7);
  if (flip7Winner) {
    finishRound(state, flip7Winner.id);
    return;
  }

  const activeCount = state.players.filter((p) => p.status === 'active').length;
  if (activeCount === 0) {
    finishRound(state, null);
    return;
  }

  const total = state.players.length;
  for (let step = 1; step <= total; step += 1) {
    const candidateIdx = (state.currentPlayerIndex + step) % total;
    if (state.players[candidateIdx]?.status === 'active') {
      state.currentPlayerIndex = candidateIdx;
      return;
    }
  }
}

function applyDrawnCardToPlayer(
  state: Flip7GameState,
  target: Flip7PlayerState,
  card: Flip7Card,
  allowActionPrompt: boolean,
): 'ok' | 'busted' | 'flip7' | 'pending_action' | 'keep_turn' | 'saved' {
  if (card.kind === 'number') {
    if (target.numbers.includes(card.value)) {
      if (target.secondChance) {
        target.secondChance = false;
        state.discardPile.push(card);
        state.lastEvent = `${target.name} used Second Chance to avoid busting on ${card.value}!`;
        return 'saved';
      }
      target.numberCards.push(card);
      target.status = 'busted';
      state.lastEvent = `${target.name} drew a duplicate ${card.value} and BUSTED!`;
      return 'busted';
    }
    target.numbers.push(card.value);
    target.numberCards.push(card);
    const prog = getFlip7Progress(target);
    if (prog >= 7) {
      target.achievedFlip7 = true;
      state.lastEvent = `🎉 ${target.name} hit FLIP 7! (+15 bonus)`;
      return 'flip7';
    }
    state.lastEvent = `${target.name} flipped a ${card.value} (${prog}/7).`;
    return 'ok';
  }

  if (card.kind === 'modifier') {
    target.modifiers.push(card.modifier);
    state.lastEvent = `${target.name} grabbed modifier ${card.modifier}!`;
    return 'ok';
  }

  if (card.kind === 'magic') {
    target.magicCards.push(card.magic);
    if (card.magic === 'wild') {
      target.wildCount += 1;
      const prog = getFlip7Progress(target);
      if (prog >= 7) {
        target.achievedFlip7 = true;
        state.lastEvent = `✨ ${target.name} drew WILD and hit FLIP 7! (+15 bonus)`;
        return 'flip7';
      }
      state.lastEvent = `✨ ${target.name} drew a WILD Star (${prog}/7 — never busts)!`;
      return 'ok';
    }
    if (card.magic === 'lucky_bonus') {
      target.luckyBonus += 5;
      state.lastEvent = `🍀 ${target.name} drew LUCKY +5 bonus points!`;
      return 'ok';
    }
    if (card.magic === 'oracle') {
      state.peekedTop = state.deck.slice(-2).reverse();
      state.lastEvent = `🔮 ${target.name} cast ORACLE and peeks at the next ${state.peekedTop.length} card(s)!`;
      return allowActionPrompt ? 'keep_turn' : 'ok';
    }
    if (card.magic === 'swap_high') {
      const oppWithCards = state.players.find(
        (p) => p.id !== target.id && p.status === 'active' && p.numbers.length > 0,
      );
      if (oppWithCards && target.numbers.length > 0) {
        const selfMin = Math.min(...target.numbers);
        const oppMax = Math.max(...oppWithCards.numbers);
        if (oppMax > selfMin && !target.numbers.includes(oppMax) && !oppWithCards.numbers.includes(selfMin)) {
          target.numbers[target.numbers.indexOf(selfMin)] = oppMax;
          oppWithCards.numbers[oppWithCards.numbers.indexOf(oppMax)] = selfMin;
          state.lastEvent = `🔄 ${target.name} swapped their ${selfMin} for ${oppWithCards.name}'s ${oppMax}!`;
          return 'ok';
        }
      }
      target.luckyBonus += 3;
      state.lastEvent = `🔄 ${target.name} cast SWAP HIGH (+3 bonus pts)!`;
      return 'ok';
    }
    return 'ok';
  }

  // Action card
  if (allowActionPrompt) {
    state.pendingAction = {
      actorId: target.id,
      action: card.action,
      cardId: card.id,
    };
    const label =
      card.action === 'freeze'
        ? 'FREEZE'
        : card.action === 'flip3'
          ? 'FLIP 3'
          : 'SECOND CHANCE';
    state.lastEvent = `${target.name} drew ${label} — choose a target player!`;
    return 'pending_action';
  }

  // During initial deal / Flip 3 chaining, resolve Second Chance directly or discard extra
  if (card.action === 'second_chance' && !target.secondChance) {
    target.secondChance = true;
    state.lastEvent = `${target.name} received Second Chance!`;
  } else if (card.action === 'freeze') {
    target.status = 'frozen';
    state.lastEvent = `${target.name} was FROZEN!`;
  } else {
    state.discardPile.push(card);
  }
  return 'ok';
}

export function startFlip7Round(base: Flip7GameState): Flip7GameState {
  const state = cloneState(base);
  state.phase = 'PLAYING';
  state.roundNumber += 1;
  state.pendingAction = null;
  state.peekedTop = [];
  state.lastRoundSummary = null;
  if (state.deck.length < state.players.length * 2) {
    state.deck = createFlip7Deck(state.magicEnabled);
    state.discardPile = [];
  }

  for (const p of state.players) {
    p.numbers = [];
    p.numberCards = [];
    p.modifiers = [];
    p.magicCards = [];
    p.wildCount = 0;
    p.luckyBonus = 0;
    p.secondChance = false;
    p.status = 'active';
    p.achievedFlip7 = false;
  }

  // Deal 1 starter number/modifier/shield card face-up to each player
  for (const p of state.players) {
    const card = drawCard(state);
    if (card) {
      applyDrawnCardToPlayer(state, p, card, false);
    }
  }

  const nextDealer = (state.dealerIndex + (state.roundNumber > 1 ? 1 : 0)) % Math.max(1, state.players.length);
  state.dealerIndex = nextDealer;
  state.currentPlayerIndex = nextDealer;
  if (state.players[state.currentPlayerIndex]?.status !== 'active') {
    advanceTurn(state);
  } else {
    state.lastEvent = `Round ${state.roundNumber} — ${state.players[state.currentPlayerIndex]?.name}'s turn!`;
  }

  return state;
}

export function getValidActionTargets(state: Flip7GameState): string[] {
  if (!state.pendingAction) return [];
  const { action } = state.pendingAction;
  const active = state.players.filter((p) => p.status === 'active');
  if (action === 'second_chance') {
    const withoutShield = active.filter((p) => !p.secondChance);
    return (withoutShield.length > 0 ? withoutShield : active).map((p) => p.id);
  }
  return active.map((p) => p.id);
}

export function applyFlip7Intent(
  currentState: Flip7GameState,
  actorId: string,
  intent: Flip7Intent,
): Flip7Result {
  const state = cloneState(currentState);

  if (intent.type === 'START_NEXT_ROUND') {
    if (state.phase !== 'ROUND_END') {
      return { ok: false, error: 'Round is not over yet.' };
    }
    return { ok: true, state: startFlip7Round(state) };
  }

  if (intent.type === 'REMATCH') {
    if (state.phase !== 'GAME_END') {
      return { ok: false, error: 'Game is not over yet.' };
    }
    const resetPlayers = state.players.map((p) => ({
      ...p,
      roundScores: [],
      totalScore: 0,
    }));
    return {
      ok: true,
      state: startFlip7Round({
        ...state,
        roundNumber: 0,
        players: resetPlayers,
        winnerId: null,
        deck: createFlip7Deck(state.magicEnabled),
        discardPile: [],
        peekedTop: [],
      }),
    };
  }

  if (state.phase !== 'PLAYING') {
    return { ok: false, error: 'Round is not active.' };
  }

  if (intent.type === 'SELECT_ACTION_TARGET') {
    if (!state.pendingAction || state.pendingAction.actorId !== actorId) {
      return { ok: false, error: 'No action card waiting for your choice.' };
    }
    const validTargets = getValidActionTargets(state);
    if (!validTargets.includes(intent.targetPlayerId)) {
      return { ok: false, error: 'Invalid target player.' };
    }
    const target = state.players.find((p) => p.id === intent.targetPlayerId);
    if (!target) return { ok: false, error: 'Target player not found.' };

    const { action } = state.pendingAction;
    state.pendingAction = null;

    if (action === 'freeze') {
      target.status = 'frozen';
      state.lastEvent = `${target.name} was FROZEN and banked ${computeFlip7RoundScore(target)} pts!`;
    } else if (action === 'second_chance') {
      if (!target.secondChance) {
        target.secondChance = true;
        state.lastEvent = `${target.name} is protected by Second Chance!`;
      } else {
        state.lastEvent = `${target.name} already had a Second Chance shield.`;
      }
    } else if (action === 'flip3') {
      let drawn = 0;
      for (let i = 0; i < 3; i += 1) {
        if (target.status !== 'active' || target.achievedFlip7) break;
        const c = drawCard(state);
        if (!c) break;
        drawn += 1;
        const outcome = applyDrawnCardToPlayer(state, target, c, false);
        if (outcome === 'busted' || outcome === 'flip7') break;
      }
      if (target.status === 'active' && !target.achievedFlip7) {
        state.lastEvent = `${target.name} survived Flip 3 (${drawn} cards drawn)!`;
      }
    }

    advanceTurn(state);
    return { ok: true, state };
  }

  if (state.pendingAction) {
    return { ok: false, error: 'Choose an action target first.' };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== actorId) {
    return { ok: false, error: 'It is not your turn.' };
  }
  if (currentPlayer.status !== 'active') {
    return { ok: false, error: 'You are no longer active this round.' };
  }

  if (intent.type === 'STAY') {
    if (
      currentPlayer.numbers.length === 0 &&
      currentPlayer.modifiers.length === 0 &&
      currentPlayer.wildCount === 0
    ) {
      return { ok: false, error: 'Draw at least one card before staying.' };
    }
    state.peekedTop = [];
    currentPlayer.status = 'stayed';
    const banked = computeFlip7RoundScore(currentPlayer);
    state.lastEvent = `${currentPlayer.name} stayed and banked ${banked} pts!`;
    advanceTurn(state);
    return { ok: true, state };
  }

  if (intent.type === 'HIT') {
    state.peekedTop = [];
    const card = drawCard(state);
    if (!card) {
      return { ok: false, error: 'No cards left in deck.' };
    }
    const outcome = applyDrawnCardToPlayer(state, currentPlayer, card, true);
    if (outcome === 'pending_action' || outcome === 'keep_turn') {
      return { ok: true, state };
    }
    advanceTurn(state);
    return { ok: true, state };
  }

  return { ok: false, error: 'Unsupported action.' };
}
