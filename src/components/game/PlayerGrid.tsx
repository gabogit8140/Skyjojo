import { Shield } from 'lucide-react';
import type { SanitizedPlayerState } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import { CardView } from './CardView';

interface PlayerGridProps {
  player: SanitizedPlayerState;
  isActiveTurn?: boolean;
  canInteractCard: (index: number) => boolean;
  onCardClick: (index: number) => void;
  selectedIndex?: number | null;
  highlightAllInteractive?: boolean;
  freezeSelectable?: boolean;
  onFreezeColumn?: (col: number) => void;
}

export function PlayerGrid({
  player,
  isActiveTurn = false,
  canInteractCard,
  onCardClick,
  selectedIndex = null,
  highlightAllInteractive = false,
  freezeSelectable = false,
  onFreezeColumn,
}: PlayerGridProps) {
  const { t } = useI18n();

  return (
    <div
      className={`flex flex-col items-center w-full h-full max-w-[460px] md:max-w-[700px] xl:max-w-[660px] max-h-[540px] md:max-h-[760px] xl:max-h-[640px] iphone-landscape-grid-wrap mx-auto rounded-3xl transition-all ${
        isActiveTurn
          ? 'p-2 sm:p-2.5 border-2 border-emerald-400 ring-2 ring-emerald-400/45 bg-emerald-500/8 shadow-[0_0_32px_rgba(16,185,129,0.28)]'
          : 'p-1'
      }`}
    >
      {freezeSelectable && onFreezeColumn && (
        <div className="grid grid-cols-4 gap-2 w-full mb-1.5 shrink-0">
          {[0, 1, 2, 3].map((col) => {
            const alreadyFrozen = player.frozenColumns.includes(col);
            return (
              <button
                key={col}
                type="button"
                onClick={() => onFreezeColumn(col)}
                disabled={alreadyFrozen}
                className="min-h-[44px] rounded-xl bg-teal-500/20 hover:bg-teal-500/35 border border-teal-400/60 text-teal-200 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <Shield className="w-3.5 h-3.5" />
                {t.game.colPrefix} {col + 1}
              </button>
            );
          })}
        </div>
      )}

      {player.frozenColumns.length > 0 && !freezeSelectable && (
        <div className="grid grid-cols-4 gap-2 w-full mb-1 shrink-0">
          {[0, 1, 2, 3].map((col) => (
            <div key={col} className="flex justify-center h-4">
              {player.frozenColumns.includes(col) && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-teal-300 bg-teal-950/80 border border-teal-500/40 px-1.5 rounded-full">
                  <Shield className="w-2.5 h-2.5" /> {t.game.shieldBadge}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Fluid 4x3 grid filling available vertical & horizontal screen space */}
      <div
        className="flex-1 min-h-0 grid grid-cols-4 grid-rows-3 w-full gap-2 sm:gap-3"
        data-testid="player-grid"
      >
        {player.grid.map((card, idx) => {
          const interactive = canInteractCard(idx);
          return (
            <div
              key={card?.id ?? `empty-${idx}`}
              className="w-full h-full min-h-[44px] flex items-center justify-center"
            >
              <CardView
                card={card}
                size="md"
                highlighted={highlightAllInteractive && interactive}
                selected={selectedIndex === idx}
                disabled={!interactive}
                onClick={interactive ? () => onCardClick(idx) : undefined}
                testId={`grid-card-${idx}`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
