/**
 * When the "shop acc ĐTCL" footer card may show (owner 10/12/2026: "làm logic show cho hợp lý").
 * Pure rules; storage and React live in components/support/shop-acc-banner.tsx.
 *
 *  - Vietnamese site, opened from Vietnam only: the shop answers on a Vietnamese Zalo number.
 *  - Card and popup: returning visitors only (owner 15/12/2026: "không xuất hiện liền làm user khó chịu, user nào quay lại đã"):
 *    a visit is a return after SHOP_ACC_VISIT_GAP_MS away from the site, so reloads, extra pages and extra
 *    tabs of the same sitting never count up.
 */

/** The shop itself: every account with its pictures and price (owner 31/12/2026: "cần action dẫn sang trang") */
export const SHOP_ACC_URL = 'https://shop.metatft.cc/';
export const SHOP_ACC_ZALO_URL = 'https://zalo.me/0977963775';

export const SHOP_ACC_MIN_VISITS = 2;
/** Away this long, then back = a new visit (the usual analytics session gap). */
export const SHOP_ACC_VISIT_GAP_MS = 30 * 60 * 1000;

/** What the browser remembers (localStorage). */
export interface ShopAccMemory {
  visits: number;
  /** Epoch ms the site was last open in this browser; 0 = unknown. */
  lastSeen: number;
}

export const EMPTY_SHOP_ACC_MEMORY: ShopAccMemory = { visits: 0, lastSeen: 0 };

/** Reads stored JSON defensively: anything malformed counts as a fresh browser. */
export function parseShopAccMemory(raw: string | null): ShopAccMemory {
  if (!raw) return EMPTY_SHOP_ACC_MEMORY;
  try {
    const v = JSON.parse(raw) as Partial<ShopAccMemory>;
    const visits = Number.isFinite(v.visits) && (v.visits as number) > 0 ? Math.floor(v.visits as number) : 0;
    const lastSeen = Number.isFinite(v.lastSeen) && (v.lastSeen as number) > 0 ? (v.lastSeen as number) : 0;
    // Stored before 15/12/2026, when every tab counted: the count is not trusted, one real return is asked again
    return { visits: lastSeen ? visits : Math.min(visits, 1), lastSeen };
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

/**
 * Who may see the shop at all (owner 31/12/2026: "nước ngoài ko show"; 01/01/2027: "chỉ ip việt hiện"): the Vietnamese
 * site opened from a Vietnamese IP. `country` is null when unknown (Tor, no cookie, crawlers): the shop stays hidden.
 * Local dev has no Worker cookie: run `document.cookie = 'mt_cc=VN'` and reload to see it.
 */
export function shopAccVisible(locale: string, country: string | null): boolean {
  return locale === 'vi' && country === 'VN';
}

/** The corner popup, once shown, stays away this long whatever the visitor does with it. */
export const SHOP_ACC_POPUP_REST_MS = 14 * 24 * 60 * 60 * 1000;

/** The popup: returning visitors, and not within SHOP_ACC_POPUP_REST_MS of the last time (`shownAt`, 0 = never). */
export function shouldShowShopAccPopup(input: { visible: boolean; memory: ShopAccMemory | null; shownAt: number; now: number }): boolean {
  return (
    input.visible &&
    input.memory !== null &&
    input.memory.visits >= SHOP_ACC_MIN_VISITS &&
    input.now - input.shownAt >= SHOP_ACC_POPUP_REST_MS
  );
}

/** The footer card: visitors who may see the shop, once they return. */
export function shouldShowShopAccCard(input: { visible: boolean; memory: ShopAccMemory | null }): boolean {
  return input.visible && input.memory !== null && input.memory.visits >= SHOP_ACC_MIN_VISITS;
}
