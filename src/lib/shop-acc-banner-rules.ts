/**
 * When the "shop acc ĐTCL" banner may show (owner 10/12/2026: "làm logic show cho hợp lý").
 * Pure rules; storage and React live in components/support/shop-acc-banner.tsx.
 *
 *  - Vietnamese site only: the shop answers on a Vietnamese Zalo number, other languages never see it.
 *  - Returning visitors only (owner 15/12/2026: "không xuất hiện liền làm user khó chịu, user nào quay lại đã"):
 *    a visit is a return after SHOP_ACC_VISIT_GAP_MS away from the site, so reloads, extra pages and extra
 *    tabs of the same sitting never count up. Before, every new tab was a "visit": a newcomer opening two
 *    tabs got the ad on day one. The first visit also belongs to Choncc's invite (community-invite-bubble.tsx).
 *    The footer card follows the same rule (shouldShowShopAccCard).
 *  - "Ẩn" hides it for 14 days; tapping Zalo/Telegram hides it for 30 (they already reached the shop).
 *  - Two places only (home tier list, player lookup), never every page: DESIGN.md bans repeated promo banners.
 *  - `?shopacc=1` shows it anyway (Vietnamese only) so the owner can check the look on any device.
 */

export const SHOP_ACC_ZALO_URL = 'https://zalo.me/0977963775';

export const SHOP_ACC_MIN_VISITS = 2;
const DAY = 24 * 60 * 60 * 1000;
/** Away this long, then back = a new visit (the usual analytics session gap). */
export const SHOP_ACC_VISIT_GAP_MS = 30 * 60 * 1000;
export const SHOP_ACC_HIDE_AFTER_CLOSE_MS = 14 * DAY;
export const SHOP_ACC_HIDE_AFTER_CONTACT_MS = 30 * DAY;

/** What the browser remembers (localStorage). */
export interface ShopAccMemory {
  visits: number;
  /** Epoch ms; 0 = never hidden. */
  hiddenUntil: number;
  /** Epoch ms the site was last open in this browser; 0 = unknown. */
  lastSeen: number;
}

export const EMPTY_SHOP_ACC_MEMORY: ShopAccMemory = { visits: 0, hiddenUntil: 0, lastSeen: 0 };

/** Reads stored JSON defensively: anything malformed counts as a fresh browser. */
export function parseShopAccMemory(raw: string | null): ShopAccMemory {
  if (!raw) return EMPTY_SHOP_ACC_MEMORY;
  try {
    const v = JSON.parse(raw) as Partial<ShopAccMemory>;
    const visits = Number.isFinite(v.visits) && (v.visits as number) > 0 ? Math.floor(v.visits as number) : 0;
    const hiddenUntil = Number.isFinite(v.hiddenUntil) && (v.hiddenUntil as number) > 0 ? (v.hiddenUntil as number) : 0;
    const lastSeen = Number.isFinite(v.lastSeen) && (v.lastSeen as number) > 0 ? (v.lastSeen as number) : 0;
    // Stored before 15/12/2026, when every tab counted: the count is not trusted, one real return is asked again
    // (hiddenUntil is kept, so whoever closed the ad still does not see it)
    return { visits: lastSeen ? visits : Math.min(visits, 1), hiddenUntil, lastSeen };
  } catch {
    return EMPTY_SHOP_ACC_MEMORY;
  }
}

/**
 * A page load. One more visit when this tab has not been counted yet AND the site was closed for
 * SHOP_ACC_VISIT_GAP_MS; either way the site is now seen.
 */
export function countShopAccVisit(memory: ShopAccMemory, sessionAlreadyCounted: boolean, now: number): ShopAccMemory {
  const back = !sessionAlreadyCounted && (memory.lastSeen === 0 || now - memory.lastSeen >= SHOP_ACC_VISIT_GAP_MS);
  return { ...memory, visits: back ? memory.visits + 1 : memory.visits, lastSeen: now };
}

/** The visitor is still here (tab hidden or closed): a later tab within the gap is the same sitting. */
export function touchShopAccMemory(memory: ShopAccMemory, now: number): ShopAccMemory {
  return { ...memory, lastSeen: Math.max(memory.lastSeen, now) };
}

/** The static footer card: Vietnamese site, returning visitors (closing the popup does not hide it). */
export function shouldShowShopAccCard(input: { locale: string; memory: ShopAccMemory | null }): boolean {
  return input.locale === 'vi' && input.memory !== null && input.memory.visits >= SHOP_ACC_MIN_VISITS;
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
