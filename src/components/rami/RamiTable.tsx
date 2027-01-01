import {
  ArrowDownUp,
  BookOpen,
  Check,
  CheckCircle2,
  Layers,
  Lightbulb,
  LogOut,
  Play,
  RotateCcw,
  Trash2,
  Trophy,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeRamiBotIntent } from '../../engine/rami/bot';
import { findRamiSuggestions, findSuggestedDiscard } from '../../engine/rami/helper';
import {
  computeStagedOpeningStatus,
  evaluateMeld,
  sortHandByRun,
  sortHandBySet,
} from '../../engine/rami/melds';
import {
  applyRamiIntent,
  createRamiGame,
  DEFAULT_RAMI_CONFIG,
} from '../../engine/rami/rules';
import type { RamiConfig, RamiGameState, RamiIntent } from '../../engine/rami/types';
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
import { applyManualOrder, reorderCardIds } from './handReorder';
import { RamiCardView } from './RamiCard';
import { RamiRulesModal } from './RamiRulesModal';

interface RamiTableProps {
  playerNames: string[];
  vsBots: boolean;
  botCount: number;
  config?: RamiConfig;
  roomCode?: string;
  isHost?: boolean;
  savedGames?: RoomGameType[];
  externalState?: RamiGameState | null;
  selfPlayerId?: string;
  onSendIntent?: (intent: RamiIntent) => void;
  onSwitchGame?: (gameType: RoomGameType) => void;
  onResetGame?: () => void;
  onExit: () => void;
}

