/**
 * Pages the search palette can open by name. It only knew comps, units and items: "ấn" listed Annie, and no word
 * reached the page that answers "có ấn này chơi đội nào" (31/12/2026).
 */
import { EMBLEM_LAB_LABEL, EMBLEM_LAB_NAV_LABEL } from '../lib/seo/emblem-lab-link';
import type { SiteLang } from '../lib/seo/site-config';
import { normalizeSearch } from '../lib/tft-aliases';
import type { PageTab } from './Navbar';

export interface PalettePage {
  tab: PageTab;
  title: string;
  /** Other words for the page, in any language */
  words?: readonly string[];
}

/** What players type for Emblem Lab besides its name: "ấn", "có ấn", the word in the site's other languages */
export const EMBLEM_LAB_WORDS: readonly string[] = [
  'ấn', 'có ấn', 'theo ấn', 'ghép ấn', 'cầm ấn', 'đội theo ấn', 'emblem', 'emblems', 'emblem lab', 'spat', 'spatula',
  '상징', '紋章', 'エンブレム', '徽章', '转职', 'ตรา', 'emblema', 'emblemas',
];

export const emblemLabPage = (locale: SiteLang): PalettePage => ({
  tab: 'emblemLab',
  title: EMBLEM_LAB_NAV_LABEL[locale],
  words: [EMBLEM_LAB_LABEL[locale], ...EMBLEM_LAB_WORDS],
});

// normalizeSearch keeps Latin letters only: Korean, Japanese, Chinese and Thai compare as typed
const folded = (text: string): string => normalizeSearch(text) || text.trim().toLowerCase();

/** A whole word or name always counts; the start of one from three letters on */
export function matchPages(pages: readonly PalettePage[], query: string): PalettePage[] {
  const q = folded(query);
  if (!q) return [];
  return pages.filter((page) =>
    [page.title, ...(page.words ?? [])].some((name) => {
      const n = folded(name);
      return n === q || (q.length >= 3 && n.startsWith(q));
    })
  );
}

/**
 * The query is the page's own name, not the start of something else: Enter opens the page before any comp. Two letters
 * count only as typed ("ấn"): "an" is also the start of Annie.
 */
export function isPageName(page: PalettePage, query: string): boolean {
  const q = folded(query);
  const typed = query.trim().toLowerCase().normalize('NFC');
  return [page.title, ...(page.words ?? [])].some((name) => folded(name) === q && (q.length > 2 || name.toLowerCase() === typed));
}

/** "ấn", "ấn jazz", "Jazz Emblem": the reader wants emblems, so they come before the items that only contain the letters */
export const asksForEmblem = (query: string): boolean =>
  /^an( |$)|(^| )emblem\w*( |$)/.test(normalizeSearch(query)) || /상징|紋章|エンブレム|徽章|(^|\s)ตรา/.test(query);
