/**
 * How far a drawer's height should animate: only the part on screen.
 *
 * A comp's drawer is 750–1,000px tall on desktop and 1,800–2,000px on phones. Animated whole, its edge crossed the
 * screen in a single frame (+1,300 to +1,650px measured 01/01/2027), so it read as a jump; the rest of the time went to
 * moving something nobody saw. The part under the fold opens and closes at once instead.
 */
export interface DrawerTravelInput {
  opening: boolean;
  /** Height on screen now: 0 for a closed drawer, in between when a second click turns it round */
  now: number;
  /** Height of the content */
  full: number;
  /** Top edge of the drawer in the viewport (negative once scrolled past) */
  top: number;
  viewport: number;
}

/** Heights to animate between, or null when none of it is on screen (nothing to play) */
export function drawerTravel({ opening, now, full, top, viewport }: DrawerTravelInput): { from: number; to: number } | null {
  const seen = Math.max(0, viewport - top);
  const from = Math.min(now, seen);
  const to = opening ? Math.min(full, seen) : 0;
  return Math.abs(to - from) < 1 ? null : { from, to };
}
