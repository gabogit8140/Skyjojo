import { Bell, BellRing, Check, Play, Trash2, X } from 'lucide-react';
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
  onDeleteRoom: (roomCode: string) => void;
  onNotifyRoom: (roomCode: string, passphrase: string, senderName?: string) => Promise<void>;
  onDismissPing: () => void;
}

export function SavedRoomsPanel({
  savedRooms,
  incomingPing,
  currentDisplayName,
  onReopenRoom,
  onDeleteRoom,
  onNotifyRoom,
  onDismissPing,
}: SavedRoomsPanelProps) {
  const { lang } = useI18n();
  const [pingedCode, setPingedCode] = useState<string | null>(null);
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
    const url = buildInviteUrl(room.roomCode, room.passphrase);
    const shareText =
      lang === 'fr'
        ? `🃏 On rejoue à Skyjojo ? Rejoins notre salon enregistré (${room.roomCode}) !`
        : `🃏 Ready for another Skyjojo game? Join our saved room (${room.roomCode})!`;

    setPingedCode(room.roomCode);
    window.setTimeout(() => {
      setPingedCode((prev) => (prev === room.roomCode ? null : prev));
    }, 2600);

    await onNotifyRoom(room.roomCode, room.passphrase, sender);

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
            <div className="text-[11px] text-slate-300 font-mono">
              {lang === 'fr' ? 'Salon' : 'Room'} {incomingPing.room.roomCode}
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

          <div className="max-h-32 overflow-y-auto space-y-1.5 pr-0.5">
            {savedRooms.map((room) => {
              const isPinged = pingedCode === room.roomCode;
              return (
                <div
                  key={room.roomCode}
                  data-testid={`saved-room-${room.roomCode}`}
                  className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-950/80 border border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-black text-white">
                        {room.roomCode}
                      </span>
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        {room.role === 'host'
                          ? lang === 'fr'
                            ? 'Hôte'
                            : 'Host'
                          : lang === 'fr'
                            ? 'Invité'
                            : 'Guest'}
                      </span>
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
                      title={lang === 'fr' ? 'Notifier les joueurs' : 'Notify players to play again'}
                      className="min-w-[36px] min-h-[36px] px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 text-[11px] font-bold flex items-center justify-center gap-1"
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
                      className="min-h-[36px] px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold flex items-center gap-1"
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
                      className="min-w-[34px] min-h-[36px] rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
