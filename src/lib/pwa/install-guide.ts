/**
 * "Thêm vào màn hình chính": which instructions fit this browser, and when to offer them (owner 24/12/2026).
 * Pure rules; the install event, storage and React live in components/pwa/add-to-home-screen.tsx.
 *
 * Button names are the ones on the reader's screen: Apple's iPhone guide (iph42ab2f3a7) and Vietnamese iOS 26
 * screenshots, Chrome's help page (answer/9658361). They change between releases: re-read both before editing.
 * Since iOS 26 the share sheet hides "Add to Home Screen" behind its last button, "View More" (Apple's guide still
 * says "scroll down"); people who only scroll the first rows do not find it, so it is a step of its own.
 */
export type InstallGuide =
  | 'ios27' // Safari: page menu (three lines, left end of the address bar) → Share → View More
  | 'ios26' // Safari: ⋯ (right of the address bar) → Share → View More
  | 'ios-chrome' // Chrome on iPhone: Share at the right end of the address bar → View More
  | 'ios' // older Safari, Edge / Firefox on iPhone: Share button in view, plain scrolling list
  | 'android' // Chrome and friends: one-tap prompt when the browser offers it, else ⋮ menu
  | 'samsung' // Samsung Internet: menu at the bottom right
  | 'in-app'; // TikTok, Facebook, Zalo… webview: open a real browser first

export const INSTALL_GUIDES: readonly InstallGuide[] = ['ios27', 'ios26', 'ios-chrome', 'ios', 'android', 'samsung', 'in-app'];

/** Webviews of social apps. "; wv)" is Android's own webview marker, GSA the Google app on iPhone. */
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|BytedanceWebview|musical_ly|TikTok|trill|Zalo|\bLine\/|MicroMessenger|\bGSA\/|; wv\)/i;

/** null = not a phone or tablet browser we have steps for (desktop): offer nothing */
export function installGuideFor(userAgent: string): InstallGuide | null {
  const ios = /iPhone|iPod|iPad/.test(userAgent);
  const android = /Android/.test(userAgent);
  if (!ios && !android) return null;
  if (IN_APP.test(userAgent)) return 'in-app';
  if (android) return /SamsungBrowser/.test(userAgent) ? 'samsung' : 'android';
  if (/CriOS/.test(userAgent)) return 'ios-chrome';
  if (/FxiOS|EdgiOS|OPT\//.test(userAgent)) return 'ios';
  // Safari freezes the "OS 18_6" part of its user agent, so the version is read from Version/NN
  const major = Number(/Version\/(\d+)/.exec(userAgent)?.[1] ?? 0);
  return major >= 27 ? 'ios27' : major === 26 ? 'ios26' : 'ios';
}

export const INSTALL_INVITE_MIN_VISITS = 2;

/**
 * The strip above the tab bar: once per browser, returning visitors only. The site asks one thing per visit, so it
 * waits while the shop-acc popup is due. In-app webviews are never invited (they need two extra steps); they still
 * have the row in the "Thêm" sheet.
 */
export function shouldInviteInstall(input: {
  guide: InstallGuide | null;
  installed: boolean;
  visits: number;
  alreadyAsked: boolean;
  otherPromptDue: boolean;
}): boolean {
  if (!input.guide || input.guide === 'in-app' || input.installed) return false;
  return input.visits >= INSTALL_INVITE_MIN_VISITS && !input.alreadyAsked && !input.otherPromptDue;
}
