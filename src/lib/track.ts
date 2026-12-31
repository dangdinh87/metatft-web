import { countEvent } from './track-beacon';

/**
 * Counts what visitors do (buttons, copies, filters) as Google Analytics 4 events, next to the page views
 * index.html already sends, and in the site's own counter (track-beacon.ts), which is readable the same day. GA4 → Reports → Engagement → Events lists each name with its count and its number of
 * people, so every action has its own name; `params` only add detail (GA shows those once registered as custom
 * dimensions).
 *
 * Never send what a visitor typed (chat, search, Riot ID): names and ids of the site's own things only.
 * /legal#privacy describes this. window.gtag exists on metatft.cc only (index.html), so local dev, previews and the
 * Worker count nothing.
 */
export const TRACK_EVENTS = [
  // Add to home screen. Installs on iPhone are not reported by Safari: a2hs_launch (opened from the icon) shows them
  'a2hs_show', 'a2hs_close', 'a2hs_click_strip', 'a2hs_click_menu', 'a2hs_installed', 'a2hs_declined', 'a2hs_launch',
  // Comps
  'comp_open', 'comp_copy_code', 'comp_share', 'comp_search', 'offbeat_like',
  // The share picture taken from the Share dialog (`action`: copy / save / send)
  'share_image',
  // From an open comp to the full patch notes; a comp pinned to the top or unpinned (`action`)
  'comp_patch_notes', 'comp_pin',
  // A comp picked from "Vừa xem" in the empty search box
  'comp_recent_open',
  // The cheat sheet saved as a picture (`shape`: wide / tall)
  'cheat_sheet_image',
  // A search no listed comp answers: how often the box fails its user (what was typed is never sent)
  'comp_search_empty',
  // The search box of the header (⌘K): used, no answer, a result opened (`action`: page / emblem / comp / unit / item /
  // trait / augment)
  'site_search', 'site_search_empty', 'site_search_pick',
  'filter_region', 'filter_rank', 'filter_playstyle', 'filter_trait', 'filter_item',
  // Tools
  // `builder_near_*`: a comp suggested by the units on the board, opened or put on the board
  'builder_copy_code', 'builder_share', 'builder_near_open', 'builder_near_load', 'smeech_board_open', 'emblem_share', 'roll_start', 'player_search',
  'player_recent_open', 'player_compare_share', 'player_refresh', 'player_match_filter',
  // Choncc
  'choncc_open', 'choncc_ask',
  // Account shop (Vietnamese site). shop_open = went to shop.metatft.cc (`place`: header / popup / footer / choncc / search)
  'shop_open', 'shop_popup_show', 'shop_popup_close',
  'shop_click_zalo', 'shop_click_telegram',
  // Community and support
  'community_zalo', 'community_discord', 'community_facebook', 'community_tiktok', 'community_youtube',
  'support_coffee', 'support_momo',
] as const;

export type TrackEvent = (typeof TRACK_EVENTS)[number];

type Gtag = (command: 'event', name: TrackEvent, params?: Record<string, string>) => void;

export function track(name: TrackEvent, params?: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    countEvent(name, params);
    (window as Window & { gtag?: Gtag }).gtag?.('event', name, params);
  } catch {
    /* a counter must never break the button */
  }
}
