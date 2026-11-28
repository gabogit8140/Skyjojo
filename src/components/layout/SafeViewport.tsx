import type { ReactNode } from 'react';

interface SafeViewportProps {
  children: ReactNode;
}

/**
 * Root viewport shell enforcing Apple Dynamic Island & Home Indicator safe-area
 * insets, decorated with subtle brushed champagne-gold inlaid casino table lines.
 */
export function SafeViewport({ children }: SafeViewportProps) {
  return (
    <div className="safe-viewport" data-testid="safe-viewport">
      {/* Subtle inlaid champagne-gold casino table border & dealer arc */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 w-full h-full opacity-35"
        preserveAspectRatio="none"
        viewBox="0 0 1000 1000"
      >
        <rect
          x="18"
          y="18"
          width="964"
          height="964"
          rx="36"
          fill="none"
          stroke="#e2cca0"
          strokeWidth="1.5"
        />
        <path
          d="M 220 18 Q 500 220 780 18"
          fill="none"
          stroke="#e2cca0"
          strokeWidth="1.25"
        />
      </svg>
      <div className="relative z-10 flex-1 min-h-0 flex flex-col w-full h-full">
        {children}
      </div>
    </div>
  );
}
