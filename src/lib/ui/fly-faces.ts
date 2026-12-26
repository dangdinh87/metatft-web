/**
 * "Chép mã game" motion: copies of the comp's portraits leave the lineup and are pulled into the button, nearest
 * first, on a curved path. It shows what went onto the clipboard (these units) and where it went, without blocking
 * anything: the layer ignores the pointer and removes itself.
 *
 * Plain DOM + Web Animations (transform and opacity only): nothing re-renders in React, and a second click while
 * portraits are in the air starts its own flight.
 *
 * Markup: the button's closest [data-copy-scope] holds the portraits, each marked [data-face] (ChampPortrait).
 */
const FLIGHT_MS = 420;
const STAGGER_MS = 26;
const MAX_FACES = 10;
/** Moving across the screen: strong ease-in-out */
const EASE_MOVE = 'cubic-bezier(0.77, 0, 0.175, 1)';

export interface FaceFlight {
  /** ms until the first / last portrait reaches the button; 0 when nothing flew */
  firstLanding: number;
  lastLanding: number;
}
const NO_FLIGHT: FaceFlight = { firstLanding: 0, lastLanding: 0 };

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export function flyFacesInto(button: HTMLElement): FaceFlight {
  const scope = button.closest('[data-copy-scope]');
  if (!scope || prefersReducedMotion() || typeof button.animate !== 'function') return NO_FLIGHT;
  const to = button.getBoundingClientRect();
  const tx = to.left + to.width / 2;
  const ty = to.top + to.height / 2;
  const faces = [...scope.querySelectorAll<HTMLElement>('[data-face]')]
    .map((el) => ({ img: el.querySelector('img'), rect: el.getBoundingClientRect(), round: getComputedStyle(el).borderRadius }))
    // Hidden twins (the phone / desktop lineup not shown now) have no box; portraits off screen stay out too
    .filter((f) => f.img && f.rect.width > 0 && f.rect.bottom > 0 && f.rect.top < window.innerHeight)
    .map((f) => ({ ...f, dx: tx - (f.rect.left + f.rect.width / 2), dy: ty - (f.rect.top + f.rect.height / 2) }))
    .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))
    .slice(0, MAX_FACES);
  if (faces.length === 0) return NO_FLIGHT;

  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.flyLayer = '';
  layer.style.cssText = 'position:fixed;inset:0;z-index:250;overflow:hidden;pointer-events:none;contain:strict';

  let last: Animation | null = null;
  faces.forEach((f, i) => {
    // Two boxes, one axis each: the different easings bend the path into an arc
    const across = document.createElement('div');
    const along = document.createElement('div');
    across.style.cssText = `position:absolute;left:${f.rect.left}px;top:${f.rect.top}px;width:${f.rect.width}px;height:${f.rect.height}px;will-change:transform`;
    along.style.cssText = `width:100%;height:100%;overflow:hidden;border-radius:${f.round};will-change:transform,opacity;box-shadow:0 4px 14px rgba(0,0,0,.45)`;
    const img = f.img!.cloneNode() as HTMLImageElement;
    img.loading = 'eager';
    img.alt = '';
    img.style.cssText = 'display:block;width:100%;height:100%;object-fit:cover';
    along.appendChild(img);
    across.appendChild(along);
    layer.appendChild(across);
    const timing = { duration: FLIGHT_MS, delay: i * STAGGER_MS, fill: 'both' as const };
    across.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${f.dx}px,0,0)` }], { ...timing, easing: EASE_MOVE });
    last = along.animate(
      [
        { transform: 'translate3d(0,0,0) scale(1)', opacity: 0, offset: 0 },
        { transform: 'translate3d(0,-7px,0) scale(1.08)', opacity: 1, offset: 0.22, easing: EASE_MOVE },
        { opacity: 1, offset: 0.86 },
        { transform: `translate3d(0,${f.dy}px,0) scale(0.3)`, opacity: 0, offset: 1 },
      ],
      timing
    );
  });
  document.body.appendChild(layer);
  const lastLanding = (faces.length - 1) * STAGGER_MS + FLIGHT_MS;
  const clear = () => layer.remove();
  (last as Animation | null)?.finished.then(clear, clear);
  return { firstLanding: Math.round(FLIGHT_MS * 0.86), lastLanding };
}
