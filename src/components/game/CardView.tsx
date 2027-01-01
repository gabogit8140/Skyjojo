import { ArrowLeftRight, Eye, Shield, Sparkles } from 'lucide-react';
import type { Card, CardAction, SanitizedCard } from '../../engine/types';
import { useI18n } from '../../i18n/LanguageContext';

interface CardViewProps {
  card: Card | SanitizedCard | null;
  size?: 'xs' | 'sm' | 'md' | 'pile';
  highlighted?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}

function getNumberTheme(value: number): string {
  if (value <= -1) return 'from-indigo-600 via-indigo-700 to-indigo-950 border-indigo-300/60 text-white';
  if (value === 0) return 'from-sky-400 via-cyan-500 to-sky-700 border-cyan-200/75 text-white';
  if (value <= 4) return 'from-emerald-400 via-emerald-500 to-teal-700 border-emerald-200/70 text-white';
  if (value <= 8) return 'from-amber-400 via-amber-500 to-orange-600 border-amber-100/80 text-slate-950';
  return 'from-rose-500 via-red-600 to-rose-800 border-rose-200/70 text-white';
}

function getActionGradient(action: CardAction): string {
  switch (action) {
    case 'wildcard':
      return 'from-fuchsia-500 via-violet-600 to-amber-500 border-amber-200/85 text-white';
    case 'swap':
      return 'from-violet-500 via-purple-700 to-indigo-900 border-violet-200/80 text-white';
    case 'peek':
      return 'from-cyan-400 via-blue-600 to-indigo-800 border-cyan-200/85 text-white';
    case 'freeze':
      return 'from-teal-400 via-teal-600 to-slate-800 border-teal-200/85 text-white';
  }
}

function ActionIcon({ action, className }: { action: CardAction; className: string }) {
  switch (action) {
    case 'wildcard':
      return <Sparkles className={className} />;
    case 'swap':
      return <ArrowLeftRight className={className} />;
    case 'peek':
      return <Eye className={className} />;
    case 'freeze':
      return <Shield className={className} />;
  }
}

const SIZE_CLASSES = {
  xs: 'w-6 h-8 rounded text-[10px]',
  sm: 'w-14 h-20 sm:w-16 sm:h-24 rounded-xl text-xl',
  pile: 'w-[54px] h-[74px] sm:w-[84px] sm:h-[116px] lg:w-[100px] lg:h-[138px] iphone-landscape-pile rounded-xl sm:rounded-2xl text-xl sm:text-3xl lg:text-4xl',
  md: 'w-full h-full min-h-[66px] sm:min-h-[78px] lg:min-h-0 min-w-0 rounded-xl sm:rounded-2xl text-xl sm:text-3xl md:text-4xl lg:text-5xl',
} as const;

export function CardView({
  card,
  size = 'md',
  highlighted = false,
  selected = false,
  disabled = false,
  onClick,
  testId,
}: CardViewProps) {
  const { t } = useI18n();

  if (!card) {
    return (
      <div
        data-testid={testId}
        className={`${SIZE_CLASSES[size]} border border-dashed border-slate-700/60 bg-slate-950/30 flex items-center justify-center`}
      >
        {size !== 'xs' && (
          <span className="text-[10px] font-bold tracking-widest text-slate-600">
            {t.game.clearedShort}
          </span>
        )}
      </div>
    );
  }

  const isPeeked = 'peeked' in card && Boolean(card.peeked);
  const showFace = card.faceUp || isPeeked;

  const baseInteractive = onClick && !disabled ? 'card-interactive cursor-pointer' : '';
  const ringClass = selected
    ? 'ring-2 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.4)] scale-[1.03]'
    : highlighted
      ? 'ring-2 ring-emerald-400/90 shadow-[0_0_16px_rgba(52,211,153,0.28)]'
      : '';

  if (!showFace || card.value === null) {
    const Comp = onClick ? 'button' : 'div';
    return (
      <Comp
        type={onClick ? 'button' : undefined}
        onClick={disabled ? undefined : onClick}
        disabled={onClick ? disabled : undefined}
        data-testid={testId}
        aria-label="Face-down card"
        className={`${SIZE_CLASSES[size]} ${baseInteractive} ${ringClass} premium-card-back relative flex items-center justify-center border-[3px] border-white/95 overflow-hidden`}
      >
        <div className="absolute inset-1.5 rounded-[9px] border border-[#e2cca0]/45 pointer-events-none" />
        {size !== 'xs' && (
          <div className="relative flex items-center justify-center">
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg rotate-45 bg-gradient-to-br from-[#e2cca0]/25 via-emerald-300/10 to-[#e2cca0]/25 border border-[#e2cca0]/55 shadow-inner" />
            <div className="absolute w-3 h-3 rounded-sm rotate-45 bg-[#e2cca0]/60 border border-white/50" />
          </div>
        )}
      </Comp>
    );
  }

  const isAction = card.action !== null;
  const actionLabel = isAction && card.action ? t.game.cardActions[card.action] : null;
  const colorClasses =
    isAction && card.action ? getActionGradient(card.action) : getNumberTheme(card.value);
  const Comp = onClick ? 'button' : 'div';

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={disabled ? undefined : onClick}
      disabled={onClick ? disabled : undefined}
      data-testid={testId}
      aria-label={isAction ? `${actionLabel} (${card.value})` : `Card ${card.value}`}
      className={`${SIZE_CLASSES[size]} ${baseInteractive} ${ringClass} premium-card relative flex flex-col items-center justify-center border-[3px] border-white/95 bg-gradient-to-br ${colorClasses} font-black tracking-tight overflow-hidden ${
        isPeeked ? 'ring-2 ring-cyan-300 ring-dashed opacity-95' : ''
      }`}
    >
      {/* Inner playing-card frame & subtle top glass gloss */}
      <div className="absolute inset-1 rounded-[12px] border border-white/25 pointer-events-none" />
      <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/18 to-transparent pointer-events-none" />

      {size !== 'xs' && (
        <>
          <span className="absolute top-1.5 left-2 text-[11px] sm:text-xs font-extrabold opacity-90 leading-none">
            {card.value}
          </span>
          <span className="absolute bottom-1.5 right-2 text-[11px] sm:text-xs font-extrabold opacity-75 leading-none rotate-180">
            {card.value}
          </span>
        </>
      )}
      {isPeeked && size !== 'xs' && (
        <span className="absolute top-1.5 right-1.5 text-[9px] font-bold bg-slate-950/75 text-cyan-200 px-1.5 py-0.5 rounded">
          👁
        </span>
      )}
      {isAction && card.action ? (
        <div className="relative z-10 flex flex-col items-center justify-center gap-0.5">
          <ActionIcon
            action={card.action}
            className={size === 'xs' ? 'w-3 h-3' : 'w-6 h-6 sm:w-7 sm:h-7 drop-shadow'}
          />
          {size !== 'xs' && (
            <span className="text-[9px] sm:text-[11px] font-extrabold tracking-wider uppercase leading-none">
              {actionLabel}
            </span>
          )}
        </div>
      ) : (
        <span className="relative z-10 leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.28)]">
          {card.value}
        </span>
      )}
    </Comp>
  );
}
