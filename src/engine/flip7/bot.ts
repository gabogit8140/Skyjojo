import { computeFlip7RoundScore, getFlip7Progress, getValidActionTargets } from './rules';
import type { Flip7GameState, Flip7Intent } from './types';

/**
 * Local heuristic AI for Flip 7 bots.
 * Balances bust risk against current score, Second Chance shield, and x2 multiplier.
 */
export function computeFlip7BotIntent(
  state: Flip7GameState,
  botId: string,
): Flip7Intent | null {
  if (state.phase !== 'PLAYING') return null;

  if (state.pendingAction && state.pendingAction.actorId === botId) {
    const targets = getValidActionTargets(state);
    if (targets.length === 0) return null;
    const candidates = targets
      .map((id) => state.players.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    if (state.pendingAction.action === 'second_chance') {
      const self = candidates.find((p) => p.id === botId);
      return { type: 'SELECT_ACTION_TARGET', targetPlayerId: self?.id ?? targets[0]! };
    }

    const opponents = candidates.filter((p) => p.id !== botId);
    if (opponents.length > 0) {
      // Freeze or Flip-3 the highest-scoring opponent this round
      opponents.sort((a, b) => computeFlip7RoundScore(b) - computeFlip7RoundScore(a));
      return { type: 'SELECT_ACTION_TARGET', targetPlayerId: opponents[0]!.id };
    }
    return { type: 'SELECT_ACTION_TARGET', targetPlayerId: targets[0]! };
  }

  const active = state.players[state.currentPlayerIndex];
  if (!active || active.id !== botId || active.status !== 'active') return null;

  const uniqueCount = getFlip7Progress(active);
  if (uniqueCount <= 2) return { type: 'HIT' };

  const currentScore = computeFlip7RoundScore(active);
  if (active.secondChance) {
    return currentScore >= 52 && uniqueCount >= 5 ? { type: 'STAY' } : { type: 'HIT' };
  }

  // Approximate remaining duplicate risk (higher numbers appear more often)
  const riskScore = active.numbers.reduce((acc, n) => acc + Math.max(1, n), 0) / 79;
  const hasX2 = active.modifiers.includes('x2');
  const stayThreshold = hasX2 ? 32 : 24;

  if (uniqueCount === 6 && riskScore < 0.55) {
    return { type: 'HIT' }; // Go for Flip 7 glory!
  }
  if (currentScore >= stayThreshold && riskScore >= 0.34) {
    return { type: 'STAY' };
  }
  return riskScore < 0.44 ? { type: 'HIT' } : { type: 'STAY' };
}
