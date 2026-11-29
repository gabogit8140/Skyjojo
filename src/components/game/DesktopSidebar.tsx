import { Keyboard, Sparkles, Trophy } from 'lucide-react';
import type { PlayerViewState } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import type { ReactionId } from '../../network/protocol';

interface DesktopSidebarProps {
  view: PlayerViewState;
  activePlayerId: string | null;
  onSendReaction: (reactionId: ReactionId) => void;
}

const REACTION_IDS: ReactionId[] = ['fire', 'devil', 'cry', 'gg', 'ice', 'bolt'];

/**
 * Widescreen frosted-glass sidebar displayed on iPad Pro (1024px+) and MacBook Air:
 * eliminates side empty space with live ranked standings, 1-tap brag reactions,
 * and keyboard shortcut hints.
 */
export function DesktopSidebar({
  view,
  activePlayerId,
  onSendReaction,
}: DesktopSidebarProps) {
  const { lang, t } = useI18n();
  const sorted = [...view.players].sort((a, b) => a.totalScore - b.totalScore);

  return (
    <aside
      data-testid="desktop-sidebar"
      className="hidden xl:flex flex-col w-[248px] 2xl:w-[276px] h-full shrink-0 gap-3"
    >
      {/* Live Ranked Scoreboard */}
      <div className="felt-tray flex-1 min-h-0 flex flex-col rounded-2xl border border-white/10 p-3 overflow-hidden">
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10 shrink-0">
          <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            {t.game.roundShort}
            {view.roundNumber} · {view.rules.targetScore} {t.game.pts}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
          {sorted.map((p, rank) => {
            const isActive = p.id === activePlayerId;
            const isSelf = p.id === view.viewerId;
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between px-2.5 py-2 rounded-xl border text-xs transition-all ${
                  isActive
                    ? 'bg-emerald-500/18 border-emerald-400/70'
                    : isSelf
                      ? 'bg-indigo-500/12 border-indigo-400/35'
                      : 'bg-slate-900/70 border-white/8'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-black text-slate-400 w-4">#{rank + 1}</span>
                  <div className="min-w-0">
                    <div className="font-extrabold text-white truncate flex items-center gap-1">
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      )}
                      <span className="truncate">{p.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {t.game.table}: <strong className="text-emerald-300">{p.visibleSum}</strong>
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-black text-amber-300 leading-none">
                    {p.totalScore}
                  </div>
                  <div className="text-[9px] text-slate-400 uppercase">{t.game.pts}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 1-Tap Quick Brag Reactions */}
      <div className="felt-tray rounded-2xl border border-white/10 p-3 space-y-2 shrink-0">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          {t.game.chatTitle}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {REACTION_IDS.map((rid) => (
            <button
              key={rid}
              type="button"
              onClick={() => onSendReaction(rid)}
              className="min-h-[36px] px-2 rounded-xl bg-slate-900/80 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/50 text-[11px] font-bold text-slate-100 truncate transition-colors"
            >
              {t.game.reactions[rid]}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Keyboard Shortcuts Pill */}
      <div className="felt-tray rounded-xl border border-white/10 px-3 py-2 flex items-center justify-between text-[10px] font-semibold text-slate-400 shrink-0">
        <span className="flex items-center gap-1">
          <Keyboard className="w-3.5 h-3.5 text-slate-400" />
          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">D</kbd>{' '}
          {t.game.deck}
        </span>
        <span>
          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">S</kbd>{' '}
          {t.game.discard}
        </span>
        <span>
          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">X</kbd>{' '}
          {lang === 'fr' ? 'Retourner' : 'Flip'}
        </span>
      </div>
    </aside>
  );
}
