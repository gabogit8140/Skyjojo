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
    <div className="felt-tray flex items-center justify-center gap-2.5 sm:gap-5 px-3 py-1.5 sm:px-5 sm:py-3 rounded-2xl sm:rounded-[28px] border-2 backdrop-blur-md shrink-0">
      <div className="flex flex-col items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          disabled={!canDraw}
          onClick={onDrawDeck}
          data-testid="btn-draw-deck"
          aria-label={t.game.deck}
          className={`card-interactive premium-card-back casino-deck-stack relative w-[54px] h-[74px] sm:w-[84px] sm:h-[116px] lg:w-[100px] lg:h-[138px] iphone-landscape-pile rounded-xl sm:rounded-2xl border-[3px] border-white/95 flex flex-col items-center justify-center gap-0.5 sm:gap-1.5 ${
            canDraw
              ? 'ring-2 ring-emerald-300/90 cursor-pointer'
              : 'opacity-85'
          }`}
        >
          <div className="absolute inset-1 sm:inset-1.5 rounded-[7px] sm:rounded-[9px] border border-[#e2cca0]/45 pointer-events-none" />
          <Layers className="w-4 h-4 sm:w-6 sm:h-6 text-[#e2cca0] drop-shadow" />
          <span className="text-[11px] sm:text-xs font-extrabold text-white">{deckCount}</span>
        </button>
        <span className="text-[9px] sm:text-[10px] font-extrabold tracking-widest text-[#e2cca0] uppercase">
          {t.game.deck}
        </span>
      </div>

      <div className="flex flex-col items-center gap-1 sm:gap-1.5">
        <CardView
          card={discardTop}
          size="pile"
          highlighted={canDraw && discardTop !== null}
          disabled={!(canDraw && discardTop !== null)}
          onClick={canDraw && discardTop ? onDrawDiscard : undefined}
          testId="btn-draw-discard"
        />
        <span className="text-[9px] sm:text-[10px] font-extrabold tracking-widest text-[#e2cca0] uppercase">
          {t.game.discard}
        </span>
      </div>

      {drawnCard && (
        <div className="flex flex-col items-center gap-1 sm:gap-1.5 pl-2.5 sm:pl-3 border-l border-[#e2cca0]/30">
          <CardView card={drawnCard} size="pile" selected testId="held-drawn-card" />
          <span className="text-[9px] sm:text-[10px] font-extrabold tracking-widest text-amber-300 uppercase">
            {t.game.holding}
          </span>
        </div>
      )}
    </div>
  );
}
