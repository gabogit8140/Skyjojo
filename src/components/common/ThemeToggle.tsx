import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../theme/ThemeContext';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      data-testid="btn-theme-toggle"
      aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-900 border border-slate-700 hover:border-amber-400/60 flex items-center justify-center text-amber-300 shrink-0 transition-colors"
    >
      {isLight ? <Moon className="w-4 h-4 text-indigo-600" /> : <Sun className="w-4 h-4 text-amber-300" />}
    </button>
  );
}
