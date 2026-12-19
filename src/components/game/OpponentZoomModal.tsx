import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Maximize2,
  Shield,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SanitizedPlayerState } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import { CardView } from './CardView';

interface OpponentZoomModalProps {
  opponents: SanitizedPlayerState[];
  activeOpponentId: string | null;
  currentPlayerId: string | null;
  swapTargetMode: boolean;
  onSelectOpponent: (playerId: string) => void;
  onSelectOpponentCard?: (playerId: string, cardIndex: number) => void;
  onSkipSwap?: () => void;
  onClose: () => void;
}

/**
 * High-premium frosted-glass Opponent Zoom Inspector supporting 2–8 players:
 * - Instant pill switcher & Prev/Next navigation across all opponents
 * - Full-size tactile CardView grid with Freeze Shield badges & Swap targeting
 * - Toggleable "All Boards" gallery mode to scan every opponent simultaneously
 */
export function OpponentZoomModal({
  opponents,
  activeOpponentId,
  currentPlayerId,
  swapTargetMode,
  onSelectOpponent,
  onSelectOpponentCard,
  onSkipSwap,
  onClose,
}: OpponentZoomModalProps) {
  const { lang, t } = useI18n();
  const [galleryMode, setGalleryMode] = useState(false);

  const selectedIndex = Math.max(
    0,
    opponents.findIndex((o) => o.id === activeOpponentId),
  );
  const selectedOpp = opponents[selectedIndex] ?? opponents[0];

  useEffect(() => {
    if (!activeOpponentId) {
      setGalleryMode(false);
    }
  }, [activeOpponentId]);

  useEffect(() => {
    if (!activeOpponentId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !swapTargetMode) {
        onClose();
      } else if (e.key === 'ArrowRight' && opponents.length > 1) {
        const next = opponents[(selectedIndex + 1) % opponents.length];
        if (next) onSelectOpponent(next.id);
      } else if (e.key === 'ArrowLeft' && opponents.length > 1) {
        const prev =
          opponents[(selectedIndex - 1 + opponents.length) % opponents.length];
        if (prev) onSelectOpponent(prev.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeOpponentId, onClose, onSelectOpponent, opponents, selectedIndex, swapTargetMode]);

  if (!activeOpponentId || !selectedOpp) return null;

  const stepOpponent = (delta: number) => {
    if (opponents.length <= 1) return;
    const nextIdx = (selectedIndex + delta + opponents.length) % opponents.length;
    const next = opponents[nextIdx];
    if (next) onSelectOpponent(next.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xl p-3 sm:p-6"
      style={{
        paddingTop: 'calc(var(--sat) + 12px)',
        paddingBottom: 'calc(var(--sab) + 12px)',
        paddingLeft: 'calc(var(--sal) + 12px)',
        paddingRight: 'calc(var(--sar) + 12px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`${t.game.opponentBoardTitle} ${selectedOpp.name}`}
      data-testid="opponent-zoom-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !swapTargetMode) onClose();
      }}
    >
      <div className="animate-modal-zoom w-full max-w-xl max-h-full flex flex-col rounded-3xl bg-gradient-to-b from-slate-900/95 via-[#0d1c2e]/95 to-slate-950/95 border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden">
        {/* Top Frosted Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                selectedOpp.id === currentPlayerId
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : 'bg-slate-500'
              }`}
            />
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black text-white truncate">
                {galleryMode
                  ? `${t.game.allBoards} (${opponents.length})`
                  : swapTargetMode
                    ? `${t.game.swapOpponentTitle} ${selectedOpp.name}`
                    : selectedOpp.name}
              </div>
              {!galleryMode && (
                <div className="text-[11px] text-slate-300 font-semibold">
                  {t.game.table}:{' '}
                  <span className="text-emerald-300 font-extrabold">
                    {selectedOpp.visibleSum}
                  </span>{' '}
                  · {t.game.total}:{' '}
                  <span className="text-amber-300 font-extrabold">
                    {selectedOpp.totalScore} {t.game.pts}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {opponents.length > 1 && (
              <button
                type="button"
                onClick={() => setGalleryMode((v) => !v)}
                data-testid="btn-toggle-gallery"
                className="min-h-[40px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-bold text-slate-100 flex items-center gap-1.5"
              >
                {galleryMode ? (
                  <>
                    <Maximize2 className="w-3.5 h-3.5 text-emerald-300" />
                    {t.game.singleZoom}
                  </>
                ) : (
                  <>
                    <LayoutGrid className="w-3.5 h-3.5 text-emerald-300" />
                    {t.game.allBoards}
                  </>
                )}
              </button>
            )}
            {swapTargetMode && onSkipSwap && (
              <button
                type="button"
                onClick={onSkipSwap}
                data-testid="btn-zoom-skip-swap"
                className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-slate-200"
              >
                {t.game.skipAction}
              </button>
            )}
            {!swapTargetMode && (
              <button
                type="button"
                onClick={onClose}
                aria-label={t.game.close}
                data-testid="btn-close-zoom"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 flex items-center justify-center text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Swap Target Step 2/2 Banner */}
        {swapTargetMode && (
          <div className="px-4 py-2 bg-violet-600 text-white text-xs font-extrabold text-center shrink-0">
            {lang === 'fr'
              ? '⇄ ÉCHANGE (2/2) : Touchez la carte adverse à échanger avec la vôtre.'
              : '⇄ SWAP (2/2): Tap any unshielded opponent card to trade with yours.'}
          </div>
        )}

        {/* Multi-player quick switcher pills */}
        {opponents.length > 1 && !galleryMode && (
          <div className="flex items-center gap-1.5 px-4 py-2 border-b border-white/8 overflow-x-auto no-scrollbar shrink-0 bg-slate-950/40">
            {opponents.map((opp) => {
              const isSelected = opp.id === selectedOpp.id;
              const isTurn = opp.id === currentPlayerId;
              return (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => onSelectOpponent(opp.id)}
                  data-testid={`zoom-tab-${opp.id}`}
                  className={`min-h-[38px] shrink-0 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-md shadow-emerald-500/25'
                      : 'bg-slate-900/80 text-slate-300 border-slate-700/80 hover:border-slate-500'
                  }`}
                >
                  {isTurn && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isSelected ? 'bg-slate-950' : 'bg-emerald-400'
                      }`}
                    />
                  )}
                  <span>{opp.name}</span>
                  <span
                    className={`text-[10px] font-black ${
                      isSelected ? 'text-slate-900' : 'text-amber-300'
                    }`}
                  >
                    {opp.visibleSum}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Body: Single Focused Premium Board OR All-Players Gallery */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {galleryMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {opponents.map((opp) => (
                <div
                  key={opp.id}
                  className="p-3 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectOpponent(opp.id);
                        setGalleryMode(false);
                      }}
                      className="text-left flex items-center gap-1.5 hover:text-emerald-300 transition-colors"
                    >
                      <span className="text-xs font-extrabold text-white">{opp.name}</span>
                      <Maximize2 className="w-3 h-3 text-slate-400" />
                    </button>
                    <span className="text-[11px] font-bold text-slate-300">
                      <span className="text-emerald-300">{opp.visibleSum}</span> /{' '}
                      <span className="text-amber-300">{opp.totalScore}</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {opp.grid.map((card, idx) => {
                      const colFrozen = opp.frozenColumns.includes(idx % 4);
                      const canPick = swapTargetMode && card !== null && !colFrozen;
                      return (
                        <div key={card?.id ?? `g-${opp.id}-${idx}`} className="relative aspect-[3/4]">
                          <CardView
                            card={card}
                            size="md"
                            highlighted={canPick}
                            disabled={!canPick}
                            onClick={
                              canPick && onSelectOpponentCard
                                ? () => onSelectOpponentCard(opp.id, idx)
                                : undefined
                            }
                          />
                          {colFrozen && card && (
                            <span className="absolute -top-1 -right-1 bg-teal-600 text-white rounded-full p-0.5 shadow">
                              <Shield className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 sm:gap-4">
              {opponents.length > 1 && (
                <button
                  type="button"
                  onClick={() => stepOpponent(-1)}
                  aria-label="Previous opponent"
                  data-testid="btn-zoom-prev"
                  className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <div className="w-full max-w-[340px] sm:max-w-[380px] space-y-2">
                {selectedOpp.frozenColumns.length > 0 && (
                  <div className="grid grid-cols-4 gap-2">
                    {[0, 1, 2, 3].map((col) => (
                      <div key={col} className="flex justify-center h-4">
                        {selectedOpp.frozenColumns.includes(col) && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-teal-300 bg-teal-950/90 border border-teal-400/50 px-1.5 rounded-full">
                            <Shield className="w-2.5 h-2.5" /> {t.game.shieldBadge}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
                  {selectedOpp.grid.map((card, idx) => {
                    const colFrozen = selectedOpp.frozenColumns.includes(idx % 4);
                    const canPick = swapTargetMode && card !== null && !colFrozen;
                    return (
                      <div
                        key={card?.id ?? `z-${idx}`}
                        className="relative aspect-[3/4] w-full"
                      >
                        <CardView
                          card={card}
                          size="md"
                          highlighted={canPick}
                          disabled={!canPick}
                          onClick={
                            canPick && onSelectOpponentCard
                              ? () => onSelectOpponentCard(selectedOpp.id, idx)
                              : undefined
                          }
                          testId={`zoom-card-${idx}`}
                        />
                        {colFrozen && card && (
                          <span className="absolute -top-1 -right-1 bg-teal-600 text-white rounded-full p-1 shadow">
                            <Shield className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {opponents.length > 1 && (
                <button
                  type="button"
                  onClick={() => stepOpponent(1)}
                  aria-label="Next opponent"
                  data-testid="btn-zoom-next"
                  className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/8 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-200 shrink-0"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
