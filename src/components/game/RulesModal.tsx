import { ArrowLeftRight, Eye, Lightbulb, Shield, Sparkles, X } from 'lucide-react';
import type { RuleConfig } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';

interface RulesModalProps {
  open: boolean;
  rules: RuleConfig;
  onClose: () => void;
}

export function RulesModal({ open, rules, onClose }: RulesModalProps) {
  const { t } = useI18n();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.rules.title}
      data-testid="rules-modal"
    >
      <div className="w-full max-w-lg max-h-[84dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 shrink-0">
          <h2 className="text-base font-extrabold text-white">{t.rules.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.game.close}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-4 text-sm text-slate-300">
          {/* Objective & Turn Steps */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              {t.rules.goalHeading}
            </h3>
            <p className="text-xs leading-relaxed text-slate-200">
              {t.rules.goalText(rules.targetScore)}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="font-bold text-white mb-0.5">{t.rules.step1Title}</div>
                <div className="text-[11px] text-slate-400">{t.rules.step1Desc}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800">
                <div className="font-bold text-white mb-0.5">{t.rules.step2Title}</div>
                <div className="text-[11px] text-slate-400">{t.rules.step2Desc}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-emerald-500/30">
                <div className="font-bold text-emerald-300 mb-0.5">{t.rules.step3Title}</div>
                <div className="text-[11px] text-slate-300">
                  {t.rules.step3Desc}
                  {rules.rowClear && ` ${t.rules.step3RowBonus}`}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/80 border border-amber-500/30">
                <div className="font-bold text-amber-300 mb-0.5">{t.rules.step4Title}</div>
                <div className="text-[11px] text-slate-300">
                  {t.rules.step4Desc}{' '}
                  {rules.noDoublePenalty ? t.rules.step4NoDouble : t.rules.step4Double}
                </div>
              </div>
            </div>
          </section>

          {/* Visual Card Color Legend */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t.rules.colorsHeading}
            </h3>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-indigo-700 text-indigo-50">
                {t.rules.colorIndigo}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-sky-600 text-white">
                {t.rules.colorCyan}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white">
                {t.rules.colorEmerald}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950">
                {t.rules.colorAmber}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white">
                {t.rules.colorCrimson}
              </span>
            </div>
          </section>

          {/* Special Action Cards */}
          {rules.specialCards && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                {t.rules.specialHeading}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-800/80 border border-amber-400/30 flex gap-2.5">
                  <Sparkles className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white text-xs">{t.rules.wildTitle}</div>
                    <div className="text-[11px] text-slate-400">{t.rules.wildDesc}</div>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-800/80 border border-violet-400/30 flex gap-2.5">
                  <ArrowLeftRight className="w-5 h-5 text-violet-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white text-xs">{t.rules.swapTitle}</div>
                    <div className="text-[11px] text-slate-400">{t.rules.swapDesc}</div>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-800/80 border border-cyan-400/30 flex gap-2.5">
                  <Eye className="w-5 h-5 text-cyan-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white text-xs">{t.rules.peekTitle}</div>
                    <div className="text-[11px] text-slate-400">{t.rules.peekDesc}</div>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-800/80 border border-teal-400/30 flex gap-2.5">
                  <Shield className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white text-xs">{t.rules.freezeTitle}</div>
                    <div className="text-[11px] text-slate-400">{t.rules.freezeDesc}</div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Strategy Helper Tips */}
          <section className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4" />
              {t.rules.proTipsHeading}
            </h3>
            <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-200">
              <li>{t.rules.proTip1}</li>
              <li>{t.rules.proTip2}</li>
              <li>{t.rules.proTip3}</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