function localizeRamiEvent(event: string, lang: 'en' | 'fr'): string {
  if (lang !== 'fr') return event;
  return event
    .replace('New Rami game!', 'Nouvelle partie de Rami !')
    .replace('Staged cards returned to hand.', 'Cartes remises en main.')
    .replace(/Round (\d+) — (.+) draws!/, 'Manche $1 — $2 pioche !')
    .replace(/(.+) drew from the deck\./, '$1 a pioché.')
    .replace(/(.+) took the discard card\./, '$1 a pris la défausse.')
    .replace(/(.+) discarded — (.+)'s turn!/, '$1 a défaussé — tour de $2 !')
    .replace(/(.+) extended a meld!/, '$1 a complété une combinaison !')
    .replace(/(.+) reclaimed a Joker!/, '$1 a récupéré un Joker !')
    .replace(/(.+) opened with (\d+) pts \(Tierce Franche ✓\)!/, '$1 a ouvert avec $2 pts (Tierce Franche ✓) !')
    .replace(/(.+) wins round (\d+)!/, '$1 gagne la manche $2 !')
    .replace(/RAMI SEC! (.+) wins the round \(opponents ×2\)!/, 'RAMI SEC ! $1 gagne (adversaires ×2) !')
    .replace(/(.+) wins Rami with (\d+) pts!/, '$1 gagne le Rami avec $2 pts !')
    .replace(/(.+) laid down a (run|set) \((\d+) pts\)!/, (_, name: string, kind: string, pts: string) =>
      `${name} a posé ${kind === 'run' ? 'une suite' : 'un brelan'} (${pts} pts) !`,
    )
    .replace(/(.+) is ready to open \((\d+) pts \+ Tierce Franche ✓\)!/, '$1 peut ouvrir ($2 pts + Tierce Franche ✓) !')
    .replace(/Staged (\d+)\/(\d+) pts — still need a strict Tierce Franche \(no Joker\)!/, '$1/$2 pts posés — manque une Tierce Franche stricte !')
    .replace(/Tierce Franche ✓ — (\d+)\/(\d+) pts staged\./, 'Tierce Franche ✓ — $1/$2 pts posés.');
}

export function RamiTable({
  playerNames,
  vsBots,
  botCount,
  config = DEFAULT_RAMI_CONFIG,
  roomCode,
  isHost = true,
  savedGames = [],
  externalState = null,
  selfPlayerId,
  onSendIntent,
  onSwitchGame,
  onResetGame,
  onExit,
}: RamiTableProps) {
  const { lang } = useI18n();
  const isOnlineSynced = Boolean(roomCode && onSendIntent);
  const [localState, setLocalState] = useState<RamiGameState>(() => {
    if (roomCode && !onSendIntent) {
      const saved = loadRoomGameSnapshot<RamiGameState>(roomCode, 'rami');
      if (saved && Array.isArray(saved.players) && saved.players.length > 0) {
        return saved;
      }
    }
    const botNames = ['Nova Bot', 'Atlas Bot', 'Luna Bot', 'Orion Bot'];
    if (vsBots) {
      const human = playerNames[0]?.trim() || (lang === 'fr' ? 'Joueur 1' : 'Player 1');
      return createRamiGame(
        [
          { id: 'rm-human', name: human, isBot: false },
          ...Array.from({ length: Math.min(4, Math.max(1, botCount)) }, (_, i) => ({
            id: `rm-bot-${i + 1}`,
            name: botNames[i] ?? `Bot ${i + 1}`,
            isBot: true,
          })),
        ],
        config,
      );
    }
    return createRamiGame(
      playerNames.map((n, i) => ({
        id: `rm-p-${i + 1}`,
        name: n.trim() || `${lang === 'fr' ? 'Joueur' : 'Player'} ${i + 1}`,
        isBot: false,
      })),
      config,
    );
  });

  const state = isOnlineSynced && externalState ? externalState : localState;

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<'run' | 'set' | 'manual'>('run');
  const [manualOrder, setManualOrder] = useState<string[]>([]);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const dragStateRef = useRef<{
    cardId: string;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const justDraggedRef = useRef(false);
  const [hintCursor, setHintCursor] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  // Auto-save Rami match state per room whenever it progresses (local/fallback mode)
  useEffect(() => {
    if (!roomCode || isOnlineSynced) return;
    if (state.phase === 'GAME_END') {
      clearRoomGameSnapshot(roomCode, 'rami');
      return;
    }
    saveRoomGameSnapshot(roomCode, 'rami', state, state.roundNumber);
  }, [isOnlineSynced, roomCode, state]);

  const showNotice = (msg: string) => {
    setErrorToast(msg);
    window.setTimeout(() => setErrorToast((curr) => (curr === msg ? null : curr)), 2800);
  };

  const dispatch = (actorId: string, intent: RamiIntent) => {
    if (isOnlineSynced && onSendIntent) {
      onSendIntent(intent);
      setSelectedIds([]);
      return;
    }
    setLocalState((prev) => {
      const res = applyRamiIntent(prev, actorId, intent);
      if (!res.ok) {
        showNotice(res.error);
        return prev;
      }
      setSelectedIds([]);
      return res.state;
    });
  };

  // Automatic local bot AI loop (only host runs bots when online)
  useEffect(() => {
    if (state.phase !== 'PLAYING') return;
    if (isOnlineSynced && !isHost) return;
    const active = state.players[state.currentPlayerIndex];
    if (!active?.isBot) return;

    const timer = window.setTimeout(() => {
      const intent = computeRamiBotIntent(state, active.id);
      if (intent) dispatch(active.id, intent);
    }, state.turnStep === 'DRAW' ? 520 : 620);
    return () => window.clearTimeout(timer);
  }, [isHost, isOnlineSynced, state]);

  const activePlayer = state.players[state.currentPlayerIndex] ?? state.players[0]!;
  const focusPlayer = isOnlineSynced && selfPlayerId
    ? state.players.find((p) => p.id === selfPlayerId) ?? activePlayer
    : vsBots
      ? state.players.find((p) => !p.isBot) ?? activePlayer
      : activePlayer;
  const isMyTurn = isOnlineSynced && selfPlayerId
    ? activePlayer.id === selfPlayerId
    : !vsBots || activePlayer.id === focusPlayer.id;
  const opponents = state.players.filter((p) => p.id !== focusPlayer.id);

  const displayedHand = useMemo(() => {
    if (sortMode === 'manual') return applyManualOrder(focusPlayer.hand, manualOrder);
    return sortMode === 'run' ? sortHandByRun(focusPlayer.hand) : sortHandBySet(focusPlayer.hand);
  }, [focusPlayer.hand, manualOrder, sortMode]);

  // Reset manual card order when a new round starts
  useEffect(() => {
    setManualOrder([]);
    if (sortMode === 'manual') setSortMode('run');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.roundNumber]);

  const handleCardPointerDown = (cardId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragStateRef.current = {
      cardId,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
    };
  };

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (!drag.active) {
        if (dist < 8) return;
        drag.active = true;
        setDraggingCardId(drag.cardId);
      }
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cardEl = el?.closest?.('[data-rami-card-id]') as HTMLElement | null;
      const targetId = cardEl?.getAttribute('data-rami-card-id') ?? null;
      setDragOverCardId(targetId && targetId !== drag.cardId ? targetId : null);
    };

    const onPointerUp = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragStateRef.current = null;
      if (!drag.active) return;

      justDraggedRef.current = true;
      window.setTimeout(() => {
        justDraggedRef.current = false;
      }, 60);

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cardEl = el?.closest?.('[data-rami-card-id]') as HTMLElement | null;
      const targetId = cardEl?.getAttribute('data-rami-card-id') ?? null;

      if (targetId && targetId !== drag.cardId) {
        const baseOrder =
          sortMode === 'manual' && manualOrder.length > 0
            ? applyManualOrder(focusPlayer.hand, manualOrder).map((c) => c.id)
            : displayedHand.map((c) => c.id);
        setManualOrder(reorderCardIds(baseOrder, drag.cardId, targetId));
        setSortMode('manual');
      }
      setDraggingCardId(null);
      setDragOverCardId(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [displayedHand, focusPlayer.hand, manualOrder, sortMode]);

  const selectedCards = useMemo(
    () => focusPlayer.hand.filter((c) => selectedIds.includes(c.id)),
    [focusPlayer.hand, selectedIds],
  );

  const selectedEval = useMemo(
    () => (selectedCards.length >= 3 ? evaluateMeld(selectedCards) : null),
    [selectedCards],
  );

  const stagedStatus = useMemo(
    () => computeStagedOpeningStatus(state.stagedMelds, state.config.openingThreshold),
    [state.config.openingThreshold, state.stagedMelds],
  );

  const suggestions = useMemo(
    () => findRamiSuggestions(state, focusPlayer.hand, focusPlayer.opened),
    [focusPlayer.hand, focusPlayer.opened, state],
  );

  const handleHelperClick = () => {
    if (suggestions.length > 0) {
      const idx = hintCursor % suggestions.length;
      const pick = suggestions[idx]!;
      setSelectedIds(pick.cardIds);
      setHintCursor(idx + 1);
      showNotice(
        isMyTurn
          ? lang === 'fr'
            ? `💡 ${pick.isPureRun ? 'Tierce Franche ✓' : pick.label} (${pick.points} pts) sélectionnée ! Touchez Poser.`
            : `💡 ${pick.isPureRun ? 'Pure Run ✓' : pick.label} (${pick.points} pts) selected! Tap Meld.`
          : lang === 'fr'
            ? `💡 ${pick.isPureRun ? 'Tierce Franche ✓' : pick.label} (${pick.points} pts) prête pour votre tour !`
            : `💡 ${pick.isPureRun ? 'Pure Run ✓' : pick.label} (${pick.points} pts) ready for your turn!`,
      );
      return;
    }
    const discardPick = findSuggestedDiscard(focusPlayer.hand);
    if (discardPick) {
      setSelectedIds([discardPick.id]);
      showNotice(
        lang === 'fr'
          ? 'Aucune combinaison prête — carte la plus pénalisante présélectionnée à défausser.'
          : 'No meld ready — highest-penalty card preselected to discard.',
      );
    }
  };

  const discardTop = state.discardPile[state.discardPile.length - 1] ?? null;
  const hasTableActivity = state.melds.length > 0 || state.stagedMelds.length > 0;

  const toggleCardSelection = (cardId: string) => {
    if (justDraggedRef.current) return;
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
    );
  };

  const handleMeldTap = (meldId: string) => {
    if (!isMyTurn || state.turnStep !== 'PLAY' || selectedCards.length !== 1) return;
    const single = selectedCards[0]!;
    const meld = state.melds.find((m) => m.id === meldId);
    if (!meld) return;
    if (!single.isJoker && meld.cards.some((c) => c.isJoker)) {
      if (isOnlineSynced && onSendIntent) {
        const preview = applyRamiIntent(state, activePlayer.id, {
          type: 'SWAP_JOKER',
          meldId,
          cardId: single.id,
        });
        if (preview.ok) {
          onSendIntent({ type: 'SWAP_JOKER', meldId, cardId: single.id });
          setSelectedIds([]);
          return;
        }
      } else {
        const swapRes = applyRamiIntent(state, activePlayer.id, {
          type: 'SWAP_JOKER',
          meldId,
          cardId: single.id,
        });
        if (swapRes.ok) {
          setLocalState(swapRes.state);
          setSelectedIds([]);
          return;
        }
      }
    }
    dispatch(activePlayer.id, { type: 'EXTEND_MELD', meldId, cardId: single.id });
  };

  const sortedStandings = [...state.players].sort((a, b) => a.totalScore - b.totalScore);
  const winner = state.players.find((p) => p.id === state.winnerId) ?? sortedStandings[0];

  return (
    <div className="flex-1 min-h-0 flex flex-col" data-testid="rami-table">
      {/* Compact Header */}
      <header className="flex items-center justify-between px-2 sm:px-3 py-1.5 border-b border-slate-800/80 shrink-0 gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="hidden sm:flex shrink-0">
            <BrandMark size="sm" />
          </div>
          <span className="px-2.5 py-1 rounded-full bg-indigo-500 text-white text-[11px] font-black uppercase tracking-wide whitespace-nowrap shrink-0">
            Rami · {lang === 'fr' ? 'M' : 'R'}{state.roundNumber}
          </span>
          <span
            className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
              isMyTurn
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            {isMyTurn
              ? lang === 'fr'
                ? 'À VOUS'
                : 'YOUR TURN'
              : activePlayer.name}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            data-testid="btn-rami-rules"
            aria-label={lang === 'fr' ? 'Règles du Rami' : 'Rami Rules'}
            className="min-w-[38px] min-h-[38px] px-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-400/60 flex items-center justify-center gap-1 text-xs font-bold text-emerald-300"
          >
            <BookOpen className="w-4 h-4" />
            <span className="hidden sm:inline">{lang === 'fr' ? 'Règles' : 'Rules'}</span>
          </button>
          <ThemeToggle />
          <LanguageToggle />
          <button
            type="button"
            onClick={() => {
              if (roomCode) clearRoomGameSnapshot(roomCode, 'rami');
              if (onResetGame) {
                onResetGame();
              } else {
                setLocalState(
                  createRamiGame(
                    state.players.map((p) => ({ id: p.id, name: p.name, isBot: p.isBot })),
                    state.config,
                  ),
                );
              }
              setSelectedIds([]);
            }}
            data-testid="btn-stop-rami"
            aria-label={lang === 'fr' ? 'Arrêter / Nouvelle partie' : 'Stop / New Game'}
            title={lang === 'fr' ? 'Arrêter la partie en cours' : 'Stop current game'}
            className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-900 border border-slate-700 hover:border-amber-400/60 flex items-center justify-center text-amber-300"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onExit}
            data-testid="btn-exit-rami"
            aria-label={lang === 'fr' ? 'Quitter Rami' : 'Exit Rami'}
            title={lang === 'fr' ? 'Quitter la partie' : 'Leave game'}
            className="min-w-[38px] min-h-[38px] rounded-xl bg-slate-900 border border-slate-700 hover:border-rose-400/60 flex items-center justify-center text-rose-300"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content — scrollable on mobile so laid-down melds and hand never crush each other */}
      <div className="flex-1 min-h-0 flex flex-col px-2.5 sm:px-4 py-1.5 gap-1.5 max-w-4xl w-full mx-auto overflow-y-auto">
        {roomCode && onSwitchGame && (
          <div className="shrink-0">
            <RoomGameSwitcher
              activeGame="rami"
              savedGames={savedGames}
              canSwitch
              onSelect={onSwitchGame}
            />
          </div>
        )}
        {/* Opponents Compact Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {opponents.map((opp) => {
            const turn = state.phase === 'PLAYING' && activePlayer.id === opp.id;
            return (
              <div
                key={opp.id}
                className={`shrink-0 px-2.5 py-1 rounded-xl border text-[11px] flex items-center gap-2 ${
                  turn
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-black'
                    : 'bg-slate-900/85 border-slate-800 text-slate-200 font-bold'
                }`}
              >
                <span className="truncate max-w-[78px]">{opp.name}</span>
                <span className="text-[10px] font-mono text-slate-400">
                  {opp.hand.length}🃏
                </span>
                <span className="text-[10px] font-black text-amber-300">{opp.totalScore}p</span>
              </div>
            );
          })}
        </div>

        {/* Center Piles + Strict Tierce Franche Status — expands cleanly when the table has no melds yet */}
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl bg-slate-900/85 border border-slate-800 shrink-0 transition-all ${
            hasTableActivity ? 'px-3 py-1.5' : 'px-4 py-3.5 my-auto sm:my-0'
          }`}
        >
          <div className={`flex items-center ${hasTableActivity ? 'gap-2' : 'gap-3'}`}>
            <button
              type="button"
              disabled={!isMyTurn || state.turnStep !== 'DRAW'}
              onClick={() => dispatch(activePlayer.id, { type: 'DRAW_DECK' })}
              data-testid="btn-rami-draw-deck"
              className={`rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 font-black premium-card-back text-white transition-all active:scale-95 ${
                hasTableActivity
                  ? 'w-11 h-15 text-[10px]'
                  : 'w-[62px] h-[88px] sm:w-16 sm:h-22 text-xs'
              } ${
                isMyTurn && state.turnStep === 'DRAW'
                  ? 'border-emerald-300 ring-2 ring-emerald-400/80 cursor-pointer'
                  : 'border-slate-500 opacity-75'
              }`}
            >
              <Layers className={hasTableActivity ? 'w-4 h-4 text-[#e2cca0]' : 'w-6 h-6 text-[#e2cca0]'} />
              <span>{state.deck.length}</span>
            </button>

            <button
              type="button"
              disabled={!isMyTurn || state.turnStep !== 'DRAW' || !discardTop}
              onClick={() => dispatch(activePlayer.id, { type: 'DRAW_DISCARD' })}
              data-testid="btn-rami-draw-discard"
              className={`rounded-xl transition-transform active:scale-95 ${
                isMyTurn && state.turnStep === 'DRAW' && discardTop
                  ? 'ring-2 ring-amber-400/90 cursor-pointer'
                  : 'opacity-85'
              }`}
            >
              {discardTop ? (
                <RamiCardView card={discardTop} size={hasTableActivity ? 'sm' : 'lg'} />
              ) : (
                <div
                  className={`${
                    hasTableActivity ? 'w-11 h-15' : 'w-[62px] h-[88px]'
                  } rounded-xl border border-dashed border-slate-600 flex items-center justify-center text-[9px] text-slate-400`}
                >
                  —
                </div>
              )}
            </button>
          </div>

          <div className="flex-1 min-w-0 text-right space-y-1">
            <div
              className={`${
                hasTableActivity ? 'text-[11px]' : 'text-xs sm:text-sm'
              } font-extrabold text-emerald-300 leading-snug`}
            >
              {localizeRamiEvent(state.lastEvent, lang)}
            </div>
            {!focusPlayer.opened ? (
              <div
                data-testid="rami-opening-status"
                className={`flex items-center justify-end gap-2 font-black flex-wrap ${
                  hasTableActivity ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                <span
                  className={`inline-flex items-center gap-0.5 ${
                    stagedStatus.hasPureRun ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {stagedStatus.hasPureRun ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  {lang === 'fr' ? 'Tierce franche' : 'Pure run'}
                </span>
                <span className="text-amber-300">
                  {stagedStatus.points}/{state.config.openingThreshold} pts
                </span>
              </div>
            ) : (
              <div className="text-[10px] font-black text-emerald-300">
                ✓ {lang === 'fr' ? 'Ouvert — collage libre' : 'Opened — free play'}
              </div>
            )}
          </div>
        </div>

        {/* Table Melds Area — compact strip when empty, expands smoothly once melds are staged/played */}
        {!hasTableActivity ? (
          <div
            data-testid="rami-melds-area"
            className="shrink-0 rounded-2xl felt-tray border border-white/15 px-3 py-2.5 text-center text-[11px] font-semibold text-slate-100/90"
          >
            {lang === 'fr'
              ? `Table vide — Ouvrez avec une Tierce Franche stricte (sans Joker) + ${state.config.openingThreshold} pts.`
              : `Table empty — Open with a strict pure run (no Joker) + ${state.config.openingThreshold} pts.`}
          </div>
        ) : (
          <div
            className="shrink-0 sm:shrink sm:flex-1 min-h-[112px] overflow-y-auto rounded-2xl felt-tray border border-white/15 p-2 space-y-2 transition-all"
            data-testid="rami-melds-area"
          >
            {state.stagedMelds.length > 0 && (
              <div
                data-testid="rami-staged-zone"
                className={`space-y-1.5 p-2 rounded-xl border-2 transition-all ${
                  stagedStatus.canOpen
                    ? 'border-emerald-400 bg-emerald-500/15 shadow-[0_0_20px_rgba(16,185,129,0.28)]'
                    : 'border-amber-400 bg-amber-500/12'
                }`}
              >
                <div className="flex items-center justify-between gap-2 px-0.5 text-[10px] font-black uppercase flex-wrap">
                  <span className={stagedStatus.canOpen ? 'text-emerald-300' : 'text-amber-300'}>
                    {stagedStatus.canOpen
                      ? lang === 'fr'
                        ? 'Ouverture prête ✓ · Privé'
                        : 'Opening ready ✓ · Private'
                      : lang === 'fr'
                        ? 'Test de pose · Privé (invisible aux autres)'
                        : 'Trial meld · Private (hidden from others)'}
                  </span>
                  <span className="text-amber-300">
                    {stagedStatus.points}/{state.config.openingThreshold} pts
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {state.stagedMelds.map((meld) => {
                    const meldPts = evaluateMeld(meld.cards)?.points ?? 0;
                    return (
                      <div
                        key={meld.id}
                        data-testid={`rami-staged-meld-${meld.id}`}
                        className={`relative flex flex-col gap-1 p-1.5 rounded-xl border-2 transition-all shadow-md ${
                          meld.isPureRun
                            ? 'border-emerald-400 bg-emerald-500/20 ring-2 ring-emerald-400/50'
                            : 'border-amber-400 bg-amber-500/20 ring-1 ring-amber-400/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[9px] font-black">
                          <span className={meld.isPureRun ? 'text-emerald-300' : 'text-amber-300'}>
                            {meld.isPureRun
                              ? lang === 'fr'
                                ? 'Tierce Franche ✓'
                                : 'Pure Run ✓'
                              : meld.kind === 'run'
                                ? lang === 'fr'
                                  ? 'Suite'
                                  : 'Run'
                                : lang === 'fr'
                                  ? 'Brelan'
                                  : 'Set'}{' '}
                            · {meldPts}p
                          </span>
                          {isMyTurn && (
                            <button
                              type="button"
                              onClick={() =>
                                dispatch(activePlayer.id, {
                                  type: 'UNSTAGE_MELD',
                                  meldId: meld.id,
                                })
                              }
                              aria-label={lang === 'fr' ? 'Retirer cette combinaison' : 'Remove meld'}
                              className="w-4 h-4 rounded-full bg-slate-900/80 text-slate-200 hover:bg-rose-600 flex items-center justify-center text-[10px] leading-none"
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1 flex-wrap">
                          {meld.cards.map((c) => (
                            <RamiCardView key={c.id} card={c} size="sm" />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {state.melds.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {state.melds.map((meld) => (
                  <button
                    key={meld.id}
                    type="button"
                    onClick={() => handleMeldTap(meld.id)}
                    className={`flex items-center gap-1 p-1.5 rounded-xl border-2 bg-slate-950/75 shadow-md transition-colors ${
                      focusPlayer.opened && selectedCards.length === 1 && isMyTurn && state.turnStep === 'PLAY'
                        ? 'border-emerald-400 hover:bg-emerald-500/20 cursor-pointer'
                        : 'border-white/25'
                    }`}
                  >
                    {meld.cards.map((c) => (
                      <RamiCardView key={c.id} card={c} size="sm" />
                    ))}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Selection Preview Tray — clearly shows what you are about to lay down */}
        {selectedCards.length > 0 && (
          <div
            data-testid="rami-selection-preview"
            className={`shrink-0 rounded-2xl border-2 px-2.5 py-1.5 flex flex-col gap-1 transition-all shadow-lg ${
              selectedEval?.isPureRun
                ? 'border-emerald-400 bg-emerald-500/15'
                : selectedEval
                  ? 'border-indigo-400 bg-indigo-500/15'
                  : selectedCards.length >= 3
                    ? 'border-rose-400/70 bg-rose-500/10'
                    : 'border-slate-600/80 bg-slate-900/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-black uppercase">
              <span
                className={
                  selectedEval?.isPureRun
                    ? 'text-emerald-300'
                    : selectedEval
                      ? 'text-indigo-300'
                      : selectedCards.length >= 3
                        ? 'text-rose-300'
                        : 'text-slate-300'
                }
              >
                {selectedEval
                  ? `${
                      selectedEval.isPureRun
                        ? lang === 'fr'
                          ? 'Tierce Franche ✓'
                          : 'Pure Run ✓'
                        : selectedEval.kind === 'run'
                          ? lang === 'fr'
                            ? 'Suite valide'
                            : 'Valid run'
                          : lang === 'fr'
                            ? 'Brelan valide'
                            : 'Valid set'
                    } · ${selectedEval.points} pts`
                  : selectedCards.length >= 3
                    ? lang === 'fr'
                      ? 'Combinaison invalide'
                      : 'Invalid meld'
                    : lang === 'fr'
                      ? `Sélection (${selectedCards.length})`
                      : `Selected (${selectedCards.length})`}
              </span>
              <span className="text-[9px] font-semibold normal-case text-slate-300/90">
                {lang === 'fr' ? 'Touchez une carte pour la retirer' : 'Tap a card to remove'}
              </span>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(selectedEval ? selectedEval.orderedCards : selectedIds
                .map((id) => focusPlayer.hand.find((c) => c.id === id))
                .filter((c): c is NonNullable<typeof c> => Boolean(c))
              ).map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => toggleCardSelection(card.id)}
                  aria-label={lang === 'fr' ? 'Retirer de la sélection' : 'Remove from selection'}
                  className="shrink-0 relative rounded-lg hover:opacity-80 active:scale-95 transition-transform"
                >
                  <RamiCardView card={card} size="sm" />
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-slate-900/90 border border-slate-400 text-white text-[9px] font-black flex items-center justify-center leading-none">
                    ×
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Context Action Dock (1-tap, zero drag required) */}
        <div className="flex items-center gap-1.5 flex-wrap justify-between shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSortMode((m) => (m === 'run' ? 'set' : 'run'));
                setManualOrder([]);
              }}
              data-testid="btn-rami-sort"
              className="min-h-[38px] px-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1"
            >
              <ArrowDownUp className="w-3.5 h-3.5" />
              {sortMode === 'run'
                ? lang === 'fr'
                  ? 'Tri : Suite'
                  : 'Sort: Run'
                : sortMode === 'set'
                  ? lang === 'fr'
                    ? 'Tri : Valeur'
                    : 'Sort: Set'
                  : lang === 'fr'
                    ? 'Tri : Libre'
                    : 'Sort: Manual'}
            </button>
            <button
              type="button"
              onClick={handleHelperClick}
              data-testid="btn-rami-helper"
              className="min-h-[38px] px-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-300 text-[11px] font-black flex items-center gap-1"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Aide' : 'Hint'}</span>
              {suggestions.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black leading-none">
                  {suggestions.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {state.stagedMelds.length > 0 && isMyTurn && (
              <>
                <button
                  type="button"
                  onClick={() => dispatch(activePlayer.id, { type: 'CANCEL_STAGED' })}
                  className="min-h-[38px] px-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  {lang === 'fr' ? 'Annuler' : 'Undo'}
                </button>
                <button
                  type="button"
                  disabled={!stagedStatus.canOpen}
                  onClick={() => dispatch(activePlayer.id, { type: 'CONFIRM_OPENING' })}
                  data-testid="btn-rami-confirm-open"
                  className="min-h-[38px] px-3 rounded-xl bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-[11px] font-black flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  {lang === 'fr' ? 'Ouvrir' : 'Open'} ({stagedStatus.points}/{state.config.openingThreshold})
                </button>
              </>
            )}

            {selectedCards.length >= 3 && (!isMyTurn || state.turnStep === 'DRAW') && (
              <span
                data-testid="rami-preselect-badge"
                className={`min-h-[38px] px-3 rounded-xl border text-[11px] font-black flex items-center gap-1 ${
                  selectedEval?.isPureRun
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : selectedEval
                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                {selectedEval
                  ? `${lang === 'fr' ? 'Prêt' : 'Ready'} (${selectedEval.points}p${selectedEval.isPureRun ? ' · Franche ✓' : ''})`
                  : lang === 'fr'
                    ? 'Invalide'
                    : 'Invalid'}
              </span>
            )}

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                data-testid="btn-rami-clear-selection"
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-bold flex items-center gap-1"
              >
                × {selectedIds.length}
              </button>
            )}

            {isMyTurn && state.turnStep === 'PLAY' && selectedCards.length >= 3 && (
              <button
                type="button"
                disabled={!selectedEval}
                onClick={() =>
                  dispatch(activePlayer.id, {
                    type: 'STAGE_MELD',
                    cardIds: selectedIds,
                  })
                }
                data-testid="btn-rami-stage-meld"
                className="min-h-[38px] px-3 rounded-xl bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-[11px] font-black flex items-center gap-1"
              >
                {selectedEval
                  ? `${lang === 'fr' ? 'Poser' : 'Meld'} (${selectedEval.points}p${selectedEval.isPureRun ? ' · Franche ✓' : ''})`
                  : lang === 'fr'
                    ? 'Invalide'
                    : 'Invalid'}
              </button>
            )}

            {isMyTurn && state.turnStep === 'PLAY' && selectedCards.length === 1 && (
              <button
                type="button"
                onClick={() =>
                  dispatch(activePlayer.id, {
                    type: 'DISCARD',
                    cardId: selectedCards[0]!.id,
                  })
                }
                data-testid="btn-rami-discard"
                className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black flex items-center gap-1 shadow-md"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {lang === 'fr' ? 'Défausser' : 'Discard'}
              </button>
            )}
          </div>
        </div>

        {/* Player Hand — always interactive (pre-select melds during opponents' turns!) */}
        <div
          className={`rounded-2xl bg-slate-900/95 border-2 px-1.5 sm:px-2 shrink-0 shadow-xl transition-all ${
            selectedEval?.isPureRun
              ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-[0_0_24px_rgba(16,185,129,0.35)]'
              : selectedEval
                ? 'border-indigo-400 ring-2 ring-indigo-400/45 shadow-[0_0_20px_rgba(99,102,241,0.3)]'
                : isMyTurn
                  ? 'border-emerald-400/60'
                  : 'border-slate-700/80'
          } ${hasTableActivity ? 'py-1.5' : 'py-2.5'}`}
          data-testid="rami-hand"
        >
          <div
            className={`flex flex-wrap justify-center pt-4 pb-1 overflow-y-auto ${
              hasTableActivity
                ? 'gap-1 sm:gap-1.5 max-h-[210px]'
                : 'gap-1.5 sm:gap-2 max-h-[280px]'
            }`}
          >
            {displayedHand.map((card) => {
              const isDragging = draggingCardId === card.id;
              const isDropTarget = dragOverCardId === card.id;
              return (
                <div
                  key={card.id}
                  data-rami-card-id={card.id}
                  onPointerDown={(e) => handleCardPointerDown(card.id, e)}
                  className={`touch-none select-none rounded-xl transition-transform duration-150 ${
                    isDragging
                      ? 'opacity-65 scale-105 z-30'
                      : isDropTarget
                        ? 'ring-2 ring-sky-400 scale-105 z-20'
                        : ''
                  }`}
                >
                  <RamiCardView
                    card={card}
                    size={hasTableActivity ? 'md' : 'lg'}
                    selected={selectedIds.includes(card.id)}
                    newlyDrawn={
                      isMyTurn &&
                      state.turnStep === 'PLAY' &&
                      state.lastDrawnCardId === card.id
                    }
                    newlyDrawnLabel={lang === 'fr' ? 'Piochée' : 'Drawn'}
                    onClick={() => toggleCardSelection(card.id)}
                    testId={`rami-card-${card.id}`}
                  />
                </div>
              );
            })}
          </div>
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
                    ? `${winner?.name} gagne le Rami !`
                    : `${winner?.name} wins Rami!`
                  : state.lastRoundSummary?.isRamiSec
                    ? 'RAMI SEC! (×2)'
                    : lang === 'fr'
                      ? `Fin de manche ${state.roundNumber}`
                      : `Round ${state.roundNumber} Complete`}
              </h2>
            </div>

            <div className="space-y-1.5 max-h-[240px] overflow-y-auto">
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
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-slate-400 font-bold">+{entry?.roundScore ?? 0}</span>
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

      <RamiRulesModal
        open={rulesOpen}
        openingThreshold={state.config.openingThreshold}
        targetScore={state.config.targetScore}
        onClose={() => setRulesOpen(false)}
      />
    </div>
  );
}
