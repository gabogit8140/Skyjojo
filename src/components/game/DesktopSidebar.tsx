import { Keyboard, MessageCircle, Play, Send, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isVoiceMuted, playVoiceClip, setVoiceMuted } from '../../audio/voiceBrag';
import type { PlayerViewState } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import type { ChatMessage, ReactionId } from '../../network/protocol';
import { VoiceRecorderButton } from './VoiceRecorderButton';

interface DesktopSidebarProps {
  view: PlayerViewState;
  activePlayerId: string | null;
  messages: ChatMessage[];
  playingClipId: string | null;
  onPlayClip: (msg: ChatMessage) => void;
  onSendMessage: (text: string) => void;
  onSendReaction: (reactionId: ReactionId) => void;
  onSendVoice: (audioDataUrl: string, durationMs: number) => void;
}

const QUICK_BRAGS: Array<{ id: ReactionId; emoji: string }> = [
  { id: 'fire', emoji: '🔥' },
  { id: 'devil', emoji: '😈' },
  { id: 'cry', emoji: '😭' },
  { id: 'gg', emoji: '🎉' },
  { id: 'ice', emoji: '🥶' },
  { id: 'bolt', emoji: '⚡' },
];

/**
 * Large-screen (iPad Landscape >= 1024px & MacBook Air) right-hand Salon Sidebar:
 * keeps the top of the screen 100% clean and puts Standings + Always-Visible Chat & Voice Brags
 * right alongside the table.
 */
export function DesktopSidebar({
  view,
  activePlayerId,
  messages,
  playingClipId,
  onPlayClip,
  onSendMessage,
  onSendReaction,
  onSendVoice,
}: DesktopSidebarProps) {
  const { lang, t } = useI18n();
  const [draft, setDraft] = useState('');
  const [muted, setMuted] = useState<boolean>(isVoiceMuted);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const sorted = [...view.players].sort((a, b) => a.totalScore - b.totalScore);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleToggleMute = () => {
    const next = !muted;
    setVoiceMuted(next);
    setMuted(next);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  return (
    <aside
      data-testid="desktop-sidebar"
      className="hidden lg:flex flex-col w-[256px] xl:w-[284px] h-full shrink-0 gap-2.5"
    >
      {/* Compact Ranked Scoreboard */}
      <div className="felt-tray max-h-[38%] flex flex-col rounded-2xl border border-white/10 p-2.5 overflow-hidden shrink-0">
        <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-white/10 shrink-0">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            {t.game.roundShort}
            {view.roundNumber} · {view.rules.targetScore} {t.game.pts}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
          {sorted.map((p, rank) => {
            const isActive = p.id === activePlayerId;
            const isSelf = p.id === view.viewerId;
            return (
              <div
                key={p.id}
                className={`flex items-center justify-between px-2 py-1.5 rounded-xl border text-xs transition-all ${
                  isActive
                    ? 'bg-emerald-500/18 border-emerald-400/70'
                    : isSelf
                      ? 'bg-indigo-500/12 border-indigo-400/35'
                      : 'bg-slate-900/70 border-white/8'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10px] font-black text-slate-400 w-4">#{rank + 1}</span>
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
                  <div className="text-xs font-black text-amber-300 leading-none">
                    {p.totalScore}
                  </div>
                  <div className="text-[9px] text-slate-400 uppercase">{t.game.pts}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Always-Visible Live Chat, Voice Clips & Quick Brags */}
      <div className="felt-tray flex-1 min-h-0 flex flex-col rounded-2xl border border-white/10 p-2.5 gap-2 overflow-hidden">
        <div className="flex items-center justify-between pb-1.5 border-b border-white/10 shrink-0">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
            <MessageCircle className="w-3.5 h-3.5" />
            {t.game.chatTitle}
          </span>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute voice' : 'Mute voice'}
            className={`min-w-[28px] min-h-[26px] px-1.5 rounded-lg border flex items-center gap-1 text-[10px] font-bold ${
              muted
                ? 'bg-slate-800 border-slate-700 text-slate-400'
                : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
            }`}
          >
            {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
          </button>
        </div>

        {/* Live Feed */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
          {messages.length === 0 ? (
            <p className="text-[11px] text-slate-400 text-center py-4">{t.game.chatEmpty}</p>
          ) : (
            messages.slice(-24).map((m) => {
              const isSelf = m.senderId === view.viewerId;
              const isPlaying = playingClipId === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
                >
                  <span className="text-[9px] font-bold text-slate-400 px-1">{m.senderName}</span>
                  {m.audioDataUrl ? (
                    <button
                      type="button"
                      onClick={() => {
                        onPlayClip(m);
                        playVoiceClip(m.audioDataUrl!, true);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1.5 ${
                        isPlaying
                          ? 'bg-amber-400 text-slate-950 animate-pulse'
                          : isSelf
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-100'
                      }`}
                    >
                      <Play className="w-3 h-3 fill-current shrink-0" />
                      <span>
                        {lang === 'fr' ? 'Vocal' : 'Voice'} (
                        {((m.durationMs ?? 1500) / 1000).toFixed(1)}s)
                      </span>
                    </button>
                  ) : (
                    <div
                      className={`max-w-[92%] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold break-words ${
                        isSelf
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-900/85 border border-white/10 text-slate-100'
                      }`}
                    >
                      {m.text}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={feedEndRef} />
        </div>

        {/* 1-Tap Quick Emoji Brags */}
        <div className="grid grid-cols-6 gap-1 shrink-0">
          {QUICK_BRAGS.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onSendReaction(b.id)}
              title={t.game.reactions[b.id]}
              className="min-h-[32px] rounded-lg bg-slate-900/80 hover:bg-emerald-500/20 border border-white/10 text-xs flex items-center justify-center active:scale-90 transition-transform"
            >
              {b.emoji}
            </button>
          ))}
        </div>

        {/* Inline Input + Vocal Recorder */}
        <div className="flex flex-col gap-1.5 shrink-0">
          <form onSubmit={handleSubmit} className="flex items-center gap-1">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t.game.chatPlaceholder}
              maxLength={160}
              className="flex-1 min-w-0 h-[34px] px-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-[11px] focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label={t.game.chatSend}
              className="min-w-[34px] h-[34px] rounded-xl bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 flex items-center justify-center shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
          <div className="flex justify-end">
            <VoiceRecorderButton onSendVoice={onSendVoice} testId="btn-sidebar-voice" />
          </div>
        </div>
      </div>

      {/* Compact Keyboard Shortcuts Pill */}
      <div className="felt-tray rounded-xl border border-white/10 px-3 py-1.5 flex items-center justify-between text-[10px] font-semibold text-slate-400 shrink-0">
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
