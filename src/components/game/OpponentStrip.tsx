import { ArrowLeftRight, Eye, Maximize2, Shield, Sparkles } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { CardAction, SanitizedCard, SanitizedPlayerState } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import { OpponentZoomModal } from './OpponentZoomModal';

interface OpponentStripProps {
  players: SanitizedPlayerState[];
  viewerId: string;
  currentPlayerId: string | null;
  swapTargetMode: boolean;
  onSelectOpponentCard?: (playerId: string, cardIndex: number) => void;
  onSkipSwap?: () => void;
  inspectedOpponentId: string | null;
  onInspectOpponent: (playerId: string | null) => void;
}

function getMiniCardStyle(card: SanitizedCard | null): string {
  if (!card) return 'border border-dashed border-slate-700/70 bg-slate-950/30 text-slate-600';
  if (!card.faceUp || card.value === null) {
    return 'bg-slate-800 border border-slate-600/60 text-slate-500';
  }
  if (card.action === 'wildcard')
    return 'bg-gradient-to-br from-fuchsia-500 to-amber-500 text-white border border-amber-300/70';
  if (card.action === 'swap') return 'bg-violet-600 text-white border border-violet-300/70';
  if (card.action === 'peek') return 'bg-cyan-600 text-white border border-cyan-200/70';
  if (card.action === 'freeze') return 'bg-teal-600 text-white border border-teal-200/70';
  if (card.value <= -1) return 'bg-indigo-700 text-indigo-50 border border-indigo-400/60';
  if (card.value === 0) return 'bg-sky-500 text-white border border-cyan-300/70';
  if (card.value <= 4) return 'bg-emerald-500 text-white border border-emerald-300/70';
  if (card.value <= 8) return 'bg-amber-500 text-slate-950 border border-amber-200/80';
  return 'bg-rose-600 text-white border border-rose-300/70';
}

function MiniActionGlyph({ action }: { action: CardAction }) {
  switch (action) {
    case 'wildcard':
      return <Sparkles className="w-2.5 h-2.5" />;
    case 'swap':
      return <ArrowLeftRight className="w-2.5 h-2.5" />;
    case 'peek':
      return <Eye className="w-2.5 h-2.5" />;
    case 'freeze':
      return <Shield className="w-2.5 h-2.5" />;
  }
}

/**
 * High-density vertical-pod Opponent Carousel:
 * Maximizes the number of readable opponent boards visible simultaneously
 * (3+ on iPhone Portrait, 5–7 on iPhone Landscape / iPad Pro / MacBook Air),
 * with one-tap frosted-glass Zoom Inspector & All-Boards Gallery.
 */
