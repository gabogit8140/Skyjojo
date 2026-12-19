export type Flip7Modifier = '+2' | '+4' | '+6' | '+8' | '+10' | 'x2';
export type Flip7Action = 'freeze' | 'flip3' | 'second_chance';
export type Flip7Magic = 'oracle' | 'wild' | 'lucky_bonus' | 'swap_high';

export type Flip7Card =
  | { id: string; kind: 'number'; value: number }
  | { id: string; kind: 'modifier'; modifier: Flip7Modifier }
  | { id: string; kind: 'action'; action: Flip7Action }
  | { id: string; kind: 'magic'; magic: Flip7Magic };

export type Flip7PlayerStatus = 'active' | 'stayed' | 'frozen' | 'busted';

export type Flip7Phase = 'PLAYING' | 'ROUND_END' | 'GAME_END';

export interface Flip7PlayerState {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  numbers: number[];
  numberCards: Flip7Card[];
  modifiers: Flip7Modifier[];
  magicCards: Flip7Magic[];
  wildCount: number;
  luckyBonus: number;
  secondChance: boolean;
  status: Flip7PlayerStatus;
  roundScores: number[];
  totalScore: number;
  achievedFlip7: boolean;
}

export interface Flip7PendingAction {
  actorId: string;
  action: Flip7Action;
  cardId: string;
}

export interface Flip7RoundSummary {
  roundNumber: number;
  flip7PlayerId: string | null;
  scores: Record<string, { roundScore: number; totalScore: number; status: Flip7PlayerStatus; achievedFlip7: boolean }>;
}

export interface Flip7GameState {
  phase: Flip7Phase;
  roundNumber: number;
  targetScore: number;
  magicEnabled: boolean;
  players: Flip7PlayerState[];
  currentPlayerIndex: number;
  deck: Flip7Card[];
  discardPile: Flip7Card[];
  peekedTop: Flip7Card[];
  pendingAction: Flip7PendingAction | null;
  lastEvent: string;
  lastRoundSummary: Flip7RoundSummary | null;
  winnerId: string | null;
  dealerIndex: number;
}

export type Flip7Intent =
  | { type: 'HIT' }
  | { type: 'STAY' }
  | { type: 'SELECT_ACTION_TARGET'; targetPlayerId: string }
  | { type: 'START_NEXT_ROUND' }
  | { type: 'REMATCH' };

export type Flip7Result =
  | { ok: true; state: Flip7GameState }
  | { ok: false; error: string };
