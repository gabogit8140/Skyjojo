import { Download, Share, X } from 'lucide-react';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { useI18n } from '../../i18n/LanguageContext';

/**
 * Smart PWA Install Banner:
 * - Hidden completely when Skyjojo is already installed (standalone mode)
 * - Shows a 1-click Install button on Chrome / Edge / Android
 * - Shows a crisp 2-tap Safari guide (Share -> Add to Home Screen) on iPhone & iPad
 */
export function InstallBanner() {
  const { t } = useI18n();
  const {
    isInstalled,
    canOneClickInstall,
    showIosGuide,
    dismissed,
    triggerInstall,
    dismiss,
  } = useInstallPrompt();

  if (isInstalled || dismissed || (!canOneClickInstall && !showIosGuide)) {
    return null;
  }

  return (
    <div
      data-testid="install-banner"
      className="w-full rounded-2xl bg-emerald-500/12 border border-emerald-400/35 px-3 py-2.5 flex items-center justify-between gap-2.5 shadow-lg"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
          {canOneClickInstall ? (
            <Download className="w-4 h-4" />
          ) : (
            <Share className="w-4 h-4" />
          )}
        </div>
        <div className="min-w-0 text-left">
          <div className="text-xs font-extrabold text-white truncate">
            {t.install.title}
          </div>
          <div className="text-[11px] text-slate-300 leading-snug">
            {canOneClickInstall ? t.install.oneClickDesc : t.install.iosSteps}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {canOneClickInstall && (
          <button
            type="button"
            onClick={() => void triggerInstall()}
            data-testid="btn-install-pwa"
            className="min-h-[38px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold"
          >
            {t.install.installBtn}
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label={t.game.close}
          className="min-w-[36px] min-h-[36px] rounded-xl bg-white/8 hover:bg-white/15 flex items-center justify-center text-slate-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
