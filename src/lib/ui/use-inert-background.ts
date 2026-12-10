import { useEffect } from 'react';

/**
 * While a modal is open, the app behind it (#root) is inert: Tab, clicks and screen readers stay in the
 * modal, which must be portaled outside #root (to document.body). On close, #root is restored first and
 * then focus goes back to whatever opened the modal (an inert element cannot take focus).
 * Same pattern as ChallengeModal (roll academy); audit 10/12/2026 P2-24: ⌘K and the report form let Tab
 * walk into the page under their overlay.
 */
export function useInertBackground(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const app = document.getElementById('root');
    const wasInert = app?.inert ?? false;
    if (app) app.inert = true;
    return () => {
      if (app) app.inert = wasInert;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [active]);
}
