import { useEffect, useState } from 'react';
import type { PlayerIntent, PlayerViewState } from '../engine/types';

interface UseTableControlsOptions {
  view: PlayerViewState;
  isMyTurn: boolean;
  disabled: boolean;
  onIntent: (intent: PlayerIntent) => void;
}

/**
 * Encapsulates the optional turn countdown timer and desktop keyboard shortcuts
 * (D = draw deck, S = take discard, X = discard drawn card) for MacBook Air play.
 */
export function useTableControls({
  view,
  isMyTurn,
  disabled,
  onIntent,
}: UseTableControlsOptions): number | null {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (view.phase !== 'PLAYING' || view.rules.turnTimerSeconds === 0) {
      setSecondsLeft(null);
      return;
    }
    const tick = () => {
      const elapsed = Math.floor((Date.now() - view.turnStartedAt) / 1000);
      setSecondsLeft(Math.max(0, view.rules.turnTimerSeconds - elapsed));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [view.phase, view.rules.turnTimerSeconds, view.turnStartedAt]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled || !isMyTurn || view.phase !== 'PLAYING') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const key = e.key.toLowerCase();
      if (key === 'd' && view.turnStep === 'DRAW') {
        onIntent({ type: 'DRAW_DECK' });
      } else if (key === 's' && view.turnStep === 'DRAW' && view.discardTop) {
        onIntent({ type: 'DRAW_DISCARD' });
      } else if (
        key === 'x' &&
        view.turnStep === 'DECIDE_DRAWN' &&
        view.drawnFrom === 'deck'
      ) {
        onIntent({ type: 'DISCARD_DRAWN' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, isMyTurn, onIntent, view.discardTop, view.drawnFrom, view.phase, view.turnStep]);

  return secondsLeft;
}
