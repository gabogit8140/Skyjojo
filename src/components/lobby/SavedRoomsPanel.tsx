import { Bell, BellRing, Check, Pencil, Play, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../i18n/LanguageContext';
import { buildInviteUrl } from '../../network/invite';
import type { RoomWakePing } from '../../network/roomPing';
import type { SavedRoom } from '../../storage/savedRooms';

interface SavedRoomsPanelProps {
  savedRooms: SavedRoom[];
  incomingPing: { ping: RoomWakePing; room: SavedRoom } | null;
  currentDisplayName: string;
  onReopenRoom: (room: SavedRoom) => void;
  onRenameRoom: (roomCode: string, newName: string) => void;
  onDeleteRoom: (roomCode: string) => void;
  onNotifyRoom: (
    roomCode: string,
    passphrase: string,
    senderName?: string,
    roomName?: string,
  ) => Promise<void>;
  onDismissPing: () => void;
}

export function SavedRoomsPanel({
  savedRooms,
  incomingPing,
  currentDisplayName,
  onReopenRoom,
  onRenameRoom,
  onDeleteRoom,
  onNotifyRoom,
  onDismissPing,
}: SavedRoomsPanelProps) {
  const { lang } = useI18n();
  const [pingedCode, setPingedCode] = useState<string | null>(null);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>('');
  const [notifGranted, setNotifGranted] = useState<boolean>(
    typeof Notification !== 'undefined' && Notification.permission === 'granted',
  );

  if (savedRooms.length === 0 && !incomingPing) return null;

  const canAskNotif =
    typeof Notification !== 'undefined' && Notification.permission === 'default';

  const handleEnableAlerts = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setNotifGranted(perm === 'granted');
    } catch {
      // Ignore browser permission errors
    }
  };

  const handlePingCrew = async (room: SavedRoom) => {
    const sender = currentDisplayName.trim() || room.selfName;
    const label = room.roomName || room.roomCode;
    const url = buildInviteUrl(room.roomCode, room.passphrase, room.roomName);
    const shareText =
      lang === 'fr'
        ? `🃏 On rejoue à Skyjojo dans « ${label} » (${room.roomCode}) ! 👉 Si l'app Skyjojo est sur ton écran d'accueil, ouvre-la directement et touche « Rejoindre » ! Sinon :`
        : `🃏 Let's play Skyjojo in "${label}" (${room.roomCode})! 👉 If Skyjojo is on your Home Screen, open the app directly and tap "Join"! Otherwise:`;

    setPingedCode(room.roomCode);
    window.setTimeout(() => {
      setPingedCode((prev) => (prev === room.roomCode ? null : prev));
    }, 2600);

    await onNotifyRoom(room.roomCode, room.passphrase, sender, room.roomName);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Skyjojo', text: shareText, url });
        return;
      } catch {
        // User dismissed share sheet; copy fallback below
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} ${url}`);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const saveEdit = (roomCode: string) => {
    const cleaned = editDraft.trim();
    if (cleaned) {
      onRenameRoom(roomCode, cleaned);
    }
    setEditingCode(null);
    setEditDraft('');
  };

  return (
    <div className="w-full space-y-2 text-left iphone-landscape-hide">
      {incomingPing && (
        <div
          data-testid="incoming-ping-banner"
          className="w-full rounded-2xl bg-emerald-500/20 border-2 border-emerald-400 p-3 flex items-center justify-between gap-2 shadow-lg"
        >
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
              <BellRing className="w-4 h-4 animate-bounce shrink-0" />
              <span className="truncate">
                {lang === 'fr'
                  ? `${incomingPing.ping.senderName} veut rejouer !`
                  : `${incomingPing.ping.senderName} wants to play again!`}
              </span>
            </div>
            <div className="text-[11px] text-slate-300 font-semibold truncate">
              {incomingPing.ping.roomName || incomingPing.room.roomName
                ? `${incomingPing.ping.roomName || incomingPing.room.roomName} · ${incomingPing.room.roomCode}`
                : `${lang === 'fr' ? 'Salon' : 'Room'} ${incomingPing.room.roomCode}`}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onReopenRoom(incomingPing.room)}
              data-testid="btn-accept-ping"
              className="min-h-[38px] px-3 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold"
            >
              {lang === 'fr' ? 'Rejoindre' : 'Join'}
            </button>
            <button
              type="button"
              onClick={onDismissPing}
              aria-label="Dismiss"
              className="min-w-[34px] min-h-[38px] rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {savedRooms.length > 0 && (
        <div
          data-testid="saved-rooms-panel"
          className="w-full rounded-2xl bg-slate-900/90 border border-slate-800 p-3 space-y-2 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-300">
              {lang === 'fr' ? 'Salons enregistrés' : 'Saved Rooms'} ({savedRooms.length})
            </span>
            {canAskNotif && !notifGranted && (
              <button
                type="button"
                onClick={() => void handleEnableAlerts()}
                className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 flex items-center gap-1"
              >
                <Bell className="w-3 h-3" />
                {lang === 'fr' ? 'Activer les alertes' : 'Enable Alerts'}
              </button>
            )}
          </div>

          <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
            {savedRooms.map((room) => {
              const isPinged = pingedCode === room.roomCode;
              const isEditing = editingCode === room.roomCode;
              return (
                <div
                  key={room.roomCode}
                  data-testid={`saved-room-${room.roomCode}`}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-950/80 border border-slate-800"
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveEdit(room.roomCode);
                      }}
                      className="flex-1 flex items-center gap-1.5 min-w-0"
                    >
                      <input
                        type="text"
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        maxLength={32}
                        autoFocus
                        data-testid={`input-rename-room-${room.roomCode}`}
                        className="flex-1 min-w-0 h-[32px] px-2.5 rounded-lg bg-slate-950 border border-emerald-400 text-white text-xs font-bold focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save room name"
                        data-testid={`btn-save-room-name-${room.roomCode}`}
                        className="min-w-[32px] h-[32px] rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCode(null)}
                        aria-label="Cancel rename"
                        className="min-w-[30px] h-[32px] rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-extrabold text-white truncate">
                            {room.roomName || room.roomCode}
                          </span>
                          {room.roomName && (
                            <span className="font-mono text-[10px] font-bold text-slate-400 shrink-0">
                              {room.roomCode}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCode(room.roomCode);
                              setEditDraft(room.roomName || room.roomCode);
                            }}
                            data-testid={`btn-edit-room-${room.roomCode}`}
                            aria-label="Rename saved room"
                            className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-emerald-300 shrink-0"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {room.memberNames.join(', ')}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handlePingCrew(room)}
                          data-testid={`btn-ping-room-${room.roomCode}`}
                          title={
                            lang === 'fr'
                              ? 'Notifier les joueurs'
                              : 'Notify players to play again'
                          }
                          className="min-w-[34px] min-h-[34px] px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-[11px] font-bold flex items-center justify-center"
                        >
                          {isPinged ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <BellRing className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onReopenRoom(room)}
                          data-testid={`btn-reopen-room-${room.roomCode}`}
                          className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          {room.role === 'host'
                            ? lang === 'fr'
                              ? 'Relancer'
                              : 'Re-host'
                            : lang === 'fr'
                              ? 'Rejoindre'
                              : 'Join'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRoom(room.roomCode)}
                          data-testid={`btn-delete-room-${room.roomCode}`}
                          aria-label="Remove saved room"
                          className="min-w-[32px] min-h-[34px] rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
