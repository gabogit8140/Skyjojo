import type { ReactNode } from 'react';

interface SafeViewportProps {
  children: ReactNode;
}

/**
 * Root viewport shell that strictly enforces Apple Dynamic Island (top / landscape sides)
 * and Home Indicator black bar (bottom) safe-area insets with zero page scrolling.
 */
export function SafeViewport({ children }: SafeViewportProps) {
  return (
    <div className="safe-viewport" data-testid="safe-viewport">
      {children}
    </div>
  );
}
