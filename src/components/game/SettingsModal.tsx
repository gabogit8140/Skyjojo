import { BookOpen, Lightbulb, LogOut, Settings, Volume2, VolumeX, X } from 'lucide-react';
import { useState } from 'react';
import { isSoundEnabled, playCardFlip, setSoundEnabled } from '../../audio/soundEffects';
import { useI18n } from '../../i18n/LanguageContext';
import { LanguageToggle } from '../common/LanguageToggle';
import { InlineRoomNameEditor } from '../common/InlineRoomNameEditor';
import { ThemeToggle } from '../common/ThemeToggle';

interface SettingsModalProps {
  open: boolean;
  roomName: string;
  onRenameRoom: (newName: string) => void;
  helperEnabled: boolean;
  onToggleHelper: () => void;
  onOpenRules: () => void;
  onLeave: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  roomName,
  onRenameRoom,
  helperEnabled,
  onToggleHelper,
  onOpenRules,
  onLeave,
  onClose,
}: SettingsModalProps) {
  const { lang, t } = useI18n();
  const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled);
  if (!open) return null;

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) playCardFlip();
  };

  const labels =
    lang === 'fr'
      ? {
          title: 'Paramètres',
          theme: 'Apparence (Sombre / Clair)',
          language: 'Langue',
          sound: 'Effets sonores',
          tips: 'Conseils en direct',
          rules: 'Règles & Aide de jeu',
          leave: 'Quitter la partie',
        }
      : {
          title: 'Settings',
          theme: 'Appearance (Dark / Light)',
          language: 'Language',
          sound: 'Sound Effects',
          tips: 'Live Helper Tips',
          rules: 'Rules & Helper Guide',
          leave: 'Leave Match',
        };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4"
      style={{
        paddingTop: 'calc(var(--sat) + 12px)',
        paddingBottom: 'calc(var(--sab) + 12px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={labels.title}
      data-testid="settings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-zoom w-full max-w-sm rounded-3xl bg-slate-900/95 border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-extrabold text-white">{labels.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.game.close}
            data-testid="btn-close-settings"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          {/* Room Name (Rename anytime during the game!) */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-950/70 border border-white/10">
            <span className="text-xs font-bold text-slate-200 shrink-0">
              {lang === 'fr' ? 'Nom du salon' : 'Room Name'}
            </span>
            <InlineRoomNameEditor
              roomName={roomName}
              onRename={onRenameRoom}
              testId="settings-room-name"
              compact
            />
          </div>

          {/* Appearance */}
          <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-slate-950/70 border border-white/10">
            <span className="text-xs font-bold text-slate-200">{labels.theme}</span>
            <ThemeToggle />
          </div>

          {/* Language */}
          <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-slate-950/70 border border-white/10">
            <span className="text-xs font-bold text-slate-200">{labels.language}</span>
            <LanguageToggle />
          </div>

          {/* Sound Effects */}
          <button
            type="button"
            onClick={toggleSound}
            data-testid="btn-toggle-sound"
            className="w-full min-h-[48px] flex items-center justify-between px-3 py-2 rounded-2xl bg-slate-950/70 border border-white/10 hover:border-emerald-400/50 transition-colors"
          >
            <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
              {soundOn ? (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              {labels.sound}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                soundOn ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {soundOn ? (lang === 'fr' ? 'ACTIF' : 'ON') : lang === 'fr' ? 'INACTIF' : 'OFF'}
            </span>
          </button>

          {/* Live Helper Tips */}
          <button
            type="button"
            onClick={onToggleHelper}
            data-testid="btn-toggle-helper"
            className="w-full min-h-[48px] flex items-center justify-between px-3 py-2 rounded-2xl bg-slate-950/70 border border-white/10 hover:border-amber-400/50 transition-colors"
          >
            <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
              <Lightbulb
                className={`w-4 h-4 ${helperEnabled ? 'text-amber-400' : 'text-slate-400'}`}
              />
              {labels.tips}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                helperEnabled
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {helperEnabled ? (lang === 'fr' ? 'ACTIF' : 'ON') : lang === 'fr' ? 'INACTIF' : 'OFF'}
            </span>
          </button>

          {/* Rules & Helper Guide */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenRules();
            }}
            data-testid="btn-open-rules"
            className="w-full min-h-[48px] flex items-center justify-between px-3 py-2 rounded-2xl bg-slate-950/70 border border-white/10 hover:border-emerald-400/50 text-xs font-bold text-slate-200 transition-colors"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-400" />
              {labels.rules}
            </span>
          </button>

          {/* Leave Match */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onLeave();
            }}
            data-testid="btn-leave-game"
            className="w-full min-h-[48px] flex items-center justify-center gap-2 px-3 py-2 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-xs font-extrabold text-rose-300 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            {labels.leave}
          </button>
        </div>
      </div>
    </div>
  );
}
