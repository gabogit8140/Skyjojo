export type RamiSuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export interface RamiCard {
  id: string;
  /** 1 = Ace, 2..10 = pips, 11 = J, 12 = Q, 13 = K, 0 = Joker */
  rank: number;
  suit: RamiSuit | null; // null only for Joker
  isJoker: boolean;
}

export type RamiMeldKind = 'run' | 'set';

export interface RamiMeld {
  id: string;
  ownerId: string;
  kind: RamiMeldKind;
  /** Cards kept in canonical display order (sorted for run, distinct suits for set) */
  cards: RamiCard[];
  /** For runs with jokers, tracks each card's effective rank (1..14, where 14 = high Ace) */
  effectiveRanks?: number[];
  /** True only when a run contains >= 3 natural cards and ZERO jokers */
  isPureRun: boolean;
}

export interface RamiPlayerState {
  id: string;
  name: string;
  isBot: boolean;
  hand: RamiCard[];
  opened: boolean;
  /** Cards staged on the table during the current turn before confirming opening */
  roundScores: number[];
  totalScore: number;
}

export type RamiPhase = 'PLAYING' | 'ROUND_END' | 'GAME_END';
export type RamiTurnStep = 'DRAW' | 'PLAY';

export interface RamiConfig {
  /** 51 (classic strict) or 30 (quick mobile) */
  openingThreshold: 30 | 51;
  targetScore: 100 | 200;
}

export interface RamiRoundSummary {
  roundNumber: number;
  winnerId: string;
  isRamiSec: boolean;
  scores: Record<string, { roundScore: number; totalScore: number }>;
}

export interface RamiGameState {
  phase: RamiPhase;
  roundNumber: number;
  config: RamiConfig;
  players: RamiPlayerState[];
  currentPlayerIndex: number;
  turnStep: RamiTurnStep;
  deck: RamiCard[];
  discardPile: RamiCard[];
  melds: RamiMeld[];
  /** Temporary melds staged by current player before reaching opening threshold */
  stagedMelds: RamiMeld[];
  /** Card IDs currently staged in stagedMelds during opening turn */
  stagedOpening: boolean;
  /** ID of the card drawn by the current player during this turn (cleared on discard) */
  lastDrawnCardId?: string | null;
  lastEvent: string;
  lastRoundSummary: RamiRoundSummary | null;
  winnerId: string | null;
}

export type RamiIntent =
  | { type: 'DRAW_DECK' }
  | { type: 'DRAW_DISCARD' }
  | { type: 'STAGE_MELD'; cardIds: string[] }
  | { type: 'UNSTAGE_MELD'; meldId: string }
  | { type: 'CANCEL_STAGED' }
  | { type: 'CONFIRM_OPENING' }
  | { type: 'EXTEND_MELD'; meldId: string; cardId: string }
  | { type: 'SWAP_JOKER'; meldId: string; cardId: string }
  | { type: 'DISCARD'; cardId: string }
  | { type: 'START_NEXT_ROUND' }
  | { type: 'REMATCH' };

export type RamiResult =
  | { ok: true; state: RamiGameState }
  | { ok: false; error: string };
