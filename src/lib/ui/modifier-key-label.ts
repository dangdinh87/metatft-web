/**
 * Label for the shortcut modifier on this device: "⌘" on Apple platforms, "Ctrl" elsewhere
 * (Windows, Linux, ChromeOS). The key handlers accept both keys; only the label changes, so a
 * Windows visitor is not shown a Command key they don't have.
 */
interface NavigatorWithUAData extends Navigator {
  userAgentData?: { platform?: string };
}

function detectApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithUAData;
  const platform = nav.userAgentData?.platform || nav.platform || nav.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

export const IS_APPLE_PLATFORM = detectApplePlatform();

export const MOD_KEY_LABEL = IS_APPLE_PLATFORM ? '⌘' : 'Ctrl';
