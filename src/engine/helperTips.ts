import type { Translations } from '../i18n/translations';
import type { PlayerViewState } from './types';

/**
 * Computes a concise, context-aware tactical tip for the active viewer based
 * on the exact phase, turn step, discard top value, or drawn card.
 */
export function getContextualHelperTip(
  view: PlayerViewState,
  isMyTurn: boolean,
  needsInitialFlips: boolean,
  t: Translations,
): string {
  const tips = t.game.helperTips;

  if (view.phase === 'INITIAL_FLIP') {
    return needsInitialFlips ? tips.initialFlip : tips.waiting;
  }

  if (!isMyTurn) {
    return tips.waiting;
  }

  switch (view.turnStep) {
    case 'DRAW': {
      const top = view.discardTop;
      if (top && !top.action && top.value <= 2) {
        return tips.drawLowDiscard(top.value);
      }
      return tips.drawGeneral;
    }
    case 'DECIDE_DRAWN': {
      const card = view.drawnCard;
      if (!card) return tips.drawGeneral;
      if (card.action) return tips.holdingAction;
      if (card.value <= 2) return tips.holdingLow(card.value);
      if (card.value <= 6) return tips.holdingMid(card.value);
      return tips.holdingHigh(card.value);
    }
    case 'FLIP_AFTER_DISCARD':
      return tips.flipAfterDiscard;
    case 'RESOLVE_SWAP_OWN':
      return tips.swapOwn;
    case 'RESOLVE_SWAP_TARGET':
      return tips.swapTarget;
    case 'RESOLVE_PEEK':
      return tips.peek;
    case 'RESOLVE_FREEZE':
      return tips.freeze;
  }
}
