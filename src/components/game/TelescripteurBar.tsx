import { ChevronDown, ChevronUp, MessageCircle, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isVoiceMuted, playVoiceClip, setVoiceMuted } from '../../audio/voiceBrag';
import { useI18n } from '../../i18n/LanguageContext';
import type { ChatMessage, ReactionId } from '../../network/protocol';
import { VoiceRecorderButton } from './VoiceRecorderButton';

interface TelescripteurBarProps {
  messages: ChatMessage[];
  unreadCount: number;
  tickerEnabled: boolean;
  playingClipId: string | null;
  alwaysVisible?: boolean;
  onToggleTicker: () => void;
  onPlayClip: (msg: ChatMessage) => void;
  onSendReaction: (reactionId: ReactionId) => void;
  onSendVoice: (audioDataUrl: string, durationMs: number) => void;
  onOpenFullChat: () => void;
}

const MOBILE_QUICK_BRAGS: Array<{ id: ReactionId; emoji: string }> = [
  { id: 'fire', emoji: '🔥' },
  { id: 'devil', emoji: '😈' },
  { id: 'cry', emoji: '😭' },
  { id: 'gg', emoji: '🎉' },
];

/**
 * Intuitive Vertical iPhone / Portrait Tablet (< lg) Bottom Thumb-Zone Dock:
 * - Row 1 (when tickerEnabled): clean 1-line Téléscripteur scrolling live messages & playable voice clips
 * - Row 2: crystal-clear thumb bar: [🔊]  [🔥 😈 😭 🎉]  [🎙️ Vocal]  [💬 Chat]
 * Hidden automatically on large screens (`lg:hidden`) where the right-hand Salon Sidebar takes over!
 */
export function TelescripteurBar({
  messages,
  unreadCount,
  tickerEnabled,
  playingClipId,
  alwaysVisible = false,
  onToggleTicker,
  onPlayClip,
  onSendReaction,
  onSendVoice,
  onOpenFullChat,
}: TelescripteurBarProps) {
  const { lang, t } = useI18n();
  const [muted, setMuted] = useState<boolean>(isVoiceMuted);
  const feedRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  }, [messages.length, tickerEnabled]);

  const toggleMute = () => {
    const next = !muted;
    setVoiceMuted(next);
    setMuted(next);
  };

  const recentItems = messages.slice(-12);

  return (
    <div
      data-testid="telescripteur-bar"
      className={`${
        alwaysVisible ? 'w-full max-w-xl' : 'lg:hidden iphone-landscape-hide w-full max-w-md'
      } mx-auto rounded-2xl bg-slate-900/95 border border-slate-800 px-2.5 py-1.5 flex flex-col gap-1 shrink-0 shadow-lg`}
    >
      {/* Row 1: Optional Always-Visible Téléscripteur Stream */}
      {tickerEnabled && (
        <div className="flex items-center gap-1.5 pb-1 border-b border-slate-800/80 min-h-[24px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <div
            ref={feedRef}
            className="flex-1 min-w-0 overflow-x-auto no-scrollbar flex items-center gap-1.5"
          >
            {recentItems.length === 0 ? (
              <button
                type="button"
                onClick={onOpenFullChat}
                className="text-[11px] font-semibold text-slate-400 truncate text-left"
              >
                {lang === 'fr'
                  ? 'Téléscripteur en direct — chambrage & messages vocaux'
                  : 'Live ticker — table chat, quick brags & voice notes'}
              </button>
            ) : (
              recentItems.map((m) => {
                const isPlaying = playingClipId === m.id;
                return m.audioDataUrl ? (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onPlayClip(m);
                      playVoiceClip(m.audioDataUrl!, true);
                    }}
                    data-testid={`ticker-voice-${m.id}`}
                    className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-extrabold ${
                      isPlaying
                        ? 'bg-amber-400 text-slate-950 border-amber-300 animate-pulse'
                        : 'bg-emerald-500/18 border-emerald-400/50 text-emerald-300'
                    }`}
                  >
                    <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                    <span>{m.senderName}</span>
                    <span className="text-[10px] opacity-80">
                      {((m.durationMs ?? 1500) / 1000).toFixed(1)}s
                    </span>
                  </button>
                ) : (
                  <button
                    key={m.id}
                    type="button"
                    onClick={onOpenFullChat}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/80 border border-slate-800 text-[11px]"
                  >
                    <span className="font-extrabold text-emerald-300">{m.senderName}:</span>
                    <span className="font-semibold text-slate-100">{m.text}</span>
                  </button>
                );
              })
            )}
          </div>
          <button
            type="button"
            onClick={onToggleTicker}
            aria-label="Hide live ticker"
            data-testid="btn-collapse-ticker"
            className="min-w-[24px] min-h-[22px] rounded-md text-slate-400 hover:text-white flex items-center justify-center shrink-0"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Row 2: Intuitive Thumb-Zone Controls */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          {/* Voice Audio Mute/Unmute */}
          <button
            type="button"
            onClick={toggleMute}
            data-testid="btn-toggle-voice-mute"
            aria-label={muted ? 'Unmute voice' : 'Mute voice'}
            className={`min-w-[34px] min-h-[36px] rounded-xl border flex items-center justify-center ${
              muted
                ? 'bg-slate-800 border-slate-700 text-slate-400'
                : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* 4 Instant Emoji Brags */}
          {MOBILE_QUICK_BRAGS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onSendReaction(b.id)}
              title={t.game.reactions[b.id]}
              data-testid={`btn-ticker-brag-${b.id}`}
              className="min-w-[34px] min-h-[36px] rounded-xl bg-slate-950/80 border border-slate-800 text-sm flex items-center justify-center active:scale-90 transition-transform"
            >
              {b.emoji}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!tickerEnabled && (
            <button
              type="button"
              onClick={onToggleTicker}
              aria-label="Show live ticker"
              data-testid="btn-expand-ticker"
              className="min-w-[32px] min-h-[36px] rounded-xl bg-slate-800 border border-slate-700 text-slate-300 flex items-center justify-center"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          )}

          {/* 1-Tap Vocal Recorder with Live Mic Meter */}
          <VoiceRecorderButton onSendVoice={onSendVoice} compact />

          {/* Open Full Chat / Write Text */}
          <button
            type="button"
            onClick={onOpenFullChat}
            aria-label={t.game.chatTitle}
            data-testid="btn-open-chat"
            className="relative min-w-[38px] min-h-[36px] rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center"
          >
            <MessageCircle className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
