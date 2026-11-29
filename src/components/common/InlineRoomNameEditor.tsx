import { Check, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { RoomNameSchema } from '../../engine/schemas';
import { useI18n } from '../../i18n/LanguageContext';

interface InlineRoomNameEditorProps {
  roomName: string;
  fallbackLabel?: string;
  onRename: (newName: string) => void;
  testId?: string;
  compact?: boolean;
}

export function InlineRoomNameEditor({
  roomName,
  fallbackLabel,
  onRename,
  testId = 'inline-room-name',
  compact = false,
}: InlineRoomNameEditorProps) {
  const { lang } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(roomName);

  const displayLabel =
    roomName.trim() ||
    fallbackLabel ||
    (lang === 'fr' ? 'Nommer ce salon' : 'Name this room');

  const commit = () => {
    const parsed = RoomNameSchema.safeParse(draft);
    if (parsed.success) {
      onRename(parsed.data);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          commit();
        }}
        className="inline-flex items-center gap-1 min-w-0 max-w-full"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={32}
          autoFocus
          placeholder={lang === 'fr' ? 'Nom du salon...' : 'Room name...'}
          data-testid={`${testId}-input`}
          className={`${
            compact ? 'h-[28px] w-32 text-[11px]' : 'h-[34px] w-44 text-xs'
          } px-2.5 rounded-lg bg-slate-950 border border-emerald-400 text-white font-bold focus:outline-none min-w-0`}
        />
        <button
          type="submit"
          aria-label="Save room name"
          data-testid={`${testId}-save`}
          className="min-w-[28px] h-[28px] rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          aria-label="Cancel rename"
          className="min-w-[26px] h-[28px] rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </form>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(roomName);
        setEditing(true);
      }}
      data-testid={testId}
      title={lang === 'fr' ? 'Renommer le salon' : 'Rename room'}
      className={`group inline-flex items-center gap-1.5 rounded-lg border border-transparent hover:border-emerald-400/50 hover:bg-slate-800/60 transition-colors max-w-full min-w-0 ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'
      } font-extrabold text-emerald-300`}
    >
      <span className="truncate">{displayLabel}</span>
      <Pencil className="w-3 h-3 text-slate-400 group-hover:text-emerald-300 shrink-0" />
    </button>
  );
}
