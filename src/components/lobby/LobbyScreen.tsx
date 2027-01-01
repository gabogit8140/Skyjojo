import {
  BellRing,
  Check,
  Copy,
  Lock,
  LogOut,
  MessageCircle,
  Play,
  QrCode,
  Share2,
  ShieldCheck,
  Sparkles,
  Unlock,
  UserMinus,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  BLITZ_RULES,
  DEFAULT_RULES,
  type PlayerViewState,
  type RuleConfig,
} from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import type { PendingPeer } from '../../network/admission';
import { generateInviteQrDataUrl } from '../../network/invite';
import type { ChatMessage, ReactionId } from '../../network/protocol';
import type { RoomGameType } from '../../storage/savedRoomGames';
import { BrandMark } from '../common/BrandMark';
import { InlineRoomNameEditor } from '../common/InlineRoomNameEditor';
import { LanguageToggle } from '../common/LanguageToggle';
import { RoomGameSwitcher } from '../common/RoomGameSwitcher';
import { ThemeToggle } from '../common/ThemeToggle';
import { ChatDrawer } from '../game/ChatDrawer';
import { TelescripteurBar } from '../game/TelescripteurBar';
import { VoiceRecorderButton } from '../game/VoiceRecorderButton';

interface LobbyScreenProps {
  roomCode: string;
  passphrase: string;
  roomName: string;
  inviteUrl: string;
  isHost: boolean;
  roomLocked: boolean;
  activeGame: RoomGameType;
  savedGames: RoomGameType[];
  onSwitchGame: (gameType: RoomGameType) => void;
  pendingPeers: PendingPeer[];
  view: PlayerViewState;
  chatMessages: ChatMessage[];
  playingClipId: string | null;
  tickerEnabled: boolean;
  onToggleTicker: () => void;
  onPlayClip: (msg: ChatMessage) => void;
  onSendChat: (text: string) => void;
  onSendReaction: (reactionId: ReactionId) => void;
  onSendVoice: (audioDataUrl: string, durationMs: number) => void;
  onRenameRoom: (newName: string) => void;
  onNotifyFriends: () => void;
  onApprove: (peerId: string) => void;
  onReject: (peerId: string) => void;
  onKick: (playerId: string) => void;
  onToggleLock: () => void;
  onUpdateRules: (patch: Partial<RuleConfig>) => void;
  onStartGame: () => void;
  onLeave: () => void;
  missingPlayerNames?: string[];
}

