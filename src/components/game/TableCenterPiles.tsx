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
    <div className="felt-tray flex items-center justify-center gap-3.5 sm:gap-5 px-5 py-3 rounded-[28px] border-2 backdrop-blur-md shrink-0">
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          disabled={!canDraw}
          onClick={onDrawDeck}
          data-testid="btn-draw-deck"
          aria-label={t.game.deck}
          className={`card-interactive premium-card-back casino-deck-stack relative w-[74px] h-[102px] sm:w-[88px] sm:h-[122px] lg:w-[100px] lg:h-[138px] iphone-landscape-pile rounded-2xl border-[3px] border-white/95 flex flex-col items-center justify-center gap-1.5 ${
            canDraw
              ? 'ring-2 ring-emerald-300/90 cursor-pointer'
              : 'opacity-85'
          }`}
        >
          <div className="absolute inset-1.5 rounded-[9px] border border-[#e2cca0]/45 pointer-events-none" />
          <Layers className="w-6 h-6 text-[#e2cca0] drop-shadow" />
          <span className="text-xs font-extrabold text-white">{deckCount}</span>
        </button>
        <span className="text-[10px] font-extrabold tracking-widest text-[#e2cca0] uppercase">
          {t.game.deck}
        </span>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <CardView
          card={discardTop}
          size="pile"
          highlighted={canDraw && discardTop !== null}
          disabled={!(canDraw && discardTop !== null)}
          onClick={canDraw && discardTop ? onDrawDiscard : undefined}
          testId="btn-draw-discard"
        />
        <span className="text-[10px] font-extrabold tracking-widest text-[#e2cca0] uppercase">
          {t.game.discard}
        </span>
      </div>

      {drawnCard && (
        <div className="flex flex-col items-center gap-1.5 pl-3 border-l border-[#e2cca0]/30">
          <CardView card={drawnCard} size="pile" selected testId="held-drawn-card" />
          <span className="text-[10px] font-extrabold tracking-widest text-amber-300 uppercase">
            {t.game.holding}
          </span>
        </div>
      )}
    </div>
  );
}
