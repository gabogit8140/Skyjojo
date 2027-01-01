import { BookOpen, Bot, Check, ClipboardPaste, Copy, Lock, Pencil, Play, QrCode, RotateCcw, ShieldCheck, Smartphone, Sparkles, Trash2, Users, Wifi, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DisplayNameSchema,
  PassphraseSchema,
  RoomCodeSchema,
  RoomNameSchema,
} from '../../engine/schemas';
import { BLITZ_RULES, DEFAULT_RULES, type RuleConfig } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';
import { parseAnyInviteInput, type InvitePayload } from '../../network/invite';
import type { RoomWakePing } from '../../network/roomPing';
import type { SavedMatch } from '../../storage/savedGame';
import type { SavedRoom } from '../../storage/savedRooms';
import { BrandMark } from '../common/BrandMark';
import { InstallBanner } from '../common/InstallBanner';
import { LanguageToggle } from '../common/LanguageToggle';
import { ThemeToggle } from '../common/ThemeToggle';
import { RulesModal } from '../game/RulesModal';
import { QrScannerModal } from './QrScannerModal';
import { SavedRoomsPanel } from './SavedRoomsPanel';

interface HomeScreenProps {
  initialInvite: InvitePayload | null;
  initialTab?: 'create' | 'join' | 'local';
  savedMatch: SavedMatch | null;
  savedRooms: SavedRoom[];
  incomingPing: { ping: RoomWakePing; room: SavedRoom } | null;
  onCreateOnline: (hostName: string, rules: RuleConfig, roomName?: string) => void;
  onJoinOnline: (
    guestName: string,
    roomCode: string,
    passphrase: string,
    roomName?: string,
  ) => void;
  onStartLocal: (playerNames: string[], rules: RuleConfig) => void;
  onStartSoloBots: (playerName: string, botCount: number, rules: RuleConfig) => void;
  onStartFlip7: (playerNames: string[], vsBots: boolean, botCount: number) => void;
  onResumeSaved: () => void;
  onDeleteSaved: () => void;
  onReopenSavedRoom: (room: SavedRoom, customName?: string) => void;
  onRenameSavedRoom: (roomCode: string, newName: string) => void;
  onDeleteSavedRoom: (roomCode: string) => void;
  onNotifyRoom: (
    roomCode: string,
    passphrase: string,
    senderName?: string,
    roomName?: string,
  ) => Promise<void>;
  onDismissPing: () => void;
}

type HomeTab = 'create' | 'join' | 'local';

