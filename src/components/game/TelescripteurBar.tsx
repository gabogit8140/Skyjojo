import {
  Check,
  MessageSquarePlus,
  Mic,
  Play,
  Send,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  isVoiceMuted,
  playVoiceClip,
  setVoiceMuted,
  startVoiceBragRecorder,
  type ActiveVoiceRecorder,
} from '../../audio/voiceBrag';
import { useI18n } from '../../i18n/LanguageContext';
import type { ChatMessage, ReactionId } from '../../network/protocol';

interface TelescripteurBarProps {
  messages: ChatMessage[];
  playingClipId: string | null;
  onPlayClip: (msg: ChatMessage) => void;
  onSendMessage: (text: string) => void;
  onSendReaction: (reactionId: ReactionId) => void;
  onSendVoice: (audioDataUrl: string, durationMs: number) => void;
  onOpenFullChat: () => void;
}

const QUICK_BRAGS: Array<{ id: ReactionId; emoji: string }> = [
  { id: 'fire', emoji: '🔥' },
  { id: 'devil', emoji: '😈' },
  { id: 'cry', emoji: '😭' },
  { id: 'gg', emoji: '🎉' },
  { id: 'bolt', emoji: '⚡' },
];

export function TelescripteurBar({
  messages,
  playingClipId,
  onPlayClip,
  onSendMessage,
  onSendReaction,
  onSendVoice,
  onOpenFullChat,
}: TelescripteurBarProps) {
  const { lang, t } = useI18n();
  const [muted, setMuted] = useState<boolean>(isVoiceMuted);
  const [recording, setRecording] = useState<boolean>(false);
  const [elapsedTenths, setElapsedTenths] = useState<number>(0);
  const [inlineDraft, setInlineDraft] = useState<string>('');
  const [micError, setMicError] = useState<string | null>(null);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const recorderRef = useRef<ActiveVoiceRecorder | null>(null);
  const pressStartRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  // Smoothly auto-scroll téléscripteur to the right whenever a new item arrives
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      recorderRef.current?.cancel();
    };
  }, []);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const beginRecording = async () => {
    setMicError(null);
    try {
      const rec = await startVoiceBragRecorder((autoClip) => {
        stopTimer();
        recorderRef.current = null;
        setRecording(false);
        setElapsedTenths(0);
        onSendVoice(autoClip.audioDataUrl, autoClip.durationMs);
      });
      recorderRef.current = rec;
      setRecording(true);
      setElapsedTenths(0);
      timerRef.current = window.setInterval(() => {
        setElapsedTenths((prev) => Math.min(50, prev + 1));
      }, 100);
    } catch {
      setRecording(false);
      setMicError(lang === 'fr' ? 'Micro refusé' : 'Mic denied');
      window.setTimeout(() => setMicError(null), 2500);
    }
  };

  const finishAndSendRecording = async () => {
    stopTimer();
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    setElapsedTenths(0);
    if (!rec) return;
    const clip = await rec.stopAndEncode();
    if (clip) {
      onSendVoice(clip.audioDataUrl, clip.durationMs);
    }
  };

  const cancelRecording = () => {
    stopTimer();
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecording(false);
    setElapsedTenths(0);
  };

  const handleMicPointerDown = () => {
    if (recording) {
      // Second tap while in tap-to-record mode -> send immediately!
      void finishAndSendRecording();
      return;
    }
    pressStartRef.current = Date.now();
    void beginRecording();
  };

  const handleMicPointerUp = () => {
    if (!recording) return;
    // If user held the button down Walkie-Talkie style (>= 380ms), release sends immediately!
    // If it was a quick tap (< 380ms), stay in tap-to-record mode until they tap Send!
    if (Date.now() - pressStartRef.current >= 380) {
      void finishAndSendRecording();
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setVoiceMuted(next);
    setMuted(next);
  };

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inlineDraft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setInlineDraft('');
  };

  const recentItems = messages.slice(-14);

  return (
    <div
      data-testid="telescripteur-bar"
      className="iphone-landscape-hide w-full px-2.5 sm:px-4 py-1 bg-slate-900/90 border-b border-slate-800/80 flex items-center gap-2 shrink-0 min-h-[38px]"
    >
      {/* Left: LIVE Badge + Speaker Mute Toggle */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={toggleMute}
          data-testid="btn-toggle-voice-mute"
          title={
            muted
              ? lang === 'fr'
                ? 'Réactiver les voix'
                : 'Unmute voice brags'
              : lang === 'fr'
                ? 'Couper les voix'
                : 'Mute voice brags'
          }
          className={`min-w-[30px] min-h-[28px] px-1.5 rounded-lg border flex items-center gap-1 text-[10px] font-black uppercase tracking-wider transition-colors ${
            muted
              ? 'bg-slate-800 border-slate-700 text-slate-400'
              : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
          }`}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">LIVE</span>
        </button>
      </div>

      {/* Center: Scrolling Téléscripteur Stream */}
      <div
        ref={feedRef}
        className="flex-1 min-w-0 overflow-x-auto no-scrollbar flex items-center gap-2 py-0.5"
      >
        {recentItems.length === 0 ? (
          <button
            type="button"
            onClick={onOpenFullChat}
            className="text-[11px] font-semibold text-slate-400 hover:text-emerald-300 truncate text-left"
          >
            {lang === 'fr'
              ? '● Téléscripteur en direct — touchez un emoji ou maintenez 🎙️ pour chambrer !'
              : '● Live ticker — tap a quick brag or hold 🎙️ to send a voice clip!'}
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
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold transition-all ${
                  isPlaying
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300 animate-pulse'
                    : 'bg-indigo-500/18 border-indigo-400/50 text-indigo-200 hover:border-emerald-400'
                }`}
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span>{m.senderName}</span>
                <span className="opacity-80 text-[10px]">
                  {((m.durationMs ?? 1500) / 1000).toFixed(1)}s
                </span>
              </button>
            ) : (
              <button
                key={m.id}
                type="button"
                onClick={onOpenFullChat}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/75 border border-slate-800 text-[11px] hover:border-emerald-400/50 transition-colors"
              >
                <span className="font-extrabold text-emerald-300">{m.senderName}:</span>
                <span className="font-semibold text-slate-100">{m.text}</span>
              </button>
            );
          })
        )}
      </div>

      {/* Right: Dynamic Recording Controls OR 1-Tap Quick Brags + Walkie-Talkie + Inline Input */}
      {recording ? (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void finishAndSendRecording()}
            data-testid="btn-send-voice-clip"
            className="min-h-[30px] px-2.5 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold flex items-center gap-1.5 animate-pulse shadow-md"
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {(elapsedTenths / 10).toFixed(1)}s · {lang === 'fr' ? 'Envoyer' : 'Send'}
            </span>
          </button>
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Cancel voice recording"
            className="min-w-[28px] min-h-[28px] rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1 shrink-0">
          {micError && (
            <span className="text-[10px] font-bold text-rose-400 px-1">{micError}</span>
          )}

          {/* Inline quick message box on tablet & desktop */}
          <form onSubmit={handleInlineSubmit} className="hidden lg:flex items-center gap-1">
            <input
              type="text"
              value={inlineDraft}
              onChange={(e) => setInlineDraft(e.target.value)}
              placeholder={t.game.chatPlaceholder}
              maxLength={160}
              data-testid="input-ticker-message"
              className="w-36 xl:w-44 h-[28px] px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-[11px] focus:outline-none focus:border-emerald-400"
            />
            {inlineDraft.trim() && (
              <button
                type="submit"
                aria-label={t.game.chatSend}
                className="min-w-[28px] h-[28px] rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center"
              >
                <Send className="w-3 h-3" />
              </button>
            )}
          </form>

          {/* 1-Tap Emoji Brag Buttons */}
          <div className="hidden sm:flex items-center gap-0.5">
            {QUICK_BRAGS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onSendReaction(b.id)}
                title={t.game.reactions[b.id]}
                data-testid={`btn-ticker-brag-${b.id}`}
                className="min-w-[28px] min-h-[28px] rounded-lg hover:bg-slate-800 text-xs flex items-center justify-center transition-transform active:scale-90"
              >
                {b.emoji}
              </button>
            ))}
          </div>

          {/* Walkie-Talkie Voice Brag Button (Tap OR Hold!) */}
          <button
            type="button"
            onPointerDown={handleMicPointerDown}
            onPointerUp={handleMicPointerUp}
            data-testid="btn-walkie-talkie"
            title={
              lang === 'fr'
                ? 'Touchez ou maintenez pour envoyer un message vocal'
                : 'Tap or hold to send a voice brag'
            }
            className="min-h-[30px] px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 shadow-sm active:scale-95"
          >
            <Mic className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{lang === 'fr' ? 'Vocal' : 'Voice'}</span>
          </button>

          {/* Open Full Chat / Write on Mobile */}
          <button
            type="button"
            onClick={onOpenFullChat}
            aria-label={t.game.chatTitle}
            data-testid="btn-ticker-compose"
            className="lg:hidden min-w-[30px] min-h-[30px] rounded-lg bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
