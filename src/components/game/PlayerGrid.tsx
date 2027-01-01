import { Shield } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SanitizedCard, SanitizedPlayerState } from '../../engine/types';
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

const SPARKLE_OFFSETS = [
  { tx: '-34px', ty: '-36px', delay: '40ms' },
  { tx: '36px', ty: '-32px', delay: '90ms' },
  { tx: '-40px', ty: '8px', delay: '120ms' },
  { tx: '40px', ty: '12px', delay: '60ms' },
  { tx: '-24px', ty: '36px', delay: '140ms' },
  { tx: '28px', ty: '34px', delay: '100ms' },
];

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
  const prevPlayerIdRef = useRef<string>(player.id);
  const prevGridRef = useRef<(SanitizedCard | null)[]>(player.grid);
  const [vanishingSlots, setVanishingSlots] = useState<Record<number, SanitizedCard>>({});

  // Detect newly cleared slots (non-null -> null) for the same player and play the 3D golden shatter animation
  useEffect(() => {
    if (prevPlayerIdRef.current !== player.id) {
      prevPlayerIdRef.current = player.id;
      prevGridRef.current = player.grid;
      setVanishingSlots({});
      return;
    }

    const newlyCleared: Record<number, SanitizedCard> = {};
    let hasCleared = false;
    for (let i = 0; i < player.grid.length; i += 1) {
      const before = prevGridRef.current[i];
      const after = player.grid[i];
      if (before && !after) {
        newlyCleared[i] = before;
        hasCleared = true;
      }
    }
    prevGridRef.current = player.grid;

    if (hasCleared) {
      setVanishingSlots((prev) => ({ ...prev, ...newlyCleared }));
      const clearedKeys = Object.keys(newlyCleared).map(Number);
      const timer = window.setTimeout(() => {
        setVanishingSlots((prev) => {
          const next = { ...prev };
          for (const k of clearedKeys) {
            delete next[k];
          }
          return next;
        });
      }, 860);
      return () => window.clearTimeout(timer);
    }
  }, [player.id, player.grid]);

  return (
    <div
      className={`flex flex-col items-center w-full h-auto lg:h-full max-w-[460px] md:max-w-[700px] xl:max-w-[660px] lg:max-h-[640px] iphone-landscape-grid-wrap mx-auto rounded-2xl sm:rounded-3xl transition-all ${
        isActiveTurn
          ? 'p-1.5 sm:p-2.5 border-2 border-emerald-400 ring-2 ring-emerald-400/45 bg-emerald-500/8 shadow-[0_0_32px_rgba(16,185,129,0.28)]'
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
                className="min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-500 border border-teal-300/80 text-white text-xs font-extrabold flex items-center justify-center gap-1 shadow-md disabled:opacity-40"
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

      {/* Fluid 4x3 grid with guaranteed minimum row height on mobile so cards can never crush or overlap */}
      <div
        className="w-full lg:flex-1 lg:min-h-0 grid grid-cols-4 auto-rows-[minmax(66px,1fr)] sm:auto-rows-[minmax(78px,1fr)] lg:grid-rows-3 gap-1.5 sm:gap-3"
        data-testid="player-grid"
      >
        {player.grid.map((card, idx) => {
          const interactive = canInteractCard(idx);
          const vanishingCard = !card ? vanishingSlots[idx] : undefined;

          return (
            <div
              key={card?.id ?? `empty-${idx}`}
              className="relative w-full h-full min-h-[66px] sm:min-h-[78px] lg:min-h-0 flex items-center justify-center"
            >
              {vanishingCard ? (
                <div
                  data-testid={`clearing-card-${idx}`}
                  className="relative w-full h-full flex items-center justify-center pointer-events-none"
                >
                  <div className="casino-clear-ring" />
                  {SPARKLE_OFFSETS.map((sp, sIdx) => (
                    <span
                      key={sIdx}
                      className="casino-clear-sparkle"
                      style={
                        {
                          '--tx': sp.tx,
                          '--ty': sp.ty,
                          animationDelay: sp.delay,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                  <div className="casino-card-vanish w-full h-full">
                    <CardView card={vanishingCard} size="md" disabled />
                  </div>
                </div>
              ) : (
                <CardView
                  card={card}
                  size="md"
                  highlighted={highlightAllInteractive && interactive}
                  selected={selectedIndex === idx}
                  disabled={!interactive}
                  onClick={interactive ? () => onCardClick(idx) : undefined}
                  testId={`grid-card-${idx}`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
