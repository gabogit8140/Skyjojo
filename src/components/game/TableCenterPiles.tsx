import { Layers } from 'lucide-react';
import type { Card, TurnStep } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import { CardView } from './CardView';

interface TableCenterPilesProps {
  deckCount: number;
  discardTop: Card | null;
  drawnCard: Card | null;
  isMyTurn: boolean;
  turnStep: TurnStep;
  onDrawDeck: () => void;
  onDrawDiscard: () => void;
}

export function TableCenterPiles({
  deckCount,
  discardTop,
  drawnCard,
  isMyTurn,
  turnStep,
  onDrawDeck,
  onDrawDiscard,
}: TableCenterPilesProps) {
  const { t } = useI18n();
  const canDraw = isMyTurn && turnStep === 'DRAW';

  return (
    <div className="felt-tray flex items-center justify-center gap-3.5 sm:gap-5 px-4 py-2.5 rounded-2xl border border-white/10 backdrop-blur-md shrink-0">
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          disabled={!canDraw}
          onClick={onDrawDeck}
          data-testid="btn-draw-deck"
          aria-label={t.game.deck}
          className={`card-interactive premium-card-back relative w-[74px] h-[102px] sm:w-[88px] sm:h-[122px] lg:w-[100px] lg:h-[138px] iphone-landscape-pile rounded-2xl border flex flex-col items-center justify-center gap-1.5 ${
            canDraw
              ? 'border-emerald-400 ring-2 ring-emerald-400/50 cursor-pointer'
              : 'border-slate-600/60 opacity-80'
          }`}
        >
          <div className="absolute inset-1.5 rounded-[10px] border border-white/12 pointer-events-none" />
          <Layers className="w-6 h-6 text-emerald-300 drop-shadow" />
          <span className="text-xs font-extrabold text-slate-100">{deckCount}</span>
        </button>
        <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
          {t.game.deck}
        </span>
      </div>

      <div className="flex flex-col items-center gap-1">
        <CardView
          card={discardTop}
          size="pile"
          highlighted={canDraw && discardTop !== null}
          disabled={!(canDraw && discardTop !== null)}
          onClick={canDraw && discardTop ? onDrawDiscard : undefined}
          testId="btn-draw-discard"
        />
        <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
          {t.game.discard}
        </span>
      </div>

      {drawnCard && (
        <div className="flex flex-col items-center gap-1 pl-3 border-l border-white/10">
          <CardView card={drawnCard} size="pile" selected testId="held-drawn-card" />
          <span className="text-[10px] font-extrabold text-amber-300 uppercase tracking-wider">
            {t.game.holding}
          </span>
        </div>
      )}
    </div>
  );
}