export function OpponentStrip({
  players,
  viewerId,
  currentPlayerId,
  swapTargetMode,
  onSelectOpponentCard,
  onSkipSwap,
  inspectedOpponentId,
  onInspectOpponent,
}: OpponentStripProps) {
  const { t } = useI18n();
  const activePodRef = useRef<HTMLButtonElement | null>(null);
  const lastAutoScrolledTurnRef = useRef<string | null>(null);

  // Auto-scroll the active player's board into view ONLY when the turn changes,
  // so manual carousel scrolling by the user is never interrupted.
  useEffect(() => {
    if (!currentPlayerId || currentPlayerId === lastAutoScrolledTurnRef.current) return;
    lastAutoScrolledTurnRef.current = currentPlayerId;
    activePodRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [currentPlayerId]);

  const opponents = players.filter((p) => p.id !== viewerId);
  if (opponents.length === 0) return null;

  const isSingleOpponent = opponents.length === 1;
  const isDense = opponents.length >= 4;

  // Compact vertical pod card sizing to fit maximum readable opponent boards side-by-side
  const cardSizeClass = isSingleOpponent
    ? 'w-7 h-8 sm:w-10 sm:h-12 lg:w-11 lg:h-13 text-xs sm:text-sm lg:text-base iphone-landscape-mini-card'
    : isDense
      ? 'w-[22px] h-[25px] sm:w-8 sm:h-9 lg:w-9 lg:h-10 text-[10px] sm:text-xs lg:text-sm iphone-landscape-mini-card'
      : 'w-6 h-7 sm:w-9 sm:h-10 lg:w-10 lg:h-11 text-[10px] sm:text-xs lg:text-sm iphone-landscape-mini-card';

  const zoomTargetId =
    inspectedOpponentId ?? (swapTargetMode ? (opponents[0]?.id ?? null) : null);

  return (
    <div className="min-w-0 w-full shrink-0" data-testid="opponent-carousel">
      <div
        className={`flex items-stretch gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1 px-0.5 ${
          opponents.length <= 3 ? 'justify-center' : 'justify-start lg:justify-center'
        }`}
      >
        {opponents.map((p) => {
          const isTurn = p.id === currentPlayerId;
          const isInspected = p.id === inspectedOpponentId;
          return (
            <button
              key={p.id}
              ref={isTurn ? activePodRef : undefined}
              type="button"
              onClick={() => onInspectOpponent(p.id)}
              data-testid={`opponent-pill-${p.id}`}
              data-active-turn={isTurn ? 'true' : 'false'}
              className={`group snap-center shrink-0 flex flex-col gap-0.5 sm:gap-1 px-1.5 py-1 sm:px-2 sm:py-1.5 rounded-xl border-2 transition-all text-left cursor-pointer active:scale-[0.98] iphone-landscape-opp-pod ${
                isTurn
                  ? 'bg-amber-500/20 border-amber-400 ring-2 ring-amber-400/70 shadow-[0_0_18px_rgba(245,158,11,0.35)]'
                  : isInspected
                    ? 'bg-indigo-500/20 border-indigo-400/80'
                    : 'bg-slate-900/80 backdrop-blur-md border-[#d4be8d]/50 opacity-95 hover:opacity-100 hover:border-[#e6d2a2] shadow-md'
              }`}
            >
              {/* Compact 1-line opponent header: active badge + name + table/total */}
              <div className="flex items-center justify-between gap-1.5 w-full leading-none">
                <div className="flex items-center gap-1 min-w-0">
                  {isTurn ? (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse" />
                      {t.game.playingNow}
                    </span>
                  ) : (
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        p.connected ? 'bg-slate-400' : 'bg-rose-400'
                      }`}
                    />
                  )}
                  <span className="text-[11px] font-extrabold text-white truncate max-w-[60px] sm:max-w-[78px]">
                    {p.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[10px] font-extrabold text-emerald-300">
                    {p.visibleSum}
                  </span>
                  <span className="text-[9px] text-slate-500">/</span>
                  <span className="text-[10px] font-extrabold text-amber-300">
                    {p.totalScore}
                  </span>
                  <Maximize2 className="w-2.5 h-2.5 text-slate-400 group-hover:text-emerald-300 transition-colors" />
                </div>
              </div>

              {/* Directly readable 4x3 player mini-grid */}
              <div
                className="grid grid-cols-4 gap-[3px] shrink-0"
                data-testid={`opponent-grid-${p.id}`}
              >
                {p.grid.map((c, idx) => {
                  const colFrozen = p.frozenColumns.includes(idx % 4);
                  return (
                    <div
                      key={c?.id ?? `m-${idx}`}
                      className={`${cardSizeClass} ${getMiniCardStyle(c)} relative rounded-[4px] font-black flex items-center justify-center leading-none shadow-sm`}
                    >
                      {c && c.faceUp && c.value !== null ? (
                        c.action ? (
                          <MiniActionGlyph action={c.action} />
                        ) : (
                          <span>{c.value}</span>
                        )
                      ) : c ? (
                        <span className="w-1 h-1 rounded-[1px] rotate-45 bg-slate-600/80" />
                      ) : null}
                      {colFrozen && c && (
                        <span className="absolute -top-0.5 -right-0.5 bg-teal-600 text-white rounded-full p-[1px]">
                          <Shield className="w-2 h-2" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>

      {/* High-Premium Frosted-Glass Opponent Zoom & Multi-Player Gallery Modal */}
      <OpponentZoomModal
        opponents={opponents}
        activeOpponentId={zoomTargetId}
        currentPlayerId={currentPlayerId}
        swapTargetMode={swapTargetMode}
        onSelectOpponent={(id) => onInspectOpponent(id)}
        onSelectOpponentCard={onSelectOpponentCard}
        onSkipSwap={onSkipSwap}
        onClose={() => onInspectOpponent(null)}
      />
    </div>
  );
}
