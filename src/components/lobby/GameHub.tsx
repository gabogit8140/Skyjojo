import { BellRing, Flame, Lock, Play, ShieldCheck, Spade, Sparkles, Users, Wifi } from 'lucide-react';
import { useState } from 'react';
import type { RamiConfig } from '../../engine/rami/types';
import { useI18n } from '../../i18n/LanguageContext';
import type { RoomWakePing } from '../../network/roomPing';
import type { SavedRoom } from '../../storage/savedRooms';
import { BrandMark } from '../common/BrandMark';
import { LanguageToggle } from '../common/LanguageToggle';
import { ThemeToggle } from '../common/ThemeToggle';

interface GameHubProps {
  savedRooms: SavedRoom[];
  incomingPing: { ping: RoomWakePing; room: SavedRoom } | null;
  onSelectSkyjo: (tab?: 'create' | 'join' | 'local') => void;
  onReopenSavedRoom: (room: SavedRoom) => void;
  onStartFlip7: (playerNames: string[], vsBots: boolean, botCount: number) => void;
  onStartRami: (
    playerNames: string[],
    vsBots: boolean,
    botCount: number,
    config: RamiConfig,
  ) => void;
}

export function GameHub({
  savedRooms,
  incomingPing,
  onSelectSkyjo,
  onReopenSavedRoom,
  onStartFlip7,
  onStartRami,
}: GameHubProps) {
  const { lang } = useI18n();
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('skyjojo-hub-name') ?? '';
    } catch {
      return '';
    }
  });
  const [ramiThreshold, setRamiThreshold] = useState<30 | 51>(51);
  const [ramiVsBots, setRamiVsBots] = useState<boolean>(true);

  const saveName = (val: string) => {
    setPlayerName(val);
    try {
      localStorage.setItem('skyjojo-hub-name', val);
    } catch {
      // Ignore storage errors
    }
  };

  const resolvedName = playerName.trim() || (lang === 'fr' ? 'Joueur 1' : 'Player 1');

  return (
    <div
      className="flex-1 min-h-0 flex flex-col items-center px-4 py-3 overflow-y-auto"
      data-testid="game-hub"
    >
      <div className="w-full max-w-3xl my-auto flex flex-col gap-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between w-full gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/40 px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'fr' ? '100% Gratuit · Privé' : '100% Free · Private'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>

        {/* Hero */}
        <div className="flex flex-col items-center text-center gap-2">
          <BrandMark size="lg" showSubtitle />
          <p className="text-xs font-bold text-slate-300 max-w-md">
            {lang === 'fr'
              ? 'Choisissez votre jeu de cartes — Skyjojo en ligne, Flip 7 ou Rami !'
              : 'Pick your card game — Skyjojo online, Flip 7, or Rami!'}
          </p>
        </div>

        {/* Optional Player Name for instant 1-tap start */}
        <div className="max-w-md w-full mx-auto space-y-2.5">
          <input
            type="text"
            value={playerName}
            onChange={(e) => saveName(e.target.value)}
            maxLength={20}
            placeholder={lang === 'fr' ? 'Votre pseudo (ex. François)' : 'Your name (e.g. Alex)'}
            data-testid="input-hub-name"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-base sm:text-sm text-center font-bold focus:outline-none focus:border-emerald-400"
          />

          {/* Always-visible 1-tap Online Rooms Bar (Create / Join / Saved Rooms) */}
          <div className="grid grid-cols-2 gap-2" data-testid="hub-rooms-bar">
            <button
              type="button"
              onClick={() => onSelectSkyjo('create')}
              data-testid="hub-create-room"
              className="min-h-[46px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-transform"
            >
              <Wifi className="w-4 h-4 shrink-0" />
              <span>{lang === 'fr' ? 'Créer un salon' : 'Create Room'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSkyjo('join')}
              data-testid="hub-join-room"
              className="min-h-[46px] px-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-transform"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>{lang === 'fr' ? 'Rejoindre' : 'Join Room'}</span>
            </button>
          </div>

          {incomingPing && (
            <button
              type="button"
              onClick={() => onReopenSavedRoom(incomingPing.room)}
              data-testid="hub-incoming-ping"
              className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-500/20 border-2 border-emerald-400 text-emerald-300 text-xs font-extrabold flex items-center justify-center gap-2 shadow-md"
            >
              <BellRing className="w-4 h-4 animate-bounce shrink-0" />
              <span className="truncate">
                {lang === 'fr'
                  ? `${incomingPing.ping.senderName} vous invite dans ${incomingPing.room.roomName || incomingPing.room.roomCode} !`
                  : `${incomingPing.ping.senderName} invited you to ${incomingPing.room.roomName || incomingPing.room.roomCode}!`}
              </span>
            </button>
          )}

          {savedRooms.length > 0 && !incomingPing && (
            <button
              type="button"
              onClick={() => onSelectSkyjo('join')}
              data-testid="hub-saved-rooms-link"
              className="w-full min-h-[38px] px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                {lang === 'fr'
                  ? `Voir mes salons enregistrés (${savedRooms.length})`
                  : `View Saved Rooms (${savedRooms.length})`}
              </span>
            </button>
          )}
        </div>

        {/* 3-Game Arcade Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Card 1: Skyjojo */}
          <div className="rounded-2xl bg-slate-900/90 border-2 border-emerald-400/60 p-4 flex flex-col gap-3 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
                <Users className="w-5 h-5 text-emerald-300" />
              </div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase">
                {lang === 'fr' ? 'En ligne P2P' : 'Online P2P'}
              </span>
            </div>
            <div className="space-y-1 flex-1">
              <h2 className="text-base font-black text-white">Skyjojo</h2>
              <p className="text-[11px] text-slate-300 leading-snug">
                {lang === 'fr'
                  ? 'Grille 4×3, colonnes annulées, cartes spéciales, chat & vocal chiffrés.'
                  : '4×3 grid, column clears, special cards, encrypted chat & voice.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectSkyjo('create')}
              data-testid="hub-play-skyjo"
              className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-transform"
            >
              <Play className="w-4 h-4 fill-current" />
              {lang === 'fr' ? 'Jouer à Skyjojo' : 'Play Skyjojo'}
            </button>
          </div>

          {/* Card 2: Flip 7 */}
          <div className="rounded-2xl bg-slate-900/90 border-2 border-amber-400/60 p-4 flex flex-col gap-3 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center">
                <Flame className="w-5 h-5 text-amber-300" />
              </div>
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-black uppercase">
                {lang === 'fr' ? 'Stop ou Encore' : 'Press Your Luck'}
              </span>
            </div>
            <div className="space-y-1 flex-1">
              <h2 className="text-base font-black text-white">Flip 7</h2>
              <p className="text-[11px] text-slate-300 leading-snug">
                {lang === 'fr'
                  ? '102 cartes avec Magie (Wild, Oracle, Lucky +5, Swap). Premier à 200 pts !'
                  : '102 cards with Magic (Wild, Oracle, Lucky +5, Swap). First to 200 pts!'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartFlip7([resolvedName], true, 3)}
              data-testid="hub-play-flip7"
              className="w-full min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-transform"
            >
              <Sparkles className="w-4 h-4" />
              {lang === 'fr' ? 'Jouer à Flip 7' : 'Play Flip 7'}
            </button>
          </div>

          {/* Card 3: Rami */}
          <div className="rounded-2xl bg-slate-900/90 border-2 border-indigo-400/70 p-4 flex flex-col gap-3 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/50 flex items-center justify-center">
                <Spade className="w-5 h-5 text-indigo-300" />
              </div>
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase">
                {lang === 'fr' ? 'Nouveau' : 'New'}
              </span>
            </div>
            <div className="space-y-1 flex-1">
              <h2 className="text-base font-black text-white">Rami</h2>
              <p className="text-[11px] text-slate-300 leading-snug">
                {lang === 'fr'
                  ? 'Règle stricte : Tierce Franche sans Joker obligatoire pour ouvrir.'
                  : 'Strict rule: pure run (no Joker) required to open.'}
              </p>
              <div className="flex items-center gap-1 pt-1">
                {([51, 30] as const).map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    onClick={() => setRamiThreshold(pts)}
                    className={`flex-1 min-h-[28px] rounded-lg text-[10px] font-black border ${
                      ramiThreshold === pts
                        ? 'bg-indigo-500 text-white border-indigo-300'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {pts} pts
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setRamiVsBots((v) => !v)}
                  className="px-2 min-h-[28px] rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-black text-slate-200"
                >
                  {ramiVsBots ? 'Bots' : '2P'}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onStartRami(
                  ramiVsBots
                    ? [resolvedName]
                    : [resolvedName, lang === 'fr' ? 'Joueur 2' : 'Player 2'],
                  ramiVsBots,
                  2,
                  { openingThreshold: ramiThreshold, targetScore: 200 },
                )
              }
              data-testid="hub-play-rami"
              className="w-full min-h-[46px] rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-transform"
            >
              <Spade className="w-4 h-4" />
              {lang === 'fr' ? 'Jouer au Rami' : 'Play Rami'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
