import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Clock,
  Eye,
  Lightbulb,
  MessageCircle,
  Settings,
  Shield,
  SkipForward,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  playCardDraw,
  playCardFlip,
  playColumnClear,
  playFinalTurn,
  playVictory,
} from '../../audio/soundEffects';
import { getContextualHelperTip } from '../../engine/helperTips';
import {
  getInitialFlipsRequired,
  type PlayerIntent,
  type PlayerViewState,
} from '../../engine/types';
import { useTableControls } from '../../hooks/useTableControls';
import { useI18n } from '../../i18n/LanguageContext';
import type { ChatMessage, ReactionBroadcast, ReactionId } from '../../network/protocol';
import { BrandMark } from '../common/BrandMark';
import { InlineRoomNameEditor } from '../common/InlineRoomNameEditor';
import { ChatDrawer } from './ChatDrawer';
import { DesktopSidebar } from './DesktopSidebar';
import { OpponentStrip } from './OpponentStrip';
import { PassCurtain } from './PassCurtain';
import { PlayerGrid } from './PlayerGrid';
import { RoundSummaryModal } from './RoundSummaryModal';
import { RulesModal } from './RulesModal';
import { SettingsModal } from './SettingsModal';
import { TableCenterPiles } from './TableCenterPiles';
import { TelescripteurBar } from './TelescripteurBar';

interface GameTableProps {
  view: PlayerViewState;
  isHost: boolean;
  roomName: string;
  onRenameRoom: (newName: string) => void;
  showPassCurtain: boolean;
  chatMessages: ChatMessage[];
  activeReaction: ReactionBroadcast | null;
  playingClipId: string | null;
  tickerEnabled: boolean;
  onToggleTicker: () => void;
  onPlayClip: (msg: ChatMessage) => void;
  onDismissPassCurtain: () => void;
  onIntent: (intent: PlayerIntent) => void;
  onSendChat: (text: string) => void;
  onSendReaction: (reactionId: ReactionId) => void;
  onSendVoice: (audioDataUrl: string, durationMs: number) => void;
  onLeave: () => void;
}

