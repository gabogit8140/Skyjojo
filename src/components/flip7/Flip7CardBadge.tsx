import type { Flip7Modifier } from '../../engine/flip7/types';

function numberColorClass(value: number): string {
  if (value === 0) return 'from-sky-400 to-cyan-500 text-slate-950 border-sky-200';
  if (value <= 3) return 'from-emerald-400 to-teal-500 text-slate-950 border-emerald-200';
  if (value <= 6) return 'from-lime-400 to-green-500 text-slate-950 border-lime-200';
  if (value <= 9) return 'from-amber-400 to-orange-500 text-slate-950 border-amber-200';
  return 'from-rose-500 to-red-600 text-white border-rose-300';
}

export function Flip7NumberCard({ value, small = false }: { value: number; small?: boolean }) {
  return (
    <div
      className={`premium-card bg-gradient-to-br ${numberColorClass(value)} border-2 rounded-xl font-black flex items-center justify-center shadow-md select-none shrink-0 ${
        small ? 'w-8 h-11 text-sm' : 'w-12 h-16 sm:w-14 sm:h-20 text-xl sm:text-2xl'
      }`}
    >
      {value}
    </div>
  );
}

export function Flip7ModifierBadge({ modifier }: { modifier: Flip7Modifier }) {
  const isX2 = modifier === 'x2';
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-black border shadow-sm ${
        isX2
          ? 'flip7-solid-badge bg-gradient-to-r from-fuchsia-600 to-purple-700 text-white border-fuchsia-300'
          : 'bg-amber-400/20 text-amber-300 border-amber-400/60'
      }`}
    >
      {isX2 ? '×2' : modifier}
    </span>
  );
}