export function LobbyScreen({
  roomCode,
  passphrase,
  roomName,
  inviteUrl,
  isHost,
  roomLocked,
  activeGame,
  savedGames,
  onSwitchGame,
  pendingPeers,
  view,
  chatMessages,
  playingClipId,
  tickerEnabled,
  onToggleTicker,
  onPlayClip,
  onSendChat,
  onSendReaction,
  onSendVoice,
  onRenameRoom,
  onNotifyFriends,
  onApprove,
  onReject,
  onKick,
  onToggleLock,
  onUpdateRules,
  onStartGame,
  onLeave,
  missingPlayerNames = [],
}: LobbyScreenProps) {
  const { lang, t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [pingSent, setPingSent] = useState(false);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [seenCount, setSeenCount] = useState(0);

  const selfPlayer = view.players.find((p) => p.id === view.viewerId) ?? view.players[0];
  const unreadCount = chatOpen ? 0 : Math.max(0, chatMessages.length - seenCount);

  useEffect(() => {
    if (chatOpen) setSeenCount(chatMessages.length);
  }, [chatMessages.length, chatOpen]);

  useEffect(() => {
    if (!showQr || !inviteUrl) return;
    let active = true;
    void generateInviteQrDataUrl(inviteUrl).then((dataUrl) => {
      if (active) setQrUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [showQr, inviteUrl]);

  const handleCopy = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored in insecure contexts
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async () => {
    if (!inviteUrl || !canNativeShare) return;
    try {
      await navigator.share({
        title: 'Skyjojo',
        text:
          lang === 'fr'
            ? `Rejoins ma table Skyjojo privée ! Salon : ${roomCode}`
            : `Join my private Skyjojo table! Room: ${roomCode}`,
        url: inviteUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <header className="flex items-center justify-between px-3 sm:px-5 py-2 border-b border-slate-800/80 shrink-0">
        <BrandMark size="sm" />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageToggle />
          <div className="hidden sm:block px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono font-bold text-emerald-300">
            {roomCode}
          </div>
          <div className="hidden lg:inline-flex">
            <VoiceRecorderButton onSendVoice={onSendVoice} compact testId="btn-lobby-voice-desktop" />
          </div>
          <button
            type="button"
            onClick={() => setChatOpen(true)}
            aria-label={t.game.chatTitle}
            data-testid="btn-open-lobby-chat"
            className="relative min-w-[44px] min-h-[44px] rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-400/60 flex items-center justify-center text-slate-200"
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
            onClick={onLeave}
            aria-label={t.game.exit}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-900 border border-slate-700 hover:border-rose-400/60 flex items-center justify-center text-slate-300"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3 space-y-3">
        <div className="max-w-3xl mx-auto">
          <RoomGameSwitcher
            activeGame={activeGame}
            savedGames={savedGames}
            canSwitch={isHost}
            onSelect={onSwitchGame}
          />
        </div>
        <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <InlineRoomNameEditor
                    roomName={roomName}
                    fallbackLabel={t.lobby.encryptedInvite}
                    onRename={onRenameRoom}
                    testId="lobby-room-name"
                  />
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={onToggleLock}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 border ${
                      roomLocked
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {roomLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    {roomLocked ? t.lobby.locked : t.lobby.open}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">{t.home.roomCode}</div>
                  <div className="font-mono font-extrabold text-white tracking-wider">{roomCode}</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[10px] text-slate-400">{t.home.passphrase}</div>
                  <div className="font-mono font-extrabold text-emerald-300 truncate">{passphrase}</div>
                </div>
              </div>

              <div className={`grid gap-2 ${canNativeShare ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {canNativeShare && (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    data-testid="btn-share-invite"
                    className="min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <Share2 className="w-4 h-4" />
                    {t.lobby.shareInvite}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center justify-center gap-1.5"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {copied ? t.lobby.copied : t.lobby.copyInvite}
                </button>
                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  className="min-h-[44px] rounded-xl bg-indigo-500/20 border border-indigo-400/50 text-xs font-bold text-indigo-200 flex items-center justify-center gap-1.5"
                >
                  <QrCode className="w-4 h-4" />
                  {showQr ? t.lobby.hideQr : t.lobby.showQr}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onNotifyFriends();
                  void handleCopy();
                  setPingSent(true);
                  window.setTimeout(() => setPingSent(false), 2600);
                }}
                data-testid="btn-notify-friends"
                className="w-full min-h-[40px] rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-xs font-extrabold text-amber-200 flex items-center justify-center gap-1.5"
              >
                {pingSent ? <Check className="w-4 h-4 text-emerald-400" /> : <BellRing className="w-4 h-4" />}
                {pingSent
                  ? lang === 'fr'
                    ? 'Alerte envoyée aux salons enregistrés + lien copié !'
                    : 'Play-Again alert sent to saved rooms + link copied!'
                  : lang === 'fr'
                    ? 'Notifier le groupe pour rejouer'
                    : 'Notify Saved Group to Play Again'}
              </button>

              {showQr && qrUrl && (
                <div className="flex flex-col items-center p-3 rounded-xl bg-white">
                  <img src={qrUrl} alt="Room Invite QR Code" className="w-44 h-44" />
                  <span className="text-[11px] font-bold text-slate-800 mt-1">
                    {t.lobby.scanQrHint}
                  </span>
                </div>
              )}
            </div>

            {isHost && pendingPeers.length > 0 && (
              <div
                data-testid="waiting-room-card"
                className="p-3.5 rounded-2xl bg-slate-900/95 border-2 border-amber-400 space-y-2 shadow-lg"
              >
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  {t.lobby.waitingRoom} ({pendingPeers.length})
                </div>
                {pendingPeers.map((peer) => (
                  <div
                    key={peer.peerId}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/90 border border-slate-800"
                  >
                    <span className="text-sm font-extrabold text-white truncate pr-2">
                      {peer.displayName}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onApprove(peer.peerId)}
                        className="min-h-[42px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1 shadow-sm"
                        aria-label={`Approve ${peer.displayName}`}
                      >
                        <Check className="w-4 h-4" />
                        <span>{lang === 'fr' ? 'Accepter' : 'Accept'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReject(peer.peerId)}
                        className="min-w-[42px] min-h-[42px] rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-300 flex items-center justify-center"
                        aria-label={`Reject ${peer.displayName}`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  {t.lobby.roster} ({view.players.length}/8)
                </div>
              </div>
              <div className="space-y-1.5">
                {view.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      <span className="text-sm font-bold text-white">{p.name}</span>
                      {p.isHost && (
                        <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                          {t.lobby.hostBadge}
                        </span>
                      )}
                    </div>
                    {isHost && !p.isHost && (
                      <button
                        type="button"
                        onClick={() => onKick(p.id)}
                        aria-label={`Remove ${p.name}`}
                        className="min-w-[40px] min-h-[40px] rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center"
                      >
                        <UserMinus className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3 h-fit">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> {t.lobby.rulesHeader}
              </div>
              <button
                type="button"
                disabled={!isHost}
                onClick={() => onUpdateRules(view.rules.blitzMode ? DEFAULT_RULES : BLITZ_RULES)}
                data-testid="btn-toggle-blitz-lobby"
                className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-black uppercase tracking-wide flex items-center gap-1 border transition-all ${
                  view.rules.blitzMode
                    ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-md shadow-amber-400/25'
                    : 'bg-slate-800 text-amber-300 border-amber-400/40 hover:bg-amber-500/15'
                }`}
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                Blitz {view.rules.blitzMode ? (lang === 'fr' ? 'ACTIF' : 'ON') : lang === 'fr' ? 'INACTIF' : 'OFF'}
              </button>
            </div>

            <div className="space-y-2">
              {(
                [
                  {
                    key: 'specialCards',
                    label: t.lobby.specialCardsLabel,
                    desc: t.lobby.specialCardsDesc,
                  },
                  {
                    key: 'rowClear',
                    label: t.lobby.rowClearLabel,
                    desc: t.lobby.rowClearDesc,
                  },
                  {
                    key: 'noDoublePenalty',
                    label: t.lobby.noDoubleLabel,
                    desc: t.lobby.noDoubleDesc,
                  },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 min-h-[48px] cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold text-white">{item.label}</div>
                    <div className="text-[11px] text-slate-400">{item.desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={view.rules[item.key]}
                    onChange={(e) => onUpdateRules({ [item.key]: e.target.checked })}
                    className="w-5 h-5 accent-emerald-500 shrink-0"
                  />
                </label>
              ))}

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] font-bold text-slate-300 mb-1.5">
                    {t.lobby.targetScore}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {([50, 100, 150] as const).map((score) => (
                      <button
                        key={score}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateRules({ targetScore: score })}
                        className={`min-h-[36px] rounded-lg text-xs font-bold ${
                          view.rules.targetScore === score
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {score}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[11px] font-bold text-slate-300 mb-1.5">
                    {t.lobby.turnTimer}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {([0, 15, 30, 45] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateRules({ turnTimerSeconds: sec })}
                        className={`min-h-[36px] rounded-lg text-[11px] font-bold ${
                          view.rules.turnTimerSeconds === sec
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {sec === 0 ? t.lobby.off : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="px-3 sm:px-5 py-2 border-t border-slate-800/80 bg-slate-950/60 shrink-0 space-y-2">
        <TelescripteurBar
          messages={chatMessages}
          unreadCount={unreadCount}
          tickerEnabled={tickerEnabled}
          playingClipId={playingClipId}
          alwaysVisible
          onToggleTicker={onToggleTicker}
          onPlayClip={onPlayClip}
          onSendReaction={onSendReaction}
          onSendVoice={onSendVoice}
          onOpenFullChat={() => setChatOpen(true)}
        />
        <div className="max-w-md mx-auto">
          {isHost ? (
            <button
              type="button"
              onClick={onStartGame}
              data-testid="btn-start-online-game"
              className={`w-full min-h-[48px] rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-colors ${
                view.players.filter((p) => !p.isBot && p.connected).length < 2 ||
                missingPlayerNames.length > 0
                  ? 'bg-slate-800 text-amber-300 border border-amber-400/50'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              {view.players.filter((p) => !p.isBot && p.connected).length < 2 ||
              missingPlayerNames.length > 0
                ? lang === 'fr'
                  ? missingPlayerNames.length > 0
                    ? `En attente d'un autre joueur (${missingPlayerNames.join(', ')})`
                    : "En attente d'au moins un autre joueur…"
                  : missingPlayerNames.length > 0
                    ? `Waiting for another player (${missingPlayerNames.join(', ')})`
                    : 'Waiting for at least one other player…'
                : `${t.lobby.dealRound1} (${view.players.length})`}
            </button>
          ) : (
            <div className="text-center text-xs font-semibold text-slate-300 py-2">
              {t.lobby.waitingHostStart}
            </div>
          )}
        </div>
      </footer>

      {selfPlayer && (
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
      )}
    </div>
  );
}
