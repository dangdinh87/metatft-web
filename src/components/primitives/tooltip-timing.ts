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
/**
 * `data-tooltip-cards="off"` on an ancestor: no champion / item / trait card opens inside it, on hover or focus. The
 * team builder has it (owner 27/12/2026): the pointer works there, and even a card that waited lay over the board.
 */
export const TOOLTIP_CARDS_ATTR = 'data-tooltip-cards';
export const tooltipCardsOff = (el: Element | null): boolean => el?.closest(`[${TOOLTIP_CARDS_ATTR}="off"]`) != null;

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
