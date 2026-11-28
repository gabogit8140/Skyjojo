export type CardAction = 'wildcard' | 'swap' | 'peek' | 'freeze';

export interface Card {
  id: string;
  value: number;
  action: CardAction | null;
  faceUp: boolean;
}

export interface SanitizedCard {
  id: string;
  value: number | null;
  action: CardAction | null;
  faceUp: boolean;
  peeked?: boolean;
}

export interface RuleConfig {
  blitzMode: boolean;
  specialCards: boolean;
  rowClear: boolean;
  noDoublePenalty: boolean;
  turnTimerSeconds: 0 | 15 | 30 | 45;
  targetScore: 50 | 100 | 150;
}

export const DEFAULT_RULES: RuleConfig = {
  blitzMode: false,
  specialCards: true,
  rowClear: false,
  noDoublePenalty: false,
  turnTimerSeconds: 0,
  targetScore: 100,
};

export const BLITZ_RULES: RuleConfig = {
  blitzMode: true,
  specialCards: true,
  rowClear: true,
  noDoublePenalty: false,
  turnTimerSeconds: 15,
  targetScore: 50,
};

export function getInitialFlipsRequired(rules: RuleConfig): number {
  return rules.blitzMode ? 4 : 2;
}

export interface PlayerState {
  id: string;
  name: string;
  isHost: boolean;
  isBot?: boolean;
  grid: (Card | null)[];
  frozenColumns: number[];
  roundScores: number[];
  totalScore: number;
  initialFlipsDone: number;
  connected: boolean;
}

export interface SanitizedPlayerState {
  id: string;
  name: string;
  isHost: boolean;
  isBot?: boolean;
  grid: (SanitizedCard | null)[];
  frozenColumns: number[];
  roundScores: number[];
  totalScore: number;
  initialFlipsDone: number;
  connected: boolean;
  visibleSum: number;
}

export type GamePhase = 'LOBBY' | 'INITIAL_FLIP' | 'PLAYING' | 'ROUND_END' | 'GAME_END';

export type TurnStep =
  | 'DRAW'
  | 'DECIDE_DRAWN'
  | 'FLIP_AFTER_DISCARD'
  | 'RESOLVE_SWAP_OWN'
  | 'RESOLVE_SWAP_TARGET'
  | 'RESOLVE_PEEK'
  | 'RESOLVE_FREEZE';

export interface RoundSummary {
  roundNumber: number;
  endingPlayerId: string;
  doubledPlayerId: string | null;
  shieldedPlayerId: string | null;
  scores: Record<string, { raw: number; final: number; total: number }>;
}

export interface ActivePeek {
  playerId: string;
  indices: number[];
  remaining: number;
}

export interface GameState {
  phase: GamePhase;
  roundNumber: number;
  rules: RuleConfig;
  players: PlayerState[];
  currentPlayerIndex: number;
  turnStep: TurnStep;
  deck: Card[];
  discardPile: Card[];
  drawnCard: Card | null;
  drawnFrom: 'deck' | 'discard' | null;
  endingPlayerId: string | null;
  finalTurnsTaken: string[];
  pendingSwapOwnIndex: number | null;
  activePeek: ActivePeek | null;
  lastEvent: string;
  lastRoundSummary: RoundSummary | null;
  winnerId: string | null;
  turnStartedAt: number;
}

export interface PlayerViewState {
  viewerId: string;
  phase: GamePhase;
  roundNumber: number;
  rules: RuleConfig;
  players: SanitizedPlayerState[];
  currentPlayerIndex: number;
  turnStep: TurnStep;
  deckCount: number;
  discardTop: Card | null;
  discardCount: number;
  drawnCard: Card | null;
  drawnFrom: 'deck' | 'discard' | null;
  endingPlayerId: string | null;
  pendingSwapOwnIndex: number | null;
  peekRemaining: number;
  lastEvent: string;
  lastRoundSummary: RoundSummary | null;
  winnerId: string | null;
  turnStartedAt: number;
}

export type PlayerIntent =
  | { type: 'FLIP_INITIAL'; index: number }
  | { type: 'DRAW_DECK' }
  | { type: 'DRAW_DISCARD' }
  | { type: 'PLACE_DRAWN'; index: number }
  | { type: 'DISCARD_DRAWN' }
  | { type: 'FLIP_CARD'; index: number }
  | { type: 'SELECT_SWAP_OWN'; index: number }
  | { type: 'SELECT_SWAP_TARGET'; targetPlayerId: string; targetIndex: number }
  | { type: 'PEEK_CARD'; index: number }
  | { type: 'FINISH_PEEK' }
  | { type: 'FREEZE_COLUMN'; col: number }
  | { type: 'SKIP_ACTION' }
  | { type: 'START_NEXT_ROUND' }
  | { type: 'REMATCH' };

export type EngineResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string };