export function HomeScreen({
  initialInvite,
  initialTab,
  savedMatch,
  savedRooms,
  incomingPing,
  onCreateOnline,
  onJoinOnline,
  onStartLocal,
  onStartSoloBots,
  onStartFlip7,
  onResumeSaved,
  onDeleteSaved,
  onReopenSavedRoom,
  onRenameSavedRoom,
  onDeleteSavedRoom,
  onNotifyRoom,
  onDismissPing,
}: HomeScreenProps) {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<HomeTab>(initialInvite ? 'join' : (initialTab ?? 'create'));

  useEffect(() => {
    if (initialTab && !initialInvite) {
      setTab(initialTab);
    }
  }, [initialInvite, initialTab]);
  const [name, setName] = useState<string>(() => {
    const inviteCode = initialInvite?.roomCode.trim().toUpperCase();
    const matchedRoom = inviteCode
      ? savedRooms.find((r) => r.roomCode === inviteCode)
      : undefined;
    if (matchedRoom?.selfName) return matchedRoom.selfName;
    if (savedRooms[0]?.selfName) return savedRooms[0].selfName;
    try {
      return localStorage.getItem('skyjojo-hub-name') ?? '';
    } catch {
      return '';
    }
  });
  const [roomName, setRoomName] = useState<string>(initialInvite?.roomName ?? '');
  const [roomCode, setRoomCode] = useState<string>(initialInvite?.roomCode ?? '');
  const [passphrase, setPassphrase] = useState<string>(initialInvite?.passphrase ?? '');
  const [handoffCopied, setHandoffCopied] = useState<boolean>(false);
  const [showManualCreds, setShowManualCreds] = useState<boolean>(() => !initialInvite);
  const guestNameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!initialInvite) return;
    setTab('join');
    setRoomCode(initialInvite.roomCode);
    setPassphrase(initialInvite.passphrase);
    if (initialInvite.roomName) setRoomName(initialInvite.roomName);
    const matched = savedRooms.find(
      (r) => r.roomCode === initialInvite.roomCode.trim().toUpperCase(),
    );
    const rememberedName = matched?.selfName || name.trim();
    if (matched?.selfName && !name.trim()) {
      setName(matched.selfName);
    }
    setShowManualCreds(false);
    setFormError(null);
    setQrScannedBanner(
      rememberedName
        ? lang === 'fr'
          ? `Salon prêt (${initialInvite.roomName || initialInvite.roomCode}) — reconnectez-vous en tant que ${rememberedName} !`
          : `Room ready (${initialInvite.roomName || initialInvite.roomCode}) — reconnect as ${rememberedName}!`
        : lang === 'fr'
          ? `Invitation prête : ${initialInvite.roomName ? `« ${initialInvite.roomName} » (${initialInvite.roomCode})` : initialInvite.roomCode}. Entrez votre pseudo pour rejoindre !`
          : `Invite ready: ${initialInvite.roomName ? `"${initialInvite.roomName}" (${initialInvite.roomCode})` : initialInvite.roomCode}. Enter your display name to join!`,
    );
    if (!rememberedName) {
      window.setTimeout(() => guestNameInputRef.current?.focus(), 60);
    }
  }, [initialInvite, lang, savedRooms]);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone));

  const handleCopyForPwa = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setHandoffCopied(true);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handlePasteInviteFromClipboard = async () => {
    setFormError(null);
    try {
      const clipText = await navigator.clipboard.readText();
      const parsed = parseAnyInviteInput(clipText);
      if (!parsed) {
        setFormError(
          lang === 'fr'
            ? 'Aucun lien d’invitation Skyjojo trouvé dans le presse-papiers.'
            : 'No Skyjojo invite link found in clipboard.',
        );
        return;
      }
      setRoomCode(parsed.roomCode);
      setPassphrase(parsed.passphrase);
      if (parsed.roomName) setRoomName(parsed.roomName);
      setTab('join');
      const validName = DisplayNameSchema.safeParse(name);
      if (validName.success) {
        onJoinOnline(validName.data, parsed.roomCode, parsed.passphrase, parsed.roomName);
      } else {
        setQrScannedBanner(
          lang === 'fr'
            ? `Invitation collée (${parsed.roomName || parsed.roomCode}) ! Entrez votre pseudo pour rejoindre.`
            : `Invite pasted (${parsed.roomName || parsed.roomCode})! Enter your display name to join.`,
        );
      }
    } catch {
      setFormError(
        lang === 'fr'
          ? 'Autorisez le collage ou collez le lien directement dans le champ Code.'
          : 'Allow paste permission or paste the link directly into the Room Code field.',
      );
    }
  };
  const [localNames, setLocalNames] = useState<string[]>(['Player 1', 'Player 2']);
  const [vsBots, setVsBots] = useState<boolean>(false);
  const [botCount, setBotCount] = useState<number>(2);
  const [localBlitz, setLocalBlitz] = useState<boolean>(false);
  const [localSpecialCards, setLocalSpecialCards] = useState<boolean>(true);
  const [localRowClear, setLocalRowClear] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [qrScannedBanner, setQrScannedBanner] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const handleRoomCodeChange = (raw: string) => {
    const parsedInvite = parseAnyInviteInput(raw);
    if (parsedInvite) {
      setRoomCode(parsedInvite.roomCode);
      setPassphrase(parsedInvite.passphrase);
      if (parsedInvite.roomName) setRoomName(parsedInvite.roomName);
      setShowManualCreds(false);
      setFormError(null);
      setQrScannedBanner(
        lang === 'fr'
          ? `Salon ${parsedInvite.roomName || parsedInvite.roomCode} détecté !`
          : `Room ${parsedInvite.roomName || parsedInvite.roomCode} detected!`,
      );
      return;
    }
    setRoomCode(raw.toUpperCase());
  };

  const handlePassphraseChange = (raw: string) => {
    const parsedInvite = parseAnyInviteInput(raw);
    if (parsedInvite) {
      setRoomCode(parsedInvite.roomCode);
      setPassphrase(parsedInvite.passphrase);
      if (parsedInvite.roomName) setRoomName(parsedInvite.roomName);
      setShowManualCreds(false);
      setFormError(null);
      setQrScannedBanner(
        lang === 'fr'
          ? `Salon ${parsedInvite.roomName || parsedInvite.roomCode} détecté !`
          : `Room ${parsedInvite.roomName || parsedInvite.roomCode} detected!`,
      );
      return;
    }
    setPassphrase(raw);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = DisplayNameSchema.safeParse(name);
    if (!parsed.success) {
      setFormError(t.home.invalidName);
      return;
    }
    setFormError(null);
    const fallbackRoomName =
      lang === 'fr' ? `Salon de ${parsed.data}` : `${parsed.data}'s Room`;
    const validRoomName = RoomNameSchema.safeParse(roomName);
    const chosenRoomName = validRoomName.success ? validRoomName.data : fallbackRoomName;
    const rules: RuleConfig = localBlitz
      ? { ...BLITZ_RULES, specialCards: localSpecialCards, rowClear: localRowClear }
      : { ...DEFAULT_RULES, specialCards: localSpecialCards, rowClear: localRowClear };
    onCreateOnline(parsed.data, rules, chosenRoomName);
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const n = DisplayNameSchema.safeParse(name);
    if (!n.success) {
      setFormError(t.home.invalidName);
      return;
    }
    const c = RoomCodeSchema.safeParse(roomCode);
    if (!c.success) {
      setFormError(t.home.invalidCode);
      return;
    }
    const p = PassphraseSchema.safeParse(passphrase);
    if (!p.success) {
      setFormError(t.home.invalidPassphrase);
      return;
    }
    setFormError(null);
    onJoinOnline(n.data, c.data, p.data, roomName.trim() || undefined);
  };

  const handleLocal = (e: React.FormEvent) => {
    e.preventDefault();
    const rules: RuleConfig = localBlitz
      ? { ...BLITZ_RULES, specialCards: localSpecialCards, rowClear: localRowClear }
      : { ...DEFAULT_RULES, specialCards: localSpecialCards, rowClear: localRowClear };
    const defaultPlayerLabel = lang === 'fr' ? 'Joueur' : 'Player';
    if (vsBots) {
      const parsed = DisplayNameSchema.safeParse(name || `${defaultPlayerLabel} 1`);
      onStartSoloBots(parsed.success ? parsed.data : `${defaultPlayerLabel} 1`, botCount, rules);
      return;
    }
    const cleaned = localNames.map((n, i) => {
      const parsed = DisplayNameSchema.safeParse(n);
      return parsed.success ? parsed.data : `${defaultPlayerLabel} ${i + 1}`;
    });
    onStartLocal(cleaned, rules);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center px-4 py-2 overflow-y-auto">
      <div className="w-full max-w-md my-auto iphone-landscape-home flex flex-col gap-3">
        {/* Brand + Utility Controls */}
        <div className="iphone-landscape-home-col flex flex-col items-center text-center gap-2.5">
          <div className="flex items-center justify-between w-full gap-2">
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              data-testid="btn-home-rules"
              className="min-h-[40px] px-3 rounded-xl bg-slate-900/90 border border-slate-700 hover:border-emerald-400/60 text-xs font-bold text-slate-200 flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4 text-emerald-400" />
              {t.home.openRulesBtn}
            </button>
            <div className="flex items-center gap-1.5">
              <ThemeToggle />
              <LanguageToggle />
            </div>
          </div>
          <BrandMark size="lg" showSubtitle />
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t.securityBadge}</span>
          </div>

          {/* iOS Safari -> Installed Home Screen PWA 1-Tap Handoff Card */}
          {initialInvite && !isStandalone && (
            <div
              data-testid="pwa-handoff-banner"
              className="w-full rounded-2xl bg-indigo-500/12 border-2 border-indigo-400/60 p-3 text-left space-y-2 shadow-lg iphone-landscape-hide"
            >
              <div className="text-xs font-extrabold text-indigo-200 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'fr'
                    ? 'App Skyjojo déjà installée sur votre écran d’accueil ?'
                    : 'Already have Skyjojo on your Home Screen?'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                {handoffCopied
                  ? lang === 'fr'
                    ? '✅ Invitation copiée ! Ouvrez l’app Skyjojo sur votre écran d’accueil et touchez « Coller l’invitation ».'
                    : '✅ Invite copied! Open the Skyjojo icon on your Home Screen and tap "Paste Invite".'
                  : lang === 'fr'
                    ? 'iOS ouvre les liens dans Safari : copiez en 1 clic puis ouvrez votre icône Skyjojo pour jouer dans l’app !'
                    : 'iOS opens links in Safari first — tap below to copy, then open your Skyjojo app icon!'}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyForPwa()}
                data-testid="btn-copy-for-pwa"
                className="w-full min-h-[38px] rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                {handoffCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>
                  {handoffCopied
                    ? lang === 'fr'
                      ? 'Copié ! Ouvrez maintenant votre icône Skyjojo'
                      : 'Copied! Now open your Skyjojo app icon'
                    : lang === 'fr'
                      ? 'Copier pour ouvrir dans l’app Skyjojo'
                      : 'Copy to Open in Skyjojo App'}
                </span>
              </button>
            </div>
          )}

          <InstallBanner />

          <SavedRoomsPanel
            savedRooms={savedRooms}
            incomingPing={incomingPing}
            currentDisplayName={name}
            onReopenRoom={(room) => onReopenSavedRoom(room, name)}
            onRenameRoom={onRenameSavedRoom}
            onDeleteRoom={onDeleteSavedRoom}
            onNotifyRoom={onNotifyRoom}
            onDismissPing={onDismissPing}
          />

          {savedMatch && (
            <div
              data-testid="resume-match-card"
              className="w-full rounded-2xl bg-slate-900/90 border border-amber-400/45 p-3 text-left space-y-2 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t.home.resumeTitle}
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                  {savedMatch.mode === 'online-host'
                    ? `${t.home.savedOnlineTag} · ${savedMatch.roomCode}`
                    : t.home.savedLocalTag}{' '}
                  · {t.game.roundShort}
                  {savedMatch.gameState.roundNumber}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {savedMatch.gameState.players.map((p) => (
                  <span
                    key={p.id}
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-slate-950/80 border border-slate-800 text-slate-200"
                  >
                    {p.name}: <strong className="text-amber-300">{p.totalScore}</strong>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onResumeSaved}
                  data-testid="btn-resume-saved"
                  className="flex-1 min-h-[40px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {t.home.resumeBtn}
                </button>
                <button
                  type="button"
                  onClick={onDeleteSaved}
                  data-testid="btn-delete-saved"
                  aria-label={t.home.deleteSaveBtn}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mode Switcher + Form Card */}
        <div className="iphone-landscape-home-col space-y-2.5 w-full">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-900/90 border border-slate-800">
            {(
              [
                { id: 'create', label: t.tabs.create, icon: Wifi },
                { id: 'join', label: t.tabs.join, icon: Lock },
                { id: 'local', label: t.tabs.local, icon: Users },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setFormError(null);
                }}
                data-testid={`tab-${id}`}
                className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  tab === id
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
                    : 'text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-slate-900/85 border border-slate-800 p-3.5 sm:p-5 shadow-2xl">
            {tab === 'create' && (
              <form onSubmit={handleCreate} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {t.home.displayName}
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t.home.hostPlaceholder}
                      maxLength={20}
                      autoComplete="nickname"
                      data-testid="input-host-name"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      {lang === 'fr' ? 'Nom du salon (pour le retrouver)' : 'Room Name (to recall later)'}
                    </label>
                    <input
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder={lang === 'fr' ? 'ex. Famille, Vendredi...' : 'e.g. Family, Friday Crew'}
                      maxLength={32}
                      data-testid="input-room-name"
                      className="w-full min-h-[42px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                {/* Classic vs Magic Cards explicit 2-button selector */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/80 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setLocalSpecialCards(false)}
                    data-testid="btn-deck-classic-online"
                    className={`min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      !localSpecialCards
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    {lang === 'fr' ? 'Mode Classique' : 'Classic Mode'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocalSpecialCards(true)}
                    data-testid="btn-deck-magic-online"
                    className={`min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      localSpecialCards
                        ? 'bg-violet-500 text-white shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {lang === 'fr' ? 'Cartes Magiques' : 'Magic Cards'}
                  </button>
                </div>

                {/* 4-Card Row Clear Option (always proposed) */}
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer min-h-[44px]">
                  <span className="text-xs font-bold text-slate-200">
                    {t.lobby.rowClearLabel}
                  </span>
                  <input
                    type="checkbox"
                    checked={localRowClear}
                    onChange={(e) => setLocalRowClear(e.target.checked)}
                    data-testid="toggle-online-row-clear"
                    className="w-5 h-5 accent-emerald-500"
                  />
                </label>

                <p className="text-[11px] text-slate-400 leading-relaxed iphone-landscape-hide">{t.home.hostDesc}</p>
                {qrScannedBanner && (
                  <p
                    data-testid="qr-scanned-banner"
                    className="text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/40 rounded-xl px-3 py-2 text-center"
                  >
                    {qrScannedBanner}
                  </p>
                )}
                {formError && <p className="text-xs font-semibold text-rose-400">{formError}</p>}
                <button
                  type="submit"
                  data-testid="btn-create-room"
                  className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {t.home.createRoomBtn}
                </button>
              </form>
            )}

            {tab === 'join' && (
              <form onSubmit={handleJoin} className="space-y-3">
                {/* Quick Invite Actions visible immediately at the top on mobile */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    data-testid="btn-scan-qr"
                    className="min-h-[44px] px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/55 text-emerald-300 font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <QrCode className="w-4 h-4 shrink-0" />
                    <span className="truncate">{lang === 'fr' ? 'Scanner QR' : 'Scan QR'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePasteInviteFromClipboard()}
                    data-testid="btn-paste-invite"
                    className="min-h-[44px] px-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/55 text-indigo-300 font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ClipboardPaste className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {lang === 'fr' ? 'Coller le lien' : 'Paste Link'}
                    </span>
                  </button>
                </div>

                {qrScannedBanner && (
                  <p
                    data-testid="qr-scanned-banner"
                    className="text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/45 rounded-xl px-3 py-2 text-center"
                  >
                    {qrScannedBanner}
                  </p>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {t.home.displayName}
                  </label>
                  <input
                    ref={guestNameInputRef}
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={t.home.guestPlaceholder}
                    maxLength={20}
                    autoComplete="nickname"
                    enterKeyHint={roomCode && passphrase ? 'go' : 'next'}
                    data-testid="input-guest-name"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-emerald-400"
                  />
                </div>

                {/* Compact summary when code+key are already prefilled (link/QR/paste), expandable to edit */}
                {!showManualCreds && roomCode && passphrase ? (
                  <div
                    data-testid="prefilled-invite-summary"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/85 border border-emerald-400/45"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          {roomName || `${lang === 'fr' ? 'Salon' : 'Room'} ${roomCode}`}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 truncate">
                          {roomCode} · {passphrase}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowManualCreds(true)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 flex items-center gap-1 shrink-0"
                    >
                      <Pencil className="w-3 h-3" />
                      {lang === 'fr' ? 'Modifier' : 'Edit'}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        {t.home.roomCode}
                      </label>
                      <input
                        type="text"
                        value={roomCode}
                        onChange={(e) => handleRoomCodeChange(e.target.value)}
                        placeholder="ABC123"
                        maxLength={240}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        enterKeyHint="next"
                        data-testid="input-room-code"
                        className="w-full min-h-[46px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono uppercase tracking-wider text-base sm:text-sm focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        {t.home.passphrase}
                      </label>
                      <input
                        type="text"
                        value={passphrase}
                        onChange={(e) => handlePassphraseChange(e.target.value)}
                        placeholder="coral-fox-42"
                        maxLength={240}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="go"
                        data-testid="input-passphrase"
                        className="w-full min-h-[46px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-base sm:text-sm focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>
                )}

                {formError && (
                  <p
                    role="alert"
                    className="text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-400/40 rounded-xl px-3 py-2 text-center"
                  >
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  data-testid="btn-join-room"
                  className="w-full min-h-[50px] rounded-xl bg-gradient-to-r from-indigo-500 to-emerald-500 hover:from-indigo-400 hover:to-emerald-400 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform"
                >
                  <Lock className="w-4 h-4" />
                  {roomName
                    ? `${t.home.joinRoomBtn} · ${roomName}`
                    : t.home.joinRoomBtn}
                </button>
              </form>
            )}

            {tab === 'local' && (
              <form onSubmit={handleLocal} className="space-y-3">
                {/* Toggle between Pass-and-Play and Solo vs. Local AI Bots */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/80 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setVsBots(false)}
                    className={`min-h-[36px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                      !vsBots ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    {lang === 'fr' ? 'Passer l’écran' : 'Pass & Play'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVsBots(true)}
                    data-testid="btn-mode-bots"
                    className={`min-h-[36px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                      vsBots ? 'bg-indigo-500 text-white' : 'text-slate-300'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5" />
                    {lang === 'fr' ? 'Solo vs Bots' : 'Solo vs Bots'}
                  </button>
                </div>

                {vsBots ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t.home.hostPlaceholder}
                      maxLength={20}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-xs font-semibold focus:outline-none focus:border-emerald-400"
                    />
                    <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
                      <span className="text-xs font-bold text-slate-300">
                        {lang === 'fr' ? 'Nombre de Bots' : 'AI Bots'} ({botCount})
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={botCount <= 1}
                          onClick={() => setBotCount((c) => Math.max(1, c - 1))}
                          className="min-w-[40px] min-h-[36px] rounded-lg bg-slate-800 text-slate-200 font-bold text-xs disabled:opacity-40"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          disabled={botCount >= 5}
                          onClick={() => setBotCount((c) => Math.min(5, c + 1))}
                          className="min-w-[40px] min-h-[36px] rounded-lg bg-slate-800 text-slate-200 font-bold text-xs disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300">
                        {t.home.playersCount} ({localNames.length})
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={localNames.length <= 2}
                          onClick={() => setLocalNames((prev) => prev.slice(0, -1))}
                          className="min-w-[44px] min-h-[36px] rounded-lg bg-slate-800 text-slate-200 font-bold text-xs disabled:opacity-40"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          disabled={localNames.length >= 8}
                          onClick={() =>
                            setLocalNames((prev) => [
                              ...prev,
                              `${lang === 'fr' ? 'Joueur' : 'Player'} ${prev.length + 1}`,
                            ])
                          }
                          className="min-w-[44px] min-h-[36px] rounded-lg bg-slate-800 text-slate-200 font-bold text-xs disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {localNames.map((pName, idx) => (
                        <input
                          key={idx}
                          type="text"
                          value={pName}
                          onChange={(e) =>
                            setLocalNames((prev) =>
                              prev.map((v, i) => (i === idx ? e.target.value : v)),
                            )
                          }
                          maxLength={20}
                          className="min-h-[44px] px-3 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-emerald-400"
                        />
                      ))}
                    </div>
                  </>
                )}
                <div className="grid grid-cols-1 gap-1.5">
                  {/* Classic vs Magic Cards explicit 2-button selector */}
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/80 border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setLocalSpecialCards(false)}
                      data-testid="btn-deck-classic-local"
                      className={`min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        !localSpecialCards
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800/70'
                      }`}
                    >
                      {lang === 'fr' ? 'Mode Classique' : 'Classic Mode'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocalSpecialCards(true)}
                      data-testid="btn-deck-magic-local"
                      className={`min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        localSpecialCards
                          ? 'bg-violet-500 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800/70'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {lang === 'fr' ? 'Cartes Magiques' : 'Magic Cards'}
                    </button>
                  </div>
                  {/* 4-Card Row Clear Option (always proposed) */}
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer min-h-[44px]">
                    <span className="text-xs font-bold text-slate-200">
                      {t.lobby.rowClearLabel}
                    </span>
                    <input
                      type="checkbox"
                      checked={localRowClear}
                      onChange={(e) => setLocalRowClear(e.target.checked)}
                      data-testid="toggle-local-row-clear"
                      className="w-5 h-5 accent-emerald-500"
                    />
                  </label>
                  <label className="flex items-center justify-between p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 cursor-pointer min-h-[44px]">
                    <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400 fill-current" />
                      {lang === 'fr'
                        ? 'Mode Blitz (4 cartes, 15s, 50 pts)'
                        : 'Blitz Mode (4-Card Start, 15s, 50 pts)'}
                    </span>
                    <input
                      type="checkbox"
                      checked={localBlitz}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setLocalBlitz(checked);
                        if (checked) setLocalRowClear(true);
                      }}
                      data-testid="toggle-local-blitz"
                      className="w-5 h-5 accent-amber-400"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  data-testid="btn-start-local"
                  className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {vsBots
                    ? lang === 'fr'
                      ? `Jouer vs ${botCount} Bot${botCount > 1 ? 's' : ''}`
                      : `Play vs ${botCount} Bot${botCount > 1 ? 's' : ''}`
                    : t.home.startLocalBtn}
                </button>
                <button
                  type="button"
                  data-testid="btn-start-flip7-local"
                  onClick={() => {
                    const defaultLabel = lang === 'fr' ? 'Joueur' : 'Player';
                    if (vsBots) {
                      onStartFlip7([name.trim() || `${defaultLabel} 1`], true, botCount);
                    } else {
                      onStartFlip7(
                        localNames.map((n, i) => n.trim() || `${defaultLabel} ${i + 1}`),
                        false,
                        0,
                      );
                    }
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md"
                >
                  <Sparkles className="w-4 h-4" />
                  {lang === 'fr' ? 'Jouer à Flip 7' : 'Play Flip 7'}
                </button>
              </form>
            )}
          </div>
          <button
            type="button"
            data-testid="btn-quick-flip7"
            onClick={() => {
              const defaultLabel = lang === 'fr' ? 'Joueur' : 'Player';
              onStartFlip7([name.trim() || `${defaultLabel} 1`], true, 3);
            }}
            className="w-full min-h-[46px] rounded-2xl bg-slate-900/90 hover:bg-slate-800 border-2 border-amber-400/75 text-amber-300 font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition-all"
          >
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {lang === 'fr'
                ? 'Nouveau : Flip 7 (Stop ou Encore · 200 pts)'
                : 'New Game: Flip 7 (Press-Your-Luck · 200 pts)'}
            </span>
          </button>
        </div>
      </div>

      <RulesModal open={rulesOpen} rules={DEFAULT_RULES} onClose={() => setRulesOpen(false)} />
      <QrScannerModal
        open={scannerOpen}
        onScanned={(code, pass) => {
          setRoomCode(code);
          setPassphrase(pass);
          setShowManualCreds(false);
          setScannerOpen(false);
          setFormError(null);
          const parsedName = DisplayNameSchema.safeParse(name);
          if (parsedName.success) {
            onJoinOnline(parsedName.data, code, pass);
          } else {
            setQrScannedBanner(
              lang === 'fr'
                ? `QR scanné (${code}) ! Entrez votre pseudo ci-dessus pour rejoindre.`
                : `QR scanned (${code})! Enter your display name above to join.`,
            );
            window.setTimeout(() => guestNameInputRef.current?.focus(), 60);
          }
        }}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