export function GameTable({
  view,
  isHost,
  roomName,
  onRenameRoom,
  showPassCurtain,
  chatMessages,
  activeReaction,
  playingClipId,
  tickerEnabled,
  onToggleTicker,
  onPlayClip,
  onDismissPassCurtain,
  onIntent,
  onSendChat,
  onSendReaction,
  onSendVoice,
  onLeave,
}: GameTableProps) {
  const { lang, t } = useI18n();
  const [rulesOpen, setRulesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [seenMessageCount, setSeenMessageCount] = useState(0);
  const [helperEnabled, setHelperEnabled] = useState(false);
  const [inspectedOpponentId, setInspectedOpponentId] = useState<string | null>(null);
  const [clearBanner, setClearBanner] = useState<string | null>(null);

  const prevEventRef = useRef<string>(view.lastEvent);
  const prevEndingIdRef = useRef<string | null>(view.endingPlayerId);

  const unreadCount = chatOpen ? 0 : Math.max(0, chatMessages.length - seenMessageCount);

  useEffect(() => {
    if (chatOpen) {
      setSeenMessageCount(chatMessages.length);
    }
  }, [chatMessages.length, chatOpen]);

  // Procedural Web Audio SFX + Column/Row Clear celebration
  useEffect(() => {
    if (view.lastEvent !== prevEventRef.current) {
      prevEventRef.current = view.lastEvent;
      if (view.lastEvent.includes('cleared')) {
        playColumnClear();
        setClearBanner(lang === 'fr' ? 'Ligne complétée !' : 'Line cleared!');
        void import('canvas-confetti').then((mod) => {
          mod.default({ particleCount: 44, spread: 60, origin: { y: 0.62 } });
        });
        window.setTimeout(() => setClearBanner(null), 2600);
      } else if (view.lastEvent.includes('drew') || view.lastEvent.includes('took')) {
        playCardDraw();
      } else if (view.lastEvent.includes('flipped') || view.lastEvent.includes('swapped')) {
        playCardFlip();
      }
    }
  }, [lang, view.lastEvent]);

  useEffect(() => {
    if (view.endingPlayerId && !prevEndingIdRef.current) {
      playFinalTurn();
    }
    prevEndingIdRef.current = view.endingPlayerId;
  }, [view.endingPlayerId]);

  // Celebratory confetti + fanfare on Game Over!
  useEffect(() => {
    if (view.phase !== 'GAME_END') return;
    playVictory();
    void import('canvas-confetti').then((mod) => {
      mod.default({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.6 },
      });
    });
  }, [view.phase]);

  const selfPlayer = view.players.find((p) => p.id === view.viewerId) ?? view.players[0];
  const activePlayer = view.players[view.currentPlayerIndex] ?? null;
  const isMyTurn = view.phase === 'PLAYING' && activePlayer?.id === selfPlayer?.id;

  const secondsLeft = useTableControls({
    view,
    isMyTurn,
    disabled:
      rulesOpen ||
      settingsOpen ||
      chatOpen ||
      inspectedOpponentId !== null ||
      showPassCurtain,
    onIntent,
  });

  if (!selfPlayer) return null;

  const requiredInitialFlips = getInitialFlipsRequired(view.rules);
  const isInitialFlip = view.phase === 'INITIAL_FLIP';
  const needsInitialFlips = isInitialFlip && selfPlayer.initialFlipsDone < requiredInitialFlips;

  const canInteractOwnCard = (index: number): boolean => {
    const card = selfPlayer.grid[index];
    if (!card) return false;
    if (needsInitialFlips) return !card.faceUp;
    if (!isMyTurn) return false;

    switch (view.turnStep) {
      case 'DECIDE_DRAWN':
      case 'RESOLVE_SWAP_OWN':
        return true;
      case 'FLIP_AFTER_DISCARD':
        return !card.faceUp;
      case 'RESOLVE_PEEK':
        return !card.faceUp && !card.peeked && view.peekRemaining > 0;
      case 'RESOLVE_FREEZE':
        return !selfPlayer.frozenColumns.includes(index % 4);
      default:
        return false;
    }
  };

  const handleOwnCardClick = (index: number) => {
    if (needsInitialFlips) {
      onIntent({ type: 'FLIP_INITIAL', index });
      return;
    }
    if (!isMyTurn) return;

    switch (view.turnStep) {
      case 'DECIDE_DRAWN':
        onIntent({ type: 'PLACE_DRAWN', index });
        break;
      case 'FLIP_AFTER_DISCARD':
        onIntent({ type: 'FLIP_CARD', index });
        break;
      case 'RESOLVE_SWAP_OWN':
        onIntent({ type: 'SELECT_SWAP_OWN', index });
        break;
      case 'RESOLVE_PEEK':
        onIntent({ type: 'PEEK_CARD', index });
        break;
      case 'RESOLVE_FREEZE':
        onIntent({ type: 'FREEZE_COLUMN', col: index % 4 });
        break;
    }
  };

  const getPromptBanner = (): string => {
    if (isInitialFlip) {
      const rem = requiredInitialFlips - selfPlayer.initialFlipsDone;
      return needsInitialFlips
        ? t.game.prompts.flipInitial(rem, view.roundNumber)
        : t.game.prompts.waitingOthersFlip;
    }
    if (!isMyTurn) {
      return t.game.prompts.opponentTurn(activePlayer?.name ?? '');
    }
    switch (view.turnStep) {
      case 'DRAW':
        return t.game.prompts.drawStep;
      case 'DECIDE_DRAWN':
        return view.drawnFrom === 'deck'
          ? t.game.prompts.decideDeck
          : t.game.prompts.decideDiscard;
      case 'FLIP_AFTER_DISCARD':
        return t.game.prompts.flipAfterDiscard;
      case 'RESOLVE_SWAP_OWN':
        return t.game.prompts.swapOwn;
      case 'RESOLVE_SWAP_TARGET':
        return t.game.prompts.swapTarget;
      case 'RESOLVE_PEEK':
        return view.peekRemaining > 0
          ? t.game.prompts.peekChoose(view.peekRemaining)
          : t.game.prompts.peekDone;
      case 'RESOLVE_FREEZE':
        return t.game.prompts.freezeChoose;
    }
  };

  const helperTip = getContextualHelperTip(view, isMyTurn, needsInitialFlips, t);

  const showActionDock =
    isMyTurn &&
    ((view.turnStep === 'DECIDE_DRAWN' && view.drawnFrom === 'deck') ||
      view.turnStep === 'RESOLVE_PEEK' ||
      view.turnStep === 'RESOLVE_SWAP_OWN' ||
      view.turnStep === 'RESOLVE_SWAP_TARGET' ||
      view.turnStep === 'RESOLVE_FREEZE');

  const actionButtons = showActionDock ? (
    <div className="flex items-center justify-center gap-2 shrink-0">
      {view.turnStep === 'DECIDE_DRAWN' && view.drawnFrom === 'deck' && (
        <button
          type="button"
          onClick={() => onIntent({ type: 'DISCARD_DRAWN' })}
          data-testid="btn-discard-drawn"
          className="min-h-[44px] px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/60 text-rose-200 text-xs font-extrabold flex items-center gap-1.5"
        >
          <Trash2 className="w-4 h-4" />
          {t.game.discardAndFlip}
        </button>
      )}

      {view.turnStep === 'RESOLVE_PEEK' && (
        <button
          type="button"
          onClick={() => onIntent({ type: 'FINISH_PEEK' })}
          data-testid="btn-finish-peek"
          className={`min-h-[44px] px-5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-lg ${
            view.peekRemaining === 0 ? 'animate-pulse ring-2 ring-cyan-200' : ''
          }`}
        >
          <Check className="w-4 h-4" />
          {t.game.donePeeking}
        </button>
      )}

      {(view.turnStep === 'RESOLVE_SWAP_OWN' ||
        view.turnStep === 'RESOLVE_SWAP_TARGET' ||
        view.turnStep === 'RESOLVE_FREEZE') && (
        <button
          type="button"
          onClick={() => onIntent({ type: 'SKIP_ACTION' })}
          data-testid="btn-skip-action"
          className="min-h-[44px] px-4 rounded-xl bg-slate-800 border border-slate-600 text-slate-200 text-xs font-bold flex items-center gap-1.5"
        >
          <SkipForward className="w-4 h-4" />
          {t.game.skipAction}
        </button>
      )}
    </div>
  ) : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col relative">
      {/* Compact Header with centered Turn Cartouche */}
      <header className="flex items-center justify-between px-3 sm:px-4 py-1.5 iphone-landscape-header border-b border-slate-800/80 shrink-0 gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <BrandMark size="sm" />
          <span className="hidden sm:inline-flex text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 shrink-0">
            {t.game.roundShort}
            {view.roundNumber}
          </span>
          {roomName && (
            <div className="hidden md:inline-flex max-w-[160px]">
              <InlineRoomNameEditor
                roomName={roomName}
                onRename={onRenameRoom}
                testId="header-room-name"
                compact
              />
            </div>
          )}
          {view.rules.blitzMode && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shrink-0">
              <Zap className="w-3 h-3 fill-current" />
              Blitz
            </span>
          )}
          {secondsLeft !== null && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                secondsLeft <= 5
                  ? 'bg-rose-500 text-white animate-pulse'
                  : secondsLeft <= 8
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Clock className="w-3 h-3" />
              {secondsLeft}s
            </span>
          )}
        </div>

        {/* Centered Turn Cartouche right in the Top Header */}
        <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 px-1">
          <div
            data-testid="turn-prompt"
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold text-center border-2 max-w-full truncate transition-all ${
              isMyTurn || needsInitialFlips
                ? 'bg-emerald-500 border-emerald-300 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.4)]'
                : 'bg-amber-500/20 border-amber-400/75 text-amber-200'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${
                isMyTurn || needsInitialFlips ? 'bg-slate-950' : 'bg-amber-400'
              }`}
            />
            {(isMyTurn || needsInitialFlips) && (
              <span className="font-black uppercase tracking-wider shrink-0">
                {t.game.yourTurnBadge}
              </span>
            )}
            <span className="hidden sm:inline truncate">
              {isMyTurn || needsInitialFlips ? `· ${getPromptBanner()}` : getPromptBanner()}
            </span>
          </div>

          <div
            data-testid="mobile-own-score"
            className={`md:hidden shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${
              isMyTurn
                ? 'bg-emerald-500/15 border-emerald-400/60'
                : 'bg-slate-900/85 border-white/12'
            }`}
          >
            <span className="text-emerald-300">{selfPlayer.visibleSum}</span>
            <span className="text-slate-500">/</span>
            <span className="text-amber-300">{selfPlayer.totalScore}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <div className="text-right pr-1 leading-tight hidden md:block">
            <div className="text-[10px] text-slate-400 font-semibold">{selfPlayer.name}</div>
            <div className="text-xs font-extrabold text-white">
              <span className="text-emerald-300">{selfPlayer.visibleSum}</span>
              <span className="text-slate-500 mx-1">/</span>
              <span className="text-amber-300">
                {selfPlayer.totalScore} {t.game.pts}
              </span>
            </div>
          </div>
          {/* Compact Chat button only on ultra-short iPhone landscape (where bottom thumb dock hides) */}
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            aria-label={t.game.chatTitle}
            data-testid="btn-header-chat-landscape"
            className="hidden [@media(max-height:460px)_and_(orientation:landscape)]:flex relative min-w-[40px] min-h-[40px] rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-400/60 items-center justify-center text-slate-200"
          >
            <MessageCircle className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            data-testid="btn-open-settings"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-400/60 flex items-center justify-center text-slate-200"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Full-Screen Tabletop (scrollable on ultra-short mobile viewports so player cards never crush/overlap) */}
      <main className="flex-1 min-h-0 flex flex-col px-2.5 sm:px-5 py-1 sm:py-1.5 iphone-landscape-main gap-1 sm:gap-1.5 overflow-y-auto lg:overflow-hidden">
        {/* Top Opponent Carousel (always visible on every device & orientation!) */}
        <div className="flex flex-col items-center shrink-0">
          <div className="w-full">
            <OpponentStrip
              players={view.players}
              viewerId={selfPlayer.id}
              currentPlayerId={activePlayer?.id ?? null}
              swapTargetMode={isMyTurn && view.turnStep === 'RESOLVE_SWAP_TARGET'}
              onSelectOpponentCard={(targetPlayerId, targetIndex) => {
                onIntent({ type: 'SELECT_SWAP_TARGET', targetPlayerId, targetIndex });
                setInspectedOpponentId(null);
              }}
              onSkipSwap={() => {
                onIntent({ type: 'SKIP_ACTION' });
                setInspectedOpponentId(null);
              }}
              inspectedOpponentId={inspectedOpponentId}
              onInspectOpponent={setInspectedOpponentId}
            />
          </div>
        </div>

        {/* Always-Visible Magic Action Guide Banner (critical on mobile where header text is compact) */}
        {isMyTurn &&
          (view.turnStep === 'RESOLVE_SWAP_OWN' ||
            view.turnStep === 'RESOLVE_SWAP_TARGET' ||
            view.turnStep === 'RESOLVE_PEEK' ||
            view.turnStep === 'RESOLVE_FREEZE') && (
            <div
              data-testid="magic-action-guide"
              className="mx-auto w-full max-w-md px-3 py-1 sm:py-2 rounded-xl sm:rounded-2xl bg-violet-600 text-white border-2 border-violet-300/80 shadow-lg flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-extrabold text-center shrink-0"
            >
              {view.turnStep === 'RESOLVE_SWAP_OWN' || view.turnStep === 'RESOLVE_SWAP_TARGET' ? (
                <ArrowLeftRight className="w-4 h-4 shrink-0" />
              ) : view.turnStep === 'RESOLVE_PEEK' ? (
                <Eye className="w-4 h-4 shrink-0" />
              ) : (
                <Shield className="w-4 h-4 shrink-0" />
              )}
              <span>{getPromptBanner()}</span>
            </div>
          )}

        {/* Full-Height Playable Center: Piles + Fluid 4x3 Grid + Right-Hand Salon Sidebar on iPad Landscape & MacBook (lg:) */}
        <div className="shrink-0 lg:shrink lg:flex-1 lg:min-h-0 w-full max-w-[1440px] mx-auto flex flex-col lg:flex-row iphone-landscape-row items-center lg:items-stretch justify-start lg:justify-center gap-1.5 sm:gap-2.5 lg:gap-5">
          <div className="iphone-landscape-left flex flex-col items-center justify-center gap-1.5 shrink-0">
            <TableCenterPiles
              deckCount={view.deckCount}
              discardTop={view.discardTop}
              drawnCard={view.drawnCard}
              isMyTurn={isMyTurn}
              turnStep={view.turnStep}
              onDrawDeck={() => onIntent({ type: 'DRAW_DECK' })}
              onDrawDiscard={() => onIntent({ type: 'DRAW_DISCARD' })}
            />
            {/* On landscape/widescreen, place context action button right under the piles */}
            <div className="hidden lg:flex [@media(max-height:460px)_and_(orientation:landscape)]:flex">
              {actionButtons}
            </div>
          </div>

          <div className="shrink-0 lg:shrink lg:flex-1 lg:min-h-0 w-full lg:h-full flex items-center justify-center">
            <PlayerGrid
              player={selfPlayer}
              isActiveTurn={isMyTurn || needsInitialFlips}
              canInteractCard={canInteractOwnCard}
              onCardClick={handleOwnCardClick}
              selectedIndex={view.pendingSwapOwnIndex}
              highlightAllInteractive={
                needsInitialFlips ||
                (isMyTurn &&
                  (view.turnStep === 'DECIDE_DRAWN' ||
                    view.turnStep === 'FLIP_AFTER_DISCARD' ||
                    view.turnStep === 'RESOLVE_SWAP_OWN' ||
                    view.turnStep === 'RESOLVE_PEEK' ||
                    view.turnStep === 'RESOLVE_FREEZE'))
              }
              freezeSelectable={isMyTurn && view.turnStep === 'RESOLVE_FREEZE'}
              onFreezeColumn={(col) => onIntent({ type: 'FREEZE_COLUMN', col })}
            />
          </div>

          <DesktopSidebar
            view={view}
            activePlayerId={activePlayer?.id ?? null}
            messages={chatMessages}
            playingClipId={playingClipId}
            onPlayClip={onPlayClip}
            onSendMessage={onSendChat}
            onSendReaction={onSendReaction}
            onSendVoice={onSendVoice}
          />
        </div>

        {/* Bottom Thumb-Zone Dock on Vertical iPhone & Portrait iPad (< lg): Action Button + Helper Tip + Téléscripteur & Vocal Bar */}
        <div className="mt-auto lg:mt-0 pt-1 flex flex-col items-center gap-1.5 shrink-0 iphone-landscape-hide">
          <div className="lg:hidden">{actionButtons}</div>
          {helperEnabled && (
            <div
              data-testid="helper-tip-bar"
              className="w-full max-w-xl px-3 py-1.5 rounded-xl bg-amber-950/90 border border-amber-400/70 text-[11px] sm:text-xs font-bold text-amber-100 flex items-center justify-center gap-1.5 text-center shadow-lg"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="line-clamp-2">{helperTip}</span>
            </div>
          )}
          <TelescripteurBar
            messages={chatMessages}
            unreadCount={unreadCount}
            tickerEnabled={tickerEnabled}
            playingClipId={playingClipId}
            onToggleTicker={onToggleTicker}
            onPlayClip={onPlayClip}
            onSendReaction={onSendReaction}
            onSendVoice={onSendVoice}
            onOpenFullChat={() => setChatOpen(true)}
          />
        </div>
      </main>

      {showPassCurtain && (
        <PassCurtain playerName={selfPlayer.name} onDismiss={onDismissPassCurtain} />
      )}

      {/* Final Turn Dramatic Banner & Column Clear Celebration */}
      {view.endingPlayerId && view.phase === 'PLAYING' && (
        <div
          data-testid="final-turn-banner"
          className="fixed left-1/2 -translate-x-1/2 z-30 px-3.5 py-1 rounded-full bg-rose-600/95 border border-rose-300 text-white text-[11px] font-black tracking-wider uppercase flex items-center gap-1.5 shadow-xl pointer-events-none"
          style={{ top: 'calc(var(--sat) + 56px)' }}
        >
          <AlertTriangle className="w-3.5 h-3.5 animate-pulse" />
          {lang === 'fr' ? 'DERNIER TOUR !' : 'FINAL TURN!'}
        </div>
      )}

      {clearBanner && (
        <div
          data-testid="clear-celebration"
          className="animate-modal-zoom fixed left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-2xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-2xl pointer-events-none"
          style={{ top: 'calc(var(--sat) + 92px)' }}
        >
          <Sparkles className="w-4 h-4" />
          <span>{clearBanner}</span>
        </div>
      )}

      {(view.phase === 'ROUND_END' || view.phase === 'GAME_END') && view.lastRoundSummary && (
        <RoundSummaryModal
          phase={view.phase}
          summary={view.lastRoundSummary}
          players={view.players}
          lastEvent={view.lastEvent}
          isHost={isHost}
          roomName={roomName}
          onRenameRoom={onRenameRoom}
          onNextRound={() => onIntent({ type: 'START_NEXT_ROUND' })}
          onRematch={() => onIntent({ type: 'REMATCH' })}
          onLeave={onLeave}
        />
      )}

      {/* Floating Animated Brag Reaction Pill */}
      {activeReaction && (
        <div
          data-testid="reaction-toast"
          className="animate-modal-zoom fixed left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-2xl bg-slate-900/95 border border-emerald-400/60 shadow-2xl flex items-center gap-2 pointer-events-none"
          style={{ top: 'calc(var(--sat) + 62px)' }}
        >
          <span className="text-xs font-black text-emerald-300">{activeReaction.senderName}:</span>
          <span className="text-xs font-extrabold text-white">
            {t.game.reactions[activeReaction.reactionId]}
          </span>
        </div>
      )}

      <ChatDrawer
        open={chatOpen}
        messages={chatMessages}
        selfPlayerId={selfPlayer.id}
        tickerEnabled={tickerEnabled}
        onToggleTicker={onToggleTicker}
        onSendMessage={onSendChat}
        onSendReaction={onSendReaction}
        onSendVoice={onSendVoice}
        onClose={() => setChatOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        roomName={roomName}
        onRenameRoom={onRenameRoom}
        helperEnabled={helperEnabled}
        onToggleHelper={() => setHelperEnabled((v) => !v)}
        onOpenRules={() => setRulesOpen(true)}
        onLeave={onLeave}
        onClose={() => setSettingsOpen(false)}
      />

      <RulesModal open={rulesOpen} rules={view.rules} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
