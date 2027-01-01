import {
  BookOpen,
  Flame,
  Hand,
  LogOut,
  Play,
  RotateCcw,
  Shield,
  Snowflake,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { computeFlip7BotIntent } from '../../engine/flip7/bot';
import {
  applyFlip7Intent,
  computeFlip7RoundScore,
  createFlip7Game,
  getFlip7Progress,
  getValidActionTargets,
} from '../../engine/flip7/rules';
import type { Flip7GameState, Flip7Intent, Flip7PlayerState } from '../../engine/flip7/types';
import { useI18n } from '../../i18n/LanguageContext';
import {
  clearRoomGameSnapshot,
  loadRoomGameSnapshot,
  saveRoomGameSnapshot,
  type RoomGameType,
} from '../../storage/savedRoomGames';
import { BrandMark } from '../common/BrandMark';
import { LanguageToggle } from '../common/LanguageToggle';
import { RoomGameSwitcher } from '../common/RoomGameSwitcher';
import { ThemeToggle } from '../common/ThemeToggle';
import { Flip7ModifierBadge, Flip7NumberCard } from './Flip7CardBadge';
import { Flip7RulesModal } from './Flip7RulesModal';

interface Flip7TableProps {
  playerNames: string[];
  vsBots: boolean;
  botCount: number;
  roomCode?: string;
  isHost?: boolean;
  savedGames?: RoomGameType[];
  onSwitchGame?: (gameType: RoomGameType) => void;
  onResetGame?: () => void;
  onExit: () => void;
}

function StatusPill({ player, lang }: { player: Flip7PlayerState; lang: 'en' | 'fr' }) {
  if (player.achievedFlip7) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase animate-pulse">
        <Sparkles className="w-3 h-3" /> FLIP 7!
      </span>
    );
  }
  if (player.status === 'busted') {
    return (
      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/60 text-rose-300 text-[10px] font-black uppercase">
        {lang === 'fr' ? 'BRÛLÉ' : 'BUST'}
      </span>
    );
  }
  if (player.status === 'frozen') {
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 text-[10px] font-black uppercase">
        <Snowflake className="w-3 h-3" /> {lang === 'fr' ? 'GELÉ' : 'FROZEN'}
      </span>
    );
  }
  if (player.status === 'stayed') {
    return (
      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 text-[10px] font-black uppercase">
        {lang === 'fr' ? 'POSÉ' : 'STAYED'}
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[10px] font-black uppercase">
      {lang === 'fr' ? 'EN JEU' : 'ACTIVE'}
    </span>
  );
}

