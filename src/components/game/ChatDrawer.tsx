import { Check, MessageCircle, Mic, Play, Radio, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  playVoiceClip,
  startVoiceBragRecorder,
  type ActiveVoiceRecorder,
} from '../../audio/voiceBrag';
import { useI18n } from '../../i18n/LanguageContext';
import type { ChatMessage, ReactionId } from '../../network/protocol';

interface ChatDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  selfPlayerId: string;
  tickerEnabled: boolean;
  onToggleTicker: () => void;
  onSendMessage: (text: string) => void;
  onSendReaction: (reactionId: ReactionId) => void;
  onSendVoice: (audioDataUrl: string, durationMs: number) => void;
  onClose: () => void;
}

const REACTION_IDS: ReactionId[] = ['fire', 'devil', 'cry', 'gg', 'ice', 'bolt'];

export function ChatDrawer({
  open,
  messages,
  selfPlayerId,
  tickerEnabled,
  onToggleTicker,
  onSendMessage,
  onSendReaction,
  onSendVoice,
  onClose,
}: ChatDrawerProps) {
  const { lang, t } = useI18n();
  const [draft, setDraft] = useState('');
  const [recording, setRecording] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const recorderRef = useRef<ActiveVoiceRecorder | null>(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, open]);

  useEffect(() => {
    if (!open && recorderRef.current) {
      recorderRef.current.cancel();
      recorderRef.current = null;
      setRecording(false);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  const handleVoiceToggle = async () => {
    if (recording) {
      const rec = recorderRef.current;
      recorderRef.current = null;
      setRecording(false);
      if (rec) {
        const clip = await rec.stopAndEncode();
        if (clip) onSendVoice(clip.audioDataUrl, clip.durationMs);
      }
      return;
    }
    try {
      const rec = await startVoiceBragRecorder((autoClip) => {
        recorderRef.current = null;
        setRecording(false);
        onSendVoice(autoClip.audioDataUrl, autoClip.durationMs);
      });
      recorderRef.current = rec;
      setRecording(true);
    } catch {
      setRecording(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-3 sm:p-5"
      style={{
        paddingTop: 'calc(var(--sat) + 12px)',
        paddingBottom: 'calc(var(--sab) + 12px)',
        paddingLeft: 'calc(var(--sal) + 12px)',
        paddingRight: 'calc(var(--sar) + 12px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t.game.chatTitle}
      data-testid="chat-drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-zoom w-full max-w-md max-h-[82dvh] flex flex-col rounded-3xl bg-slate-900/95 border border-white/15 shadow-2xl overflow-hidden">
        {/* Header + Téléscripteur Toggle */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-sm font-extrabold text-white truncate">{t.game.chatTitle}</h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTicker}
              data-testid="btn-toggle-ticker-drawer"
              className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 border ${
                tickerEnabled
                  ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'Téléscripteur' : 'Live Ticker'}{' '}
              {tickerEnabled
                ? lang === 'fr'
                  ? 'ACTIF'
                  : 'ON'
                : lang === 'fr'
                  ? 'MASQUÉ'
                  : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.game.close}
              data-testid="btn-close-chat"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* One-tap Quick Brag Reactions */}
        <div className="grid grid-cols-3 gap-1.5 p-3 border-b border-white/10 shrink-0 bg-slate-950/35">
          {REACTION_IDS.map((rid) => (
            <button
              key={rid}
              type="button"
              onClick={() => {
                onSendReaction(rid);
                onClose();
              }}
              data-testid={`btn-react-${rid}`}
              className="min-h-[40px] px-2 rounded-xl bg-slate-800/90 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-400/50 text-[11px] font-bold text-slate-100 truncate transition-colors"
            >
              {t.game.reactions[rid]}
            </button>
          ))}
        </div>

        {/* Chat & Voice Brag Feed */}
        <div className="flex-1 min-h-[140px] overflow-y-auto p-3 space-y-2">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-6">{t.game.chatEmpty}</p>
          ) : (
            messages.map((m) => {
              const isSelf = m.senderId === selfPlayerId;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                >
                  <span className="text-[10px] font-bold text-slate-400 px-1 mb-0.5">
                    {m.senderName}
                  </span>
                  {m.audioDataUrl ? (
                    <button
                      type="button"
                      onClick={() => playVoiceClip(m.audioDataUrl!, true)}
                      className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-2 ${
                        isSelf
                          ? 'bg-emerald-500 text-slate-950 rounded-br-sm'
                          : 'bg-slate-800 text-slate-100 rounded-bl-sm'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>
                        {lang === 'fr' ? 'Message vocal' : 'Voice brag'} (
                        {((m.durationMs ?? 1500) / 1000).toFixed(1)}s)
                      </span>
                    </button>
                  ) : (
                    <div
                      className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs font-medium break-words ${
                        isSelf
                          ? 'bg-emerald-500 text-slate-950 font-semibold rounded-br-sm'
                          : 'bg-slate-800 text-slate-100 rounded-bl-sm'
                      }`}
                    >
                      {m.text}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Input Form + 1-Tap Voice Brag Button */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 p-3 border-t border-white/10 shrink-0"
        >
          <button
            type="button"
            onClick={() => void handleVoiceToggle()}
            data-testid="btn-drawer-voice"
            className={`min-w-[44px] min-h-[44px] px-3 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 shrink-0 ${
              recording
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-400/40'
            }`}
          >
            {recording ? <Check className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {recording && <span>{lang === 'fr' ? 'Envoyer' : 'Send'}</span>}
          </button>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.game.chatPlaceholder}
            maxLength={160}
            data-testid="input-chat-message"
            className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-xs focus:outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            data-testid="btn-send-chat"
            aria-label={t.game.chatSend}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold flex items-center justify-center shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
