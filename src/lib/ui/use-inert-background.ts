import { useEffect } from 'react';

/**
 * While a modal is open, the app behind it (#root) is inert: Tab, clicks and screen readers stay in the
 * modal, which must be portaled outside #root (to document.body). On close, #root is restored first and
 * then focus goes back to whatever opened the modal (an inert element cannot take focus).
 * Same pattern as ChallengeModal (roll academy); audit 10/12/2026 P2-24: ⌘K and the report form let Tab
 * walk into the page under their overlay.
 *
 * Both steps wait for the first frame: switching `inert` restyles every element of the page (4,400 on the tier list,
 * 55 of the 97 ms a tap on the phone's search button took at 4× CPU, 29/12/2026), and the modal already covers it.
 */
let restore: (() => void) | null = null;

function afterPaint(run: () => void): () => void {
  let timer = 0;
  const frame = requestAnimationFrame(() => {
    timer = window.setTimeout(run);
  });
  return () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
}

export function useInertBackground(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    restore?.(); // another modal closed in this same frame: put the page back before reading its state
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const app = document.getElementById('root');
    const wasInert = app?.inert ?? false;
    const cancel = afterPaint(() => {
      if (app) app.inert = true;
    });
    return () => {
      cancel();
      const undo = () => {
        restore = null;
        stop();
        if (app) app.inert = wasInert;
        // A click may have moved focus on purpose in the meantime (a result opens another page's field)
        if (opener?.isConnected && (!document.activeElement || document.activeElement === document.body)) opener.focus({ preventScroll: true });
      };
      const stop = afterPaint(undo);
      restore = undo;
    };
  }, [active]);
}
