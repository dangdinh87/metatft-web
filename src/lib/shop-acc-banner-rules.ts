/**
 * When the "shop acc ĐTCL" banner may show (owner 10/12/2026: "làm logic show cho hợp lý").
 * Pure rules; storage and React live in components/support/shop-acc-banner.tsx.
 *
 *  - Vietnamese site only: the shop answers on a Vietnamese Zalo number, other languages never see it.
 *  - Not on the first visit: that one belongs to Choncc's community invite (community-invite-bubble.tsx).
 *    A visit is a browser session, so reloading or opening more pages does not count up.
 *  - "Ẩn" hides it for 14 days; tapping Zalo/Telegram hides it for 30 (they already reached the shop).
 *  - Two places only (home tier list, player lookup), never every page: DESIGN.md bans repeated promo banners.
 *  - `?shopacc=1` shows it anyway (Vietnamese only) so the owner can check the look on any device.
 */

export const SHOP_ACC_ZALO_URL = 'https://zalo.me/0977963775';

export const SHOP_ACC_MIN_VISITS = 2;
const DAY = 24 * 60 * 60 * 1000;
export const SHOP_ACC_HIDE_AFTER_CLOSE_MS = 14 * DAY;
export const SHOP_ACC_HIDE_AFTER_CONTACT_MS = 30 * DAY;

/** What the browser remembers (localStorage). */
export interface ShopAccMemory {
  visits: number;
  /** Epoch ms; 0 = never hidden. */
  hiddenUntil: number;
}

export const EMPTY_SHOP_ACC_MEMORY: ShopAccMemory = { visits: 0, hiddenUntil: 0 };

/** Reads stored JSON defensively: anything malformed counts as a fresh browser. */
export function parseShopAccMemory(raw: string | null): ShopAccMemory {
  if (!raw) return EMPTY_SHOP_ACC_MEMORY;
  try {
    const v = JSON.parse(raw) as Partial<ShopAccMemory>;
    const visits = Number.isFinite(v.visits) && (v.visits as number) > 0 ? Math.floor(v.visits as number) : 0;
    const hiddenUntil = Number.isFinite(v.hiddenUntil) && (v.hiddenUntil as number) > 0 ? (v.hiddenUntil as number) : 0;
    return { visits, hiddenUntil };
  } catch {
    return EMPTY_SHOP_ACC_MEMORY;
  }
}

/** One more visit when this browser session has not been counted yet. */
export function countShopAccVisit(memory: ShopAccMemory, sessionAlreadyCounted: boolean): ShopAccMemory {
  return sessionAlreadyCounted ? memory : { ...memory, visits: memory.visits + 1 };
}

export function shouldShowShopAcc(input: {
  locale: string;
  memory: ShopAccMemory;
  now: number;
  forced?: boolean;
}): boolean {
  if (input.locale !== 'vi') return false;
  if (input.forced) return true;
  if (input.memory.visits < SHOP_ACC_MIN_VISITS) return false;
  return input.now >= input.memory.hiddenUntil;
}

/** Memory after the visitor closes the banner ('close') or taps a contact button ('contact'). */
export function hideShopAcc(memory: ShopAccMemory, reason: 'close' | 'contact', now: number): ShopAccMemory {
  const ms = reason === 'contact' ? SHOP_ACC_HIDE_AFTER_CONTACT_MS : SHOP_ACC_HIDE_AFTER_CLOSE_MS;
  return { ...memory, hiddenUntil: now + ms };
}
