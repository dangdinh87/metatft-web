/**
 * One polite live region for the page: a short result read out by screen readers ("Đã chép mã") without moving focus.
 * Kept free of React.
 */
let region: HTMLElement | null = null;

/** Puts the region on the page. Call it on press: a region added together with its text is not read out. */
export function prepareAnnouncer(): void {
  if (region?.isConnected || typeof document === 'undefined') return;
  region = document.createElement('div');
  region.setAttribute('role', 'status');
  region.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  document.body.appendChild(region);
}

export function announce(text: string): void {
  prepareAnnouncer();
  // The same sentence twice is not read again: a trailing space makes it a change
  if (region) region.textContent = region.textContent === text ? `${text}\u00A0` : text;
}