function localizeFlip7Event(event: string, lang: 'en' | 'fr'): string {
  if (lang !== 'fr') return event;
  return event
    .replace('New Flip 7 game ready!', 'Nouvelle partie de Flip 7 prête !')
    .replace(/Round (\d+) — (.+)'s turn!/, 'Manche $1 — Tour de $2 !')
    .replace(/Round (\d+) complete!/, 'Manche $1 terminée !')
    .replace(/FLIP 7! Round (\d+) complete \(\+15 bonus\)!/, 'FLIP 7 ! Manche $1 terminée (+15 bonus) !')
    .replace(/(.+) wins Flip 7 with (\d+) points!/, '$1 gagne Flip 7 avec $2 points !')
    .replace(/(.+) flipped a (\d+) \((\d+)\/7\)\./, '$1 a retourné un $2 ($3/7).')
    .replace(/(.+) grabbed modifier (.+)!/, '$1 a gagné le bonus $2 !')
    .replace(/(.+) drew a duplicate (\d+) and BUSTED!/, '$1 a pioché un doublon ($2) et BRÛLE !')
    .replace(/(.+) used Second Chance to avoid busting on (\d+)!/, '$1 utilise Seconde Chance contre le $2 !')
    .replace(/(.+) stayed and banked (\d+) pts!/, '$1 reste et sécurise $2 pts !')
    .replace(/(.+) was FROZEN and banked (\d+) pts!/, '$1 est GELÉ et sécurise $2 pts !')
    .replace(/(.+) was FROZEN!/, '$1 est GELÉ !')
    .replace(/(.+) is protected by Second Chance!/, '$1 est protégé par Seconde Chance !')
    .replace(/(.+) received Second Chance!/, '$1 a reçu Seconde Chance !')
    .replace(/(.+) survived Flip 3 \((\d+) cards drawn\)!/, '$1 a survécu à Flip 3 ($2 cartes) !')
    .replace(/(.+) drew (FREEZE|FLIP 3|SECOND CHANCE) — choose a target player!/, '$1 a pioché $2 — choisissez une cible !')
    .replace(/(.+) drew a WILD Star \((\d+)\/7 — never busts\)!/, '$1 a pioché une Étoile WILD ($2/7) !')
    .replace(/(.+) drew LUCKY \+5 bonus points!/, '$1 a pioché CHANCE +5 pts !')
    .replace(/(.+) cast ORACLE and peeks at the next (\d+) card\(s\)!/, '$1 lance ORACLE et voit les $2 prochaines cartes !');
}

export function Flip7Table({
  playerNames,
  vsBots,
  botCount,
  roomCode,
  isHost: _isHost = true,
  savedGames = [],
  onSwitchGame,
  onResetGame,
  onExit,
}: Flip7TableProps) {
  const { lang } = useI18n();
  const [state, setState] = useState<Flip7GameState>(() => {
    if (roomCode) {
      const saved = loadRoomGameSnapshot<Flip7GameState>(roomCode, 'flip7');
      if (saved && Array.isArray(saved.players) && saved.players.length > 0) {
        return saved;
      }
    }
    const botNames = ['Nova Bot', 'Atlas Bot', 'Luna Bot', 'Orion Bot', 'Echo Bot'];
    if (vsBots) {
      const human = playerNames[0]?.trim() || (lang === 'fr' ? 'Joueur 1' : 'Player 1');
      return createFlip7Game([
        { id: 'f7-human', name: human, isHost: true, isBot: false },
        ...Array.from({ length: Math.min(5, Math.max(1, botCount)) }, (_, idx) => ({
          id: `f7-bot-${idx + 1}`,
          name: botNames[idx] ?? `Bot ${idx + 1}`,
          isHost: false,
          isBot: true,
        })),
      ]);
    }
    return createFlip7Game(
      playerNames.map((n, idx) => ({
        id: `f7-p-${idx + 1}`,
        name: n.trim() || `${lang === 'fr' ? 'Joueur' : 'Player'} ${idx + 1}`,
        isHost: idx === 0,
        isBot: false,
      })),
    );
  });
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  // Auto-save Flip 7 match state per room whenever it progresses
  useEffect(() => {
    if (!roomCode) return;
    if (state.phase === 'GAME_END') {
      clearRoomGameSnapshot(roomCode, 'flip7');
      return;
    }
    saveRoomGameSnapshot(roomCode, 'flip7', state, state.roundNumber);
  }, [roomCode, state]);

  const dispatch = (actorId: string, intent: Flip7Intent) => {
    setState((prev) => {
      const res = applyFlip7Intent(prev, actorId, intent);
      if (!res.ok) {
        setErrorToast(res.error);
        window.setTimeout(() => setErrorToast((curr) => (curr === res.error ? null : curr)), 2600);
        return prev;
      }
      return res.state;
    });
  };

  // Automatic local bot AI turns
  useEffect(() => {
    if (state.phase !== 'PLAYING') return;
    const actingId = state.pendingAction
      ? state.pendingAction.actorId
      : state.players[state.currentPlayerIndex]?.id;
    const actor = state.players.find((p) => p.id === actingId);
    if (!actor?.isBot) return;

    const timer = window.setTimeout(() => {
      const botIntent = computeFlip7BotIntent(state, actor.id);
      if (botIntent) {
        dispatch(actor.id, botIntent);
      }
    }, 620);
    return () => window.clearTimeout(timer);
  }, [state]);

  const activePlayer = state.players[state.currentPlayerIndex] ?? state.players[0]!;
  const pendingActor = state.pendingAction
    ? state.players.find((p) => p.id === state.pendingAction?.actorId) ?? null
    : null;
  const focusPlayer = vsBots
    ? state.players.find((p) => !p.isBot) ?? activePlayer
    : pendingActor ?? activePlayer;
  const isHumanActing = !vsBots
    ? true
    : state.pendingAction
      ? pendingActor?.id === focusPlayer.id
      : activePlayer.id === focusPlayer.id && activePlayer.status === 'active';

  const opponents = state.players.filter((p) => p.id !== focusPlayer.id);
  const validTargets = getValidActionTargets(state);
  const focusRoundScore = computeFlip7RoundScore(focusPlayer);
  const sortedStandings = [...state.players].sort((a, b) => b.totalScore - a.totalScore);
  const winner = state.players.find((p) => p.id === state.winnerId) ?? sortedStandings[0];

  return (
    <div className="flex-1 min-h-0 flex flex-col" data-testid="flip7-table">
      {/* Header */}
      <header className="flex items-center justify-between px-2.5 sm:px-5 py-2 border-b border-slate-800/80 shrink-0 gap-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="hidden sm:flex shrink-0">
            <BrandMark size="sm" />
          </div>
          <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-[11px] font-black uppercase tracking-wide whitespace-nowrap shrink-0">
            Flip 7 · {lang === 'fr' ? 'M' : 'R'}{state.roundNumber}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline-flex px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[11px] font-bold text-slate-300">
            {lang === 'fr' ? 'Pioche' : 'Deck'}: {state.deck.length}
          </span>
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            aria-label={lang === 'fr' ? 'Règles de Flip 7' : 'Flip 7 Rules'}
            data-testid="btn-flip7-rules"
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-amber-400/60 flex items-center justify-center gap-1 text-xs font-bold text-amber-300"
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">{lang === 'fr' ? 'Règles' : 'Rules'}</span>
          </button>
          <ThemeToggle />
          <LanguageToggle />
          <button
            type="button"
            onClick={() => {
              if (roomCode) clearRoomGameSnapshot(roomCode, 'flip7');
              if (onResetGame) {
                onResetGame();
              }
              setState(
                createFlip7Game(
                  state.players.map((p) => ({
                    id: p.id,
                    name: p.name,
                    isHost: p.isHost,
                    isBot: p.isBot,
                  })),
                  state.targetScore,
                  state.magicEnabled,
                ),
              );
            }}
            data-testid="btn-stop-flip7"
            aria-label={lang === 'fr' ? 'Arrêter / Nouvelle partie' : 'Stop / New Game'}
            title={lang === 'fr' ? 'Arrêter la partie en cours' : 'Stop current game'}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-900 border border-slate-700 hover:border-amber-400/60 flex items-center justify-center text-amber-300"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onExit}
            aria-label={lang === 'fr' ? 'Quitter Flip 7' : 'Exit Flip 7'}
            data-testid="btn-exit-flip7"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-900 border border-slate-700 hover:border-rose-400/60 flex items-center justify-center text-rose-300"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-2.5 flex flex-col gap-2.5 max-w-4xl w-full mx-auto">
        {roomCode && onSwitchGame && (
          <RoomGameSwitcher
            activeGame="flip7"
            savedGames={savedGames}
            canSwitch
            onSelect={onSwitchGame}
          />
        )}
        {/* Live Event Banner */}
        <div
          data-testid="flip7-event-banner"
          className="px-3.5 py-2 rounded-2xl bg-slate-900/90 border border-slate-800 text-xs font-bold text-emerald-300 flex items-center justify-between gap-2"
        >
          <span className="truncate">{localizeFlip7Event(state.lastEvent, lang)}</span>
          <span className="text-[11px] font-extrabold text-amber-300 shrink-0">
            {lang === 'fr' ? 'Objectif' : 'Goal'}: {state.targetScore}
          </span>
        </div>

        {/* Opponents Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {opponents.map((opp) => {
            const isTurn = state.phase === 'PLAYING' && activePlayer.id === opp.id && !state.pendingAction;
            const roundPts = computeFlip7RoundScore(opp);
            return (
              <div
                key={opp.id}
                className={`rounded-2xl p-2.5 border space-y-2 transition-all ${
                  isTurn
                    ? 'bg-emerald-500/10 border-emerald-400 shadow-md shadow-emerald-500/15'
                    : 'bg-slate-900/80 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-extrabold text-white truncate">{opp.name}</span>
                    {opp.secondChance && (
                      <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-label="Second Chance" />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusPill player={opp} lang={lang} />
                    <span className="text-xs font-black text-amber-300">{opp.totalScore}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5 min-h-[44px]">
                  {opp.numbers.length === 0 ? (
                    <span className="text-[10px] text-slate-500 italic">
                      {lang === 'fr' ? 'Aucune carte' : 'No cards yet'}
                    </span>
                  ) : (
                    opp.numbers.map((num, idx) => (
                      <Flip7NumberCard key={`${opp.id}-${num}-${idx}`} value={num} small />
                    ))
                  )}
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                  <div className="flex items-center gap-1 flex-wrap">
                    <span>{getFlip7Progress(opp)}/7</span>
                    {opp.wildCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/20 border border-fuchsia-400/50 text-fuchsia-300">
                        ✨×{opp.wildCount}
                      </span>
                    )}
                    {opp.luckyBonus > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300">
                        🍀+{opp.luckyBonus}
                      </span>
                    )}
                    {opp.modifiers.map((m, i) => (
                      <Flip7ModifierBadge key={`${m}-${i}`} modifier={m} />
                    ))}
                  </div>
                  <span>+{roundPts} pts</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pending Action Target Picker */}
        {state.phase === 'PLAYING' && state.pendingAction && isHumanActing && (
          <div
            data-testid="flip7-action-picker"
            className="rounded-2xl p-3.5 bg-indigo-950/85 border-2 border-indigo-400 shadow-xl space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-200">
              {state.pendingAction.action === 'freeze' && <Snowflake className="w-4 h-4 text-cyan-300" />}
              {state.pendingAction.action === 'flip3' && <Zap className="w-4 h-4 text-amber-300" />}
              {state.pendingAction.action === 'second_chance' && <Shield className="w-4 h-4 text-emerald-300" />}
              <span>
                {state.pendingAction.action === 'freeze'
                  ? lang === 'fr'
                    ? 'FREEZE — Choisissez un joueur à geler'
                    : 'FREEZE — Choose a player to freeze'
                  : state.pendingAction.action === 'flip3'
                    ? lang === 'fr'
                      ? 'FLIP 3 — Qui doit piocher 3 cartes ?'
                      : 'FLIP 3 — Who must flip 3 cards?'
                    : lang === 'fr'
                      ? 'SECOND CHANCE — Qui reçoit le bouclier ?'
                      : 'SECOND CHANCE — Who gets the shield?'}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {validTargets.map((tid) => {
                const tp = state.players.find((p) => p.id === tid);
                if (!tp) return null;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() =>
                      dispatch(state.pendingAction!.actorId, {
                        type: 'SELECT_ACTION_TARGET',
                        targetPlayerId: tid,
                      })
                    }
                    className="min-h-[42px] px-3.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md"
                  >
                    <span>{tp.name}</span>
                    <span className="text-[10px] opacity-80">({computeFlip7RoundScore(tp)} pts)</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Player Board */}
        <div className="rounded-3xl bg-slate-900/95 border-2 border-emerald-400/50 p-4 shadow-2xl space-y-3 mt-auto">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-base font-black text-white truncate">{focusPlayer.name}</span>
              <StatusPill player={focusPlayer} lang={lang} />
              {focusPlayer.secondChance && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/60 text-sky-300 text-[10px] font-black">
                  <Shield className="w-3 h-3" /> 2nd Chance
                </span>
              )}
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs font-bold text-slate-400">
                {lang === 'fr' ? 'Total' : 'Total'}: <strong className="text-amber-300">{focusPlayer.totalScore}</strong>
              </div>
              <div className="text-sm font-black text-emerald-300" data-testid="flip7-round-score">
                +{focusRoundScore} {lang === 'fr' ? 'cette manche' : 'this round'}
              </div>
            </div>
          </div>

          {/* Oracle Peek Banner */}
          {state.peekedTop.length > 0 && isHumanActing && (
            <div
              data-testid="flip7-oracle-peek"
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-fuchsia-950/70 border border-fuchsia-400/60 text-xs text-fuchsia-100 font-bold"
            >
              <span>🔮 {lang === 'fr' ? 'Prochaines cartes :' : 'Next cards:'}</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {state.peekedTop.map((c) => (
                  <span
                    key={c.id}
                    className="px-2 py-0.5 rounded-lg bg-fuchsia-500/25 border border-fuchsia-300/60 text-white font-black"
                  >
                    {c.kind === 'number'
                      ? c.value
                      : c.kind === 'modifier'
                        ? c.modifier === 'x2'
                          ? '×2'
                          : c.modifier
                        : c.kind === 'action'
                          ? c.action.toUpperCase()
                          : c.magic.toUpperCase()}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Flip 7 Progress Bar */}
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500 transition-all duration-300"
                style={{ width: `${Math.min(100, (getFlip7Progress(focusPlayer) / 7) * 100)}%` }}
              />
            </div>
            <span className="text-xs font-black text-amber-300 shrink-0">
              {getFlip7Progress(focusPlayer)}/7
            </span>
          </div>

          {/* Number Cards Row */}
          <div className="flex items-center gap-2 flex-wrap min-h-[68px] sm:min-h-[84px]">
            {focusPlayer.numbers.length === 0 ? (
              <span className="text-xs text-slate-500 italic">
                {lang === 'fr' ? 'Piochez votre première carte !' : 'Hit to flip your first card!'}
              </span>
            ) : (
              focusPlayer.numbers.map((num, idx) => (
                <Flip7NumberCard key={`self-${num}-${idx}`} value={num} />
              ))
            )}
          </div>

          {/* Modifiers & Magic Bonuses */}
          {(focusPlayer.modifiers.length > 0 || focusPlayer.wildCount > 0 || focusPlayer.luckyBonus > 0) && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold uppercase text-slate-400">
                {lang === 'fr' ? 'Bonus :' : 'Modifiers:'}
              </span>
              {focusPlayer.wildCount > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-black border bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/60">
                  ✨ Wild ×{focusPlayer.wildCount}
                </span>
              )}
              {focusPlayer.luckyBonus > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-black border bg-emerald-500/20 text-emerald-200 border-emerald-400/60">
                  🍀 +{focusPlayer.luckyBonus}
                </span>
              )}
              {focusPlayer.modifiers.map((m, i) => (
                <Flip7ModifierBadge key={`self-mod-${m}-${i}`} modifier={m} />
              ))}
            </div>
          )}

          {/* Action Buttons */}
          {state.phase === 'PLAYING' && !state.pendingAction && (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={!isHumanActing || activePlayer.status !== 'active'}
                onClick={() => dispatch(activePlayer.id, { type: 'HIT' })}
                data-testid="btn-flip7-hit"
                className="min-h-[52px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform"
              >
                <Flame className="w-4 h-4" />
                {lang === 'fr' ? 'PIOCHER (HIT)' : 'HIT'}
              </button>
              <button
                type="button"
                disabled={
                  !isHumanActing ||
                  activePlayer.status !== 'active' ||
                  (activePlayer.numbers.length === 0 && activePlayer.modifiers.length === 0)
                }
                onClick={() => dispatch(activePlayer.id, { type: 'STAY' })}
                data-testid="btn-flip7-stay"
                className="min-h-[52px] rounded-2xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-white font-black text-sm flex items-center justify-center gap-2 active:scale-95 transition-transform"
              >
                <Hand className="w-4 h-4 text-amber-300" />
                {lang === 'fr' ? 'GARDER (STAY)' : 'STAY'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Round End / Game End Modal */}
      {(state.phase === 'ROUND_END' || state.phase === 'GAME_END') && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-white/15 p-5 space-y-4 shadow-2xl">
            <div className="text-center space-y-1">
              <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
              <h2 className="text-lg font-black text-white">
                {state.phase === 'GAME_END'
                  ? lang === 'fr'
                    ? `${winner?.name} gagne Flip 7 !`
                    : `${winner?.name} wins Flip 7!`
                  : lang === 'fr'
                    ? `Fin de la manche ${state.roundNumber}`
                    : `Round ${state.roundNumber} Complete`}
              </h2>
            </div>

            <div className="space-y-1.5 max-h-[260px] overflow-y-auto">
              {sortedStandings.map((p, idx) => {
                const entry = state.lastRoundSummary?.scores[p.id];
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/85 border border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-black text-slate-400 w-5">#{idx + 1}</span>
                      <span className="font-extrabold text-white truncate">{p.name}</span>
                      {entry?.achievedFlip7 && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black">
                          FLIP 7
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className={entry?.status === 'busted' ? 'text-rose-400 font-bold' : 'text-emerald-300 font-bold'}>
                        +{entry?.roundScore ?? 0}
                      </span>
                      <span className="font-black text-amber-300 w-9 text-right">{p.totalScore}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExit}
                className="min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200"
              >
                {lang === 'fr' ? 'Accueil' : 'Home'}
              </button>
              <button
                type="button"
                onClick={() =>
                  dispatch(state.players[0]!.id, {
                    type: state.phase === 'GAME_END' ? 'REMATCH' : 'START_NEXT_ROUND',
                  })
                }
                data-testid="btn-flip7-next"
                className="min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5"
              >
                {state.phase === 'GAME_END' ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    {lang === 'fr' ? 'Revanche' : 'Rematch'}
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    {lang === 'fr' ? 'Manche suivante' : 'Next Round'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {errorToast && (
        <div
          role="alert"
          className="fixed left-1/2 -translate-x-1/2 bottom-5 z-50 px-4 py-2.5 rounded-xl bg-rose-950 border-2 border-rose-400 text-rose-50 text-xs font-extrabold shadow-2xl max-w-[92vw] text-center"
        >
          {errorToast}
        </div>
      )}

      <Flip7RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
