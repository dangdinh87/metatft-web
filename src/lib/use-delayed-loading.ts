import { useEffect, useRef, useState } from 'react';

/**
 * Loading flag for skeletons and thin progress bars: turns on only after `delayMs` (fast loads never
 * flash a skeleton), and once shown stays at least `minVisibleMs` (no 50ms blink).
 * Do not use it for button spinners: the person who just clicked needs to see the press at once.
 */
export function useDelayedLoading(isLoading: boolean, delayMs = 300, minVisibleMs = 500): boolean {
  const [isVisible, setIsVisible] = useState(false);
  const shownAtRef = useRef(0);

  useEffect(() => {
    if (isLoading) {
      if (isVisible) return;
      const showTimer = window.setTimeout(() => {
        shownAtRef.current = Date.now();
        setIsVisible(true);
      }, delayMs);
      return () => window.clearTimeout(showTimer);
    }
    if (!isVisible) return;
    const remainingMs = Math.max(0, minVisibleMs - (Date.now() - shownAtRef.current));
    const hideTimer = window.setTimeout(() => setIsVisible(false), remainingMs);
    return () => window.clearTimeout(hideTimer);
  }, [isLoading, isVisible, delayMs, minVisibleMs]);

  return isVisible;
}
