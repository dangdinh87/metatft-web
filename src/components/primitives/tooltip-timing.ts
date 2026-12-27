/**
 * When a tooltip may open, for the entity cards (common/TftTooltip) and the hint bubble (HintTooltip,
 * native-title-hints). Owner 27/12/2026: "hover không hiện ngay … muốn xem giải thích sẽ đợi, còn click ngay thì
 * không cần xem". So:
 * - the pointer has to rest on the trigger first (MetaTFT waits ~530 ms; ours was 150 to 220 ms and a card opened
 *   under every portrait on the way to a click);
 * - a press answers the question: whatever is open closes, and nothing opens again under the still pointer, not even
 *   on a unit that has just been put there.
 * Keyboard focus is not a hover and keeps opening at once.
 */
export const TOOLTIP_OPEN_DELAY_MS = 500;
/** Pages where the pointer works rather than reads (the team builder) */
export const TOOLTIP_CALM_DELAY_MS = 700;

/**
 * On an ancestor of the triggers: `calm` = the longer wait, every time (no quick switch between neighbours);
 * `off` = no cards at all (a unit or item is in hand).
 */
export const TOOLTIP_PACE_ATTR = 'data-tooltip-pace';
export type TooltipPace = 'normal' | 'calm' | 'off';

export function tooltipPace(el: Element | null): TooltipPace {
  const v = el?.closest(`[${TOOLTIP_PACE_ATTR}]`)?.getAttribute(TOOLTIP_PACE_ATTR);
  return v === 'calm' || v === 'off' ? v : 'normal';
}

/** The pointer still counts as "where it pressed" within this distance (a hand is never perfectly still) */
const REST_RADIUS_PX = 12;
let pressPoint: { x: number; y: number } | null = null;

if (typeof window !== 'undefined') {
  const mark = (e: MouseEvent) => {
    pressPoint = { x: e.clientX, y: e.clientY };
  };
  window.addEventListener('pointerdown', (e) => e.pointerType === 'mouse' && mark(e), { capture: true, passive: true });
  // A drag ends far from where it was pressed: the drop is the press that counts
  window.addEventListener('drop', mark, { capture: true, passive: true });
}

/** True while the pointer has not moved away from its last press or drop */
export function restingAfterPress(x: number, y: number): boolean {
  if (!pressPoint) return false;
  if (Math.hypot(x - pressPoint.x, y - pressPoint.y) <= REST_RADIUS_PX) return true;
  pressPoint = null;
  return false;
}
