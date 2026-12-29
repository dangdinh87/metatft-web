/**
 * "Chép mã game" motion: copies of the comp's portraits leave the lineup and are pulled into the button, nearest
 * first, on a curved path. It shows what went onto the clipboard (these units) and where it went, without blocking
 * anything: the layer ignores the pointer and removes itself.
 *
 * Plain DOM + Web Animations (transform and opacity only): nothing re-renders in React, and a second click while
 * portraits are in the air starts its own flight.
 *
 * Markup: the button's closest [data-copy-scope] holds the portraits, each marked [data-face=champion] (ChampPortrait,
 * the board's hexes). A button outside the lineup (the bar of an open row, a comp's page) finds the ones marked
 * [data-copy-scope=team] inside their common [data-copy-lineup]; early and level boards there have their own buttons.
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

/**
 * Keeps an effect on its button while the page (or a full-screen sheet) scrolls under it. The layers are fixed to the
 * screen, so without this a scroll right after the press left the portraits and the ring behind, bursting around
 * nothing (owner, 29/12/2026). Measured from the button's centre, which its own swell does not move. Once the button
 * has gone under the header, or away, the effect hides with it.
 */
function rideWith(button: HTMLElement, layer: HTMLElement): void {
  const centre = () => {
    const r = button.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, gone: r.width === 0 };
  };
  const from = centre();
  let shown = '';
  const follow = () => {
    if (!layer.isConnected) return;
    const at = centre();
    const [dx, dy] = [at.x - from.x, at.y - from.y];
    const move = `translate3d(${dx}px,${dy}px,0)`;
    if (move !== shown && (dx || dy || shown)) {
      layer.style.transform = move;
      shown = move;
      const top = at.gone ? null : document.elementFromPoint(at.x, at.y);
      layer.style.visibility = top && button.contains(top) ? 'visible' : 'hidden';
    }
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
}

export function flyFacesInto(button: HTMLElement): FaceFlight {
  const own = button.closest('[data-copy-scope]');
  const scopes = own ? [own] : [...(button.closest('[data-copy-lineup]')?.querySelectorAll('[data-copy-scope="team"]') ?? [])];
  if (scopes.length === 0 || prefersReducedMotion() || typeof button.animate !== 'function') return NO_FLIGHT;
  const to = button.getBoundingClientRect();
  const tx = to.left + to.width / 2;
  const ty = to.top + to.height / 2;
  const faces = scopes
    .flatMap((scope) => [...scope.querySelectorAll<HTMLElement>('[data-face]')])
    .map((el) => {
      const { borderRadius, clipPath } = getComputedStyle(el);
      return { champ: el.dataset.face, img: el.querySelector('img'), rect: el.getBoundingClientRect(), borderRadius, clipPath };
    })
    // Hidden twins (the phone / desktop lineup not shown now) have no box; portraits off screen stay out too
    .filter((f) => f.img && f.rect.width > 0 && f.rect.bottom > 0 && f.rect.top < window.innerHeight)
    .map((f) => ({ ...f, dx: tx - (f.rect.left + f.rect.width / 2), dy: ty - (f.rect.top + f.rect.height / 2) }))
    .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))
    // A comp can show a champion twice (portrait row and board): the nearest one flies, once
    .filter((f, i, all) => all.findIndex((o) => o.champ === f.champ) === i)
    .slice(0, MAX_FACES);
  if (faces.length === 0) return NO_FLIGHT;

  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.flyLayer = '';
  // No clipping here: the layer moves with the button when the page scrolls (rideWith)
  layer.style.cssText = 'position:fixed;inset:0;z-index:250;pointer-events:none';

  let last: Animation | null = null;
  faces.forEach((f, i) => {
    // Two boxes, one axis each: the different easings bend the path into an arc
    const across = document.createElement('div');
    const along = document.createElement('div');
    across.style.cssText = `position:absolute;left:${f.rect.left}px;top:${f.rect.top}px;width:${f.rect.width}px;height:${f.rect.height}px;will-change:transform`;
    along.style.cssText = `width:100%;height:100%;overflow:hidden;border-radius:${f.borderRadius};clip-path:${f.clipPath};will-change:transform,opacity;box-shadow:0 4px 14px rgba(0,0,0,.45)`;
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
  rideWith(button, layer);
  const lastLanding = (faces.length - 1) * STAGGER_MS + FLIGHT_MS;
  const clear = () => layer.remove();
  (last as Animation | null)?.finished.then(clear, clear);
  return { firstLanding: Math.round(FLIGHT_MS * 0.86), lastLanding };
}

const HEX = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)';
const SPARKS = 14;

/**
 * The gold button's answer once the last portrait is in: a glow that builds while they land, then one ring that
 * leaves the button's edge and a spray of small gold hexes (the board's own shape). Same rules as the flight:
 * transform and opacity, a layer that ignores the pointer and removes itself, nothing under reduced motion.
 */
export function burstAround(button: HTMLElement, { firstLanding, lastLanding }: FaceFlight): void {
  if (prefersReducedMotion() || typeof button.animate !== 'function') return;
  const r = button.getBoundingClientRect();
  if (r.width === 0) return;
  const at = lastLanding || 60;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.burstLayer = '';
  layer.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:249;pointer-events:none`;
  const add = (css: string): HTMLElement => {
    const el = document.createElement('i');
    el.style.cssText = `position:absolute;display:block;opacity:0;will-change:transform,opacity;${css}`;
    layer.appendChild(el);
    return el;
  };
  const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

  const glow = add('inset:-18px -22px;border-radius:26px;background:radial-gradient(closest-side,rgba(245,200,95,.55),rgba(245,200,95,0))');
  const from = Math.max(0, firstLanding - 60);
  const glowMs = at - from + 420;
  glow.animate([{ opacity: 0, transform: 'scale(0.92)' }, { opacity: 1, transform: 'scale(1)', offset: (at - from) / glowMs }, { opacity: 0, transform: 'scale(1.06)' }], { duration: glowMs, delay: from, easing: 'ease-out', fill: 'backwards' });

  const ring = add('inset:0;border-radius:8px;box-shadow:0 0 0 1.5px #f3d88e');
  ring.animate([{ opacity: 0.9, transform: 'scale(1)' }, { opacity: 0, transform: `scale(${1 + 26 / r.width}, ${1 + 26 / r.height})` }], { duration: 460, delay: at, easing: EASE_OUT });

  for (let i = 0; i < SPARKS; i++) {
    // Evenly around the button, each nudged by its index so the spray never looks like a clock face
    const angle = ((i + (i % 3) * 0.22) / SPARKS) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const size = 5 + (i % 3) * 2;
    const reach = 16 + ((i * 7) % 5) * 5;
    const x = r.width / 2 + (cos * r.width) / 2;
    const y = r.height / 2 + (sin * r.height) / 2;
    const hex = add(`left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size * 1.12}px;clip-path:${HEX};background:${i % 3 ? '#e9c86f' : '#fff3cf'}`);
    hex.animate(
      [
        { opacity: 1, transform: 'translate3d(0,0,0) scale(1) rotate(0deg)' },
        { opacity: 1, offset: 0.45 },
        { opacity: 0, transform: `translate3d(${cos * reach * 1.25}px,${sin * reach}px,0) scale(0.45) rotate(${i % 2 ? 80 : -80}deg)` },
      ],
      { duration: 480 + (i % 4) * 50, delay: at + (i % 3) * 14, easing: EASE_OUT }
    );
  }
  document.body.appendChild(layer);
  rideWith(button, layer);
  window.setTimeout(() => layer.remove(), at + 760);
}
