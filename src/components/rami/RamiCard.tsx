import { cardRankLabel, isRedSuit, suitGlyph } from '../../engine/rami/deck';
import type { RamiCard } from '../../engine/rami/types';

interface RamiCardViewProps {
  card: RamiCard;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  testId?: string;
}

const SIZE_CLASSES = {
  xs: 'w-7 h-10 text-[10px] rounded-md',
  sm: 'w-11 h-15 sm:w-12 sm:h-17 text-xs sm:text-sm rounded-lg',
  md: 'w-[45px] h-[64px] sm:w-14 sm:h-20 text-xs sm:text-base rounded-lg sm:rounded-xl',
  lg: 'w-[50px] h-[72px] sm:w-16 sm:h-22 text-sm sm:text-lg rounded-xl',
} as const;

export function RamiCardView({
  card,
  size = 'md',
  selected = false,
  onClick,
  disabled = false,
  testId,
}: RamiCardViewProps) {
  const rank = cardRankLabel(card.rank, card.isJoker);
  const suit = suitGlyph(card.suit);
  const red = isRedSuit(card.suit);

  const colorStyle = card.isJoker
    ? {
        background: 'linear-gradient(135deg, #6d28d9 0%, #a21caf 55%, #d97706 100%)',
        color: '#ffffff',
        borderColor: selected ? '#34d399' : '#fde68a',
      }
    : {
        background: '#ffffff',
        color: red ? '#be123c' : '#0f172a',
        borderColor: selected ? '#10b981' : '#cbd5e1',
      };

  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={disabled ? undefined : onClick}
      disabled={onClick ? disabled : undefined}
      data-testid={testId}
      aria-label={card.isJoker ? 'Joker' : `${rank} ${card.suit ?? ''}`}
      aria-pressed={onClick ? selected : undefined}
      style={colorStyle}
      className={`${SIZE_CLASSES[size]} relative shrink-0 border-2 font-black flex flex-col items-center justify-center leading-none shadow-md select-none transition-transform duration-150 ${
        onClick && !disabled ? 'cursor-pointer active:scale-95' : ''
      } ${selected ? '-translate-y-2.5 ring-2 ring-emerald-400 shadow-lg z-10' : ''}`}
    >
      {size !== 'xs' && !card.isJoker && (
        <span className="absolute top-0.5 left-1 text-[9px] sm:text-[10px] font-extrabold leading-none">
          {rank}
        </span>
      )}
      <span className={card.isJoker ? 'text-base sm:text-xl' : size === 'xs' ? 'text-[10px]' : 'text-base sm:text-lg'}>
        {card.isJoker ? '🃏' : suit}
      </span>
      {size !== 'xs' && !card.isJoker && (
        <span className="text-[10px] sm:text-[11px] font-black mt-0.5">{rank}</span>
      )}
    </Comp>
  );
}
