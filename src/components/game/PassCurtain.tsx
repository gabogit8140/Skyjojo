import { useI18n } from '../../i18n/LanguageContext';
import { BrandMark } from '../common/BrandMark';

interface PassCurtainProps {
  playerName: string;
  onDismiss: () => void;
}

export function PassCurtain({ playerName, onDismiss }: PassCurtainProps) {
  const { t } = useI18n();

  return (
    <div
      data-testid="pass-curtain"
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/95 backdrop-blur-md p-6 text-center gap-4"
    >
      <BrandMark size="md" />
      <div className="space-y-1">
        <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
          {t.game.passDeviceTo}
        </div>
        <div className="text-3xl font-black text-white">{playerName}</div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        data-testid="btn-ready-turn"
        className="min-h-[48px] px-8 rounded-2xl bg-emerald-500 text-slate-950 font-extrabold text-sm shadow-lg"
      >
        {playerName} — {t.game.showMyCards}
      </button>
    </div>
  );
}
