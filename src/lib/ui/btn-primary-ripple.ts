/**
 * Press ripple for `.btn-primary` (see the utility in src/index.css).
 * One delegated pointerdown listener for the whole app: it stores the pointer position on the button
 * (--rx / --ry) and flips data-ripple between 'a' and 'b' so back-to-back presses restart the animation.
 * Skips disabled / busy buttons and users who prefer reduced motion. No per-button wiring needed.
 */
const REDUCED_MOTION = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)');

function onPointerDown(e: PointerEvent): void {
  if (REDUCED_MOTION && REDUCED_MOTION.matches) return;
  const btn = (e.target as Element | null)?.closest?.('.btn-primary');
  if (!(btn instanceof HTMLElement)) return;
  if (btn.matches(':disabled, [aria-disabled="true"], [aria-busy="true"]')) return;
  const r = btn.getBoundingClientRect();
  btn.style.setProperty('--rx', `${e.clientX - r.left}px`);
  btn.style.setProperty('--ry', `${e.clientY - r.top}px`);
  btn.dataset.ripple = btn.dataset.ripple === 'a' ? 'b' : 'a';
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
}
