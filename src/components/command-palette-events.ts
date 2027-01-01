/**
 * Opens the site search from any button without going through App. The palette keeps its own open state: when App
 * held it, one tap on the phone's search button redrew the whole page behind (67 of the 106 ms of the click on a
 * comp page at 4× CPU, 01/01/2027) before the box could show.
 */
export const OPEN_COMMAND_PALETTE_EVENT = 'metatft:open-search';

export function openCommandPalette(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
}
