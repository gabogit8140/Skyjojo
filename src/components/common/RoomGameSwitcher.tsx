import { Flame, Grid2x2, Spade } from 'lucide-react';
import { useI18n } from '../../i18n/LanguageContext';
import type { RoomGameType } from '../../storage/savedRoomGames';

interface RoomGameSwitcherProps {
  activeGame: RoomGameType;
  savedGames: RoomGameType[];
  canSwitch: boolean;
  onSelect: (gameType: RoomGameType) => void;
  compact?: boolean;
}

const ITEMS: Array<{
  id: RoomGameType;
  label: string;
  Icon: typeof Grid2x2;
  activeClass: string;
}> = [
  {
    id: 'skyjo',
    label: 'Skyjojo',
    Icon: Grid2x2,
    activeClass: 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-sm',
  },
  {
    id: 'flip7',
    label: 'Flip 7',
    Icon: Flame,
    activeClass: 'bg-amber-400 text-slate-950 border-amber-200 shadow-sm',
  },
  {
    id: 'rami',
    label: 'Rami',
    Icon: Spade,
    activeClass: 'bg-indigo-500 text-white border-indigo-300 shadow-sm',
  },
];

/**
 * Compact 3-game switcher inside an open room.
 * Shows a subtle amber dot on games that have an in-progress match saved for this room.
 */
export function RoomGameSwitcher({
  activeGame,
  savedGames,
  canSwitch,
  onSelect,
  compact = false,
}: RoomGameSwitcherProps) {
  const { lang } = useI18n();

  return (
    <div
      data-testid="room-game-switcher"
      className={`grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-950/85 border border-slate-800 ${
        compact ? 'max-w-xs' : 'w-full'
      }`}
    >
      {ITEMS.map(({ id, label, Icon, activeClass }) => {
        const isActive = activeGame === id;
        const hasSaved = savedGames.includes(id);
        return (
          <button
            key={id}
            type="button"
            disabled={!canSwitch && !isActive}
            onClick={() => {
              if (canSwitch) onSelect(id);
            }}
            data-testid={`room-switch-${id}`}
            className={`relative min-h-[34px] px-2 rounded-lg text-[11px] font-black border flex items-center justify-center gap-1 transition-all disabled:opacity-60 ${
              isActive
                ? activeClass
                : 'bg-transparent border-transparent text-slate-300 hover:bg-slate-800/80'
            }`}
            title={
              hasSaved
                ? lang === 'fr'
                  ? `Partie en cours sauvegardée`
                  : `Saved match in progress`
                : undefined
            }
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{label}</span>
            {hasSaved && !isActive && (
              <span
                className="w-2 h-2 rounded-full bg-amber-400 border border-slate-950 shrink-0"
                aria-label={lang === 'fr' ? 'En cours' : 'In progress'}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
