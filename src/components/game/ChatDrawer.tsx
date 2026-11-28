import { MessageCircle, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/LanguageContext';
import type { ChatMessage, ReactionId } from '../../network/protocol';

interface ChatDrawerProps {
  open: boolean;
  messages: ChatMessage[];
  selfPlayerId: string;
  onSendMessage: (text: string) => void;
  onSendReaction: (reactionId: ReactionId) => void;
  onClose: () => void;
}

const REACTION_IDS: ReactionId[] = ['fire', 'devil', 'cry', 'gg', 'ice', 'bolt'];

export function ChatDrawer({
  open,
  messages,
  selfPlayerId,
  onSendMessage,
  onSendReaction,
  onClose,
}: ChatDrawerProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft('');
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
      <div className="animate-modal-zoom w-full max-w-md max-h-[80dvh] flex flex-col rounded-3xl bg-slate-900/95 border border-white/15 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-extrabold text-white">{t.game.chatTitle}</h2>
          </div>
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

        {/* Ephemeral P2P Chat Feed */}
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
                  <div
                    className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs font-medium break-words ${
                      isSelf
                        ? 'bg-emerald-500 text-slate-950 font-semibold rounded-br-sm'
                        : 'bg-slate-800 text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 p-3 border-t border-white/10 shrink-0"
        >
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
