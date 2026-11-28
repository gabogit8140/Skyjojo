import { useI18n } from '../../i18n/LanguageContext';

export function LanguageToggle() {
  const { lang, setLang } = useI18n();

  return (
    <div
      className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-700 p-0.5 shrink-0"
      role="group"
      aria-label="Language switcher"
      data-testid="lang-toggle"
    >
      {(['en', 'fr'] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          data-testid={`lang-${code}`}
          className={`min-w-[36px] min-h-[36px] px-2 rounded-lg text-[11px] font-extrabold uppercase transition-colors ${
            lang === code
              ? 'bg-emerald-500 text-slate-950 shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
