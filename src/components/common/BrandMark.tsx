import { useI18n } from '../../i18n/LanguageContext';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
}

const SIZE_MAP = {
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
} as const;

export function BrandMark({ size = 'md', showSubtitle = false }: BrandMarkProps) {
  const { t } = useI18n();

  return (
    <div className="flex items-center gap-2.5">
      <img
        src="./icons/icon-192.png"
        alt="Skyjojo"
        className={`${SIZE_MAP[size]} rounded-[22.37%] shadow-lg shadow-emerald-950/50 ring-1 ring-white/15 shrink-0`}
      />
      <div className="leading-tight">
        <div
          className={`font-extrabold tracking-tight text-white ${
            size === 'lg' ? 'text-2xl sm:text-3xl' : size === 'md' ? 'text-lg' : 'text-sm'
          }`}
        >
          Skyjojo
        </div>
        {showSubtitle && (
          <div className="text-[11px] font-medium text-emerald-300/90 tracking-wide">
            {t.appSubtitle}
          </div>
        )}
      </div>
    </div>
  );
}
