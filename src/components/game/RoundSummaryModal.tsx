import { RotateCcw, Sparkles, Trophy } from 'lucide-react';
import type { GamePhase, RoundSummary, SanitizedPlayerState } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import { InlineRoomNameEditor } from '../common/InlineRoomNameEditor';

interface RoundSummaryModalProps {
  phase: GamePhase;
  summary: RoundSummary;
  players: SanitizedPlayerState[];
  lastEvent: string;
  isHost: boolean;
  roomName: string;
  onRenameRoom: (newName: string) => void;
  onNextRound: () => void;
  onRematch: () => void;
  onLeave: () => void;
}

export function RoundSummaryModal({
  phase,
  summary,
  players,
  lastEvent,
  isHost,
  roomName,
  onRenameRoom,
  onNextRound,
  onRematch,
  onLeave,
}: RoundSummaryModalProps) {
  const { lang, t } = useI18n();
  const sorted = [...players].sort((a, b) => a.totalScore - b.totalScore);
  const winner = sorted[0];
  const localizedSummaryNote =
    phase === 'GAME_END' && winner
      ? lang === 'fr'
        ? `${winner.name} remporte la partie avec ${winner.totalScore} pts !`
        : `${winner.name} wins the match with ${winner.totalScore} pts!`
      : lang === 'fr'
        ? `Manche ${summary.roundNumber} terminée !`
        : lastEvent;
  const totalRounds = Math.max(1, ...players.map((p) => p.roundScores.length));
  const roundCols = Array.from({ length: totalRounds }, (_, i) => i);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4">
      <div className="animate-modal-zoom w-full max-w-lg max-h-[85dvh] flex flex-col rounded-3xl bg-slate-900 border border-white/15 p-5 space-y-4 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-6 h-6 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-lg font-black text-white truncate">
                {phase === 'GAME_END'
                  ? t.game.gameOver
                  : `${t.game.roundComplete} (${t.game.roundShort}${summary.roundNumber})`}
              </h2>
              <p className="text-xs text-slate-400">{localizedSummaryNote}</p>
            </div>
          </div>
          <InlineRoomNameEditor
            roomName={roomName}
            onRename={onRenameRoom}
            testId="summary-room-name"
            compact
          />
        </div>

        {/* Round-by-Round Scoreboard Table */}
        <div className="flex-1 min-h-0 overflow-auto rounded-2xl border border-white/10 bg-slate-950/60">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-2 px-3">#</th>
                {roundCols.map((rIdx) => (
                  <th key={rIdx} className="py-2 px-2 text-center">
                    {lang === 'fr' ? `M${rIdx + 1}` : `R${rIdx + 1}`}
                  </th>
                ))}
                <th className="py-2 px-3 text-right text-amber-300">{t.game.total}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p, rank) => {
                const wasDoubled = summary.doubledPlayerId === p.id;
                const wasShielded = summary.shieldedPlayerId === p.id;
                return (
                  <tr
                    key={p.id}
                    className={`border-b border-white/5 ${
                      rank === 0 ? 'bg-emerald-500/12' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-black text-slate-400">#{rank + 1}</span>
                        <span className="font-bold text-white">{p.name}</span>
                        {wasDoubled && (
                          <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">
                            {t.game.doublePenaltyBadge}
                          </span>
                        )}
                        {wasShielded && (
                          <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300">
                            {t.game.shieldedBadge}
                          </span>
                        )}
                      </div>
                    </td>
                    {roundCols.map((rIdx) => (
                      <td key={rIdx} className="py-2.5 px-2 text-center text-slate-300 font-semibold">
                        {p.roundScores[rIdx] ?? '—'}
                      </td>
                    ))}
                    <td className="py-2.5 px-3 text-right font-black text-amber-300">
                      {p.totalScore}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex gap-2 shrink-0">
          {phase === 'ROUND_END' && isHost && (
            <button
              type="button"
              onClick={onNextRound}
              data-testid="btn-next-round"
              className="flex-1 min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              {t.game.dealNextRound}
            </button>
          )}
          {phase === 'GAME_END' && isHost && (
            <button
              type="button"
              onClick={onRematch}
              data-testid="btn-quick-rematch"
              className="flex-1 min-h-[48px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {lang === 'fr' ? 'Revanche rapide' : 'Quick Rematch'}
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            className="min-h-[48px] px-4 rounded-xl bg-slate-800 text-slate-200 font-bold text-sm"
          >
            {t.game.exit}
          </button>
        </div>
      </div>
    </div>
  );
}
