/**
 * Pages the search boxes can open by name. ⌘K only knew comps, units and items, then four pages: "bài dị", "bảng xếp
 * hạng" or "sổ tay" found nothing while its own placeholder promised tools, and "luyện roll" listed reroll comps
 * (31/12/2026: 19 of 34 page names typed the way players say them came back empty).
 *
 * A section with an address of its own is a page here too: a topic of the cheat sheet, the champions of one cost, the
 * augments of one tier.
 */
import { tx } from '../lib/i18n/tx';
import { EMBLEM_LAB_LABEL, EMBLEM_LAB_NAV_LABEL } from '../lib/seo/emblem-lab-link';
import type { SiteLang } from '../lib/seo/site-config';
import { buildSitePath, type SiteRoute } from '../lib/seo/site-routes';
import { SHOP_ACC_URL } from '../lib/shop-acc-banner-rules';
import { SMEECH_ID } from '../lib/smeech/smeech-id';
import { normalizeSearch } from '../lib/tft-aliases';
import { editDistanceWithin } from './comps/comp-search';

export interface PalettePage {
  id: string;
  title: string;
  /** Where it opens: a path of the site, or another site's address */
  href: string;
  /** Small print after the title: the page a section belongs to, the other site's name, where it works */
  within?: string;
  /** Other words for the page, in any language */
  words?: readonly string[];
  /** Offered before anything is typed */
  quick?: boolean;
}

export const isOutsidePage = (page: PalettePage): boolean => /^https?:/.test(page.href);

/** What players type for Emblem Lab besides its name: "ấn", "có ấn", the word in the site's other languages */
export const EMBLEM_LAB_WORDS: readonly string[] = [
  'ấn', 'có ấn', 'theo ấn', 'ghép ấn', 'cầm ấn', 'đội theo ấn', 'emblem', 'emblems', 'emblem lab', 'spat', 'spatula',
  '상징', '紋章', 'エンブレム', '徽章', '转职', 'ตรา', 'emblema', 'emblemas',
];

export interface SitePageContext {
  locale: SiteLang;
  setNumber: number;
  emblemLab: boolean;
  /** Roll Academy has no phone version, and says so before the tap */
  isPhone: boolean;
  /** The account shop is for visitors in Vietnam */
  shop: boolean;
}

/** The address of a cost's champions and of a tier's augments on the list pages (DatabasePage reads them) */
export const costHash = (cost: number): string => `cost-${cost}`;
export const AUGMENT_TIER_HASH = { 1: 'silver', 2: 'gold', 3: 'prismatic' } as const;

/** Every page of the menu and the footer, and the sections people ask for by name. Titles are the menu's own. */
export function sitePages({ locale, setNumber, emblemLab, isPhone, shop }: SitePageContext): PalettePage[] {
  const at = (route: Omit<SiteRoute, 'lang'>, hash = ''): string => `${buildSitePath({ ...route, lang: locale }).pathname}${hash && `#${hash}`}`;
  const hub = (name: NonNullable<SiteRoute['hub']>, hash = '') => at({ tab: 'database', detail: null, hub: name }, hash);
  const sheet = tx('Cheat sheet', 'Sổ Tay');
  const topic = (id: string, title: string, words: string[]): PalettePage => ({ id: `sheet-${id}`, title, within: sheet, href: hub('cheat-sheet', id), words });

  return [
    { id: 'comps', title: tx('Comps', 'Đội Hình'), href: at({ tab: 'comps', detail: null }), words: ['tier list', 'bảng đội hình', 'đội hình meta', 'xếp hạng đội hình', 'meta', 'comps', 'trang chủ', 'home'] },
    { id: 'offbeat', title: tx('Offbeat', 'Bài Dị'), quick: true, href: at({ tab: 'comps', detail: null, offbeat: true }), words: ['đội hình dị', 'đội dị', 'bài lạ', 'giáo án dị', 'offbeat', 'off meta'] },
    { id: 'explorer', title: tx('Stats', 'Thống kê'), quick: true, href: at({ tab: 'explorer', detail: null }), words: ['số liệu', 'stats', 'explorer', 'tỉ lệ thắng', 'win rate'] },
    { id: 'builder', title: tx('Team Builder', 'Xếp bài'), quick: true, href: at({ tab: 'builder', detail: null }), words: ['xếp đội', 'xếp đội hình', 'ráp đội', 'ráp bài', 'lên đội hình', 'mã đội hình', 'team builder', 'builder', 'team planner'] },
    ...(emblemLab
      ? [{ id: 'emblemLab', title: EMBLEM_LAB_NAV_LABEL[locale], quick: true, href: at({ tab: 'emblemLab', detail: null }), words: [EMBLEM_LAB_LABEL[locale], ...EMBLEM_LAB_WORDS] }]
      : []),
    { id: 'rollAcademy', title: tx('Roll Academy', 'Luyện roll'), within: isPhone ? tx('On a computer only', 'Chỉ có trên máy tính') : undefined, href: at({ tab: 'rollAcademy', detail: null }), words: ['tập roll', 'học roll', 'mô phỏng roll', 'luyện tập', 'luyện d', 'roll simulator', 'rolldown'] },
    { id: 'cheat-sheet', title: sheet, quick: true, href: hub('cheat-sheet'), words: ['cẩm nang', 'cheat sheet', 'cheatsheet', 'bảng tra', 'tra nhanh'] },
    topic('odds', tx('Shop odds and XP', 'Tỉ lệ ra tướng và XP'), ['tỉ lệ', 'tỷ lệ', 'tỉ lệ roll', 'tỷ lệ roll', 'tỉ lệ shop', 'tỷ lệ ra tướng', 'tỉ lệ tướng', 'tỉ lệ cửa hàng', 'kinh nghiệm', 'xp', 'exp', 'lên cấp', 'odds', 'shop odds', 'roll odds']),
    topic('gold', tx('Gold and health', 'Vàng và máu'), ['kinh tế', 'lãi', 'tiền lãi', 'chuỗi thắng', 'chuỗi thua', 'mất máu', 'economy', 'interest', 'streak']),
    topic('rounds', tx('Rounds', 'Lịch vòng đấu'), ['vòng đấu', 'các vòng', 'rounds', 'stage']),
    topic('augments', tx('Augment tiers', 'Tỉ lệ bậc Lõi'), ['tỉ lệ lõi', 'tỷ lệ lõi', 'augment odds']),
    topic('encounters', tx('Encounters', 'Kỳ ngộ'), ['encounter']),
    topic('orbs', tx('Loot orbs', 'Quả cầu'), ['cầu vàng', 'orb', 'orbs', 'loot']),
    topic('pve', tx('PvE drops', 'Đánh quái'), ['quái', 'rồng', 'krug', 'pve']),
    topic('carousels', tx('Carousels', 'Đi chợ'), ['vòng xoay', 'chợ', 'carousel']),
    { id: 'champions', title: tx('Champions', 'Tướng'), href: hub('champions'), words: ['danh sách tướng', 'champions', 'champion', 'units'] },
    ...[1, 2, 3, 4, 5].map((cost) => ({
      id: `cost-${cost}`,
      title: tx('{n}-cost champions', 'Tướng {n} vàng', { n: cost }),
      href: hub('champions', costHash(cost)),
      words: [`${cost} vàng`, `tướng ${cost} tiền`, `${cost} tiền`, `${cost} cost`, `${cost} costs`],
    })),
    { id: 'items', title: tx('Items', 'Trang Bị'), href: hub('items'), words: ['đồ', 'ghép đồ', 'công thức', 'công thức đồ', 'bảng ghép đồ', 'ghép trang bị', 'lên đồ', 'items', 'item', 'recipes', 'item cheat sheet'] },
    { id: 'artifacts', title: tx('Artifacts & radiants', 'Tạo Tác & Ánh Sáng'), href: hub('artifacts'), words: ['tạo tác', 'đồ tạo tác', 'trang bị tạo tác', 'đồ ornn', 'artifacts', 'artifact'] },
    { id: 'radiant-items', title: tx('Radiant items', 'Trang bị Ánh Sáng'), href: hub('radiant-items'), words: ['đồ ánh sáng', 'ánh sáng', 'radiant', 'radiants'] },
    { id: 'traits', title: tx('Traits', 'Tộc/Hệ'), href: hub('traits'), words: ['tộc hệ', 'tộc', 'hệ', 'tộc và hệ', 'traits', 'trait', 'synergy'] },
    { id: 'augments', title: tx('Augments', 'Lõi Nâng Cấp'), href: hub('augments'), words: ['lõi', 'các lõi', 'danh sách lõi', 'nâng cấp', 'augments', 'augment'] },
    ...([
      [3, tx('Prismatic augments', 'Lõi Kim Cương'), ['lõi đa sắc', 'kim cương', 'prismatic', 'prismatic augment']],
      [2, tx('Gold augments', 'Lõi Vàng'), ['gold augment']],
      [1, tx('Silver augments', 'Lõi Bạc'), ['silver augment']],
    ] as const).map(([tier, title, words]) => ({ id: `augments-${AUGMENT_TIER_HASH[tier]}`, title, href: hub('augments', AUGMENT_TIER_HASH[tier]), words })),
    { id: 'universe', title: tx('Universe', 'Vũ Trụ ĐTCL'), href: hub('universe'), words: ['linh thú', 'sân đấu', 'chưởng lực', 'chế độ chơi', 'tacticians', 'little legends', 'arena'] },
    ...(setNumber === 19
      ? [
          { id: 'smeech', title: tx('Unlock Smeech', 'Mở Khóa Smeech'), href: at({ tab: 'database', detail: { kind: 'unit', id: SMEECH_ID } }), words: ['cách mở smeech', 'mở smeech'] },
          { id: 'unlocks', title: tx('Set 19 champion unlocks', 'Mở khóa tướng Mùa 19'), href: at({ tab: 'comps', detail: null, set19: true }, 'mo-khoa'), words: ['mở khóa', 'tướng mở khóa', 'cách mở khóa', 'điều kiện mở khóa', 'unlock', 'unlocks', 'mùa 19', 'set 19'] },
        ]
      : []),
    { id: 'lookup', title: tx('Match history', 'Lịch Sử Đấu'), href: at({ tab: 'players', detail: null }), words: ['tra cứu', 'người chơi', 'tìm người chơi', 'soi acc', 'lịch sử', 'hồ sơ', 'players', 'player lookup', 'profile'] },
    { id: 'ladder', title: tx('Leaderboard', 'Bảng Xếp Hạng'), href: at({ tab: 'players', detail: null, leaderboard: true }), words: ['bxh', 'xếp hạng', 'thách đấu', 'top server', 'leaderboards', 'ladder', 'challenger'] },
    { id: 'news', title: tx('News', 'Tin Tức'), href: at({ tab: 'comps', detail: null, news: { slug: null } }), words: ['cập nhật', 'bản cập nhật', 'bản vá', 'phiên bản', 'patch', 'patch notes', 'patchnote', 'news'] },
    { id: 'faq', title: tx('FAQ', 'Câu hỏi thường gặp'), href: at({ tab: 'comps', detail: null, faq: true }), words: ['hỏi đáp', 'câu hỏi'] },
    { id: 'contact', title: tx('Contact', 'Liên hệ'), href: at({ tab: 'comps', detail: null, contact: true }), words: ['góp ý', 'báo lỗi', 'nhóm zalo', 'zalo', 'discord', 'facebook', 'support', 'feedback'] },
    ...(shop ? [{ id: 'shop', title: 'Shop Acc', within: 'shop.metatft.cc', href: SHOP_ACC_URL, words: ['mua acc', 'bán acc', 'shop', 'acc', 'mua tài khoản', 'tài khoản'] }] : []),
  ];
}

// normalizeSearch keeps Latin letters only: Korean, Japanese, Chinese and Thai compare as typed
const folded = (text: string): string => normalizeSearch(text) || text.trim().toLowerCase();
const namesOf = (page: PalettePage): string[] => [page.title, ...(page.words ?? [])].map(folded);

/** A patch number ("19.2") is asked of the patch notes */
const PATCH_NUMBER = /^\d{2}\.\d{1,2}[a-z]?$/i;

/**
 * Pages the query names, exact names first: a whole word or name always counts, the start of one from three letters on.
 * With none of those, a page whose name sits whole in a longer query ("tỉ lệ roll cấp 8"), then one slip of the finger
 * in six letters ("bang xep hag"). `sentence` false leaves both out: the query names a champion or an item as well.
 */
export function matchPages(pages: readonly PalettePage[], query: string, sentence = true): PalettePage[] {
  const q = folded(query);
  if (!q) return [];
  if (PATCH_NUMBER.test(query.trim())) return pages.filter((p) => p.id === 'news');
  const exact = pages.filter((p) => namesOf(p).includes(q));
  const started = q.length < 3 ? [] : pages.filter((p) => !exact.includes(p) && namesOf(p).some((n) => n.startsWith(q) || (q.includes(' ') && ` ${n}`.includes(` ${q}`))));
  if (exact.length + started.length > 0) return [...exact, ...started].slice(0, 4);
  if (!sentence) return [];

  // The longest name inside the sentence says most about it
  const held = pages
    .map((page) => ({ page, len: Math.max(0, ...namesOf(page).filter((n) => n.includes(' ') && ` ${q} `.includes(` ${n} `)).map((n) => n.length)) }))
    .filter((x) => x.len > 0)
    .sort((a, b) => b.len - a.len);
  if (held.length > 0) return held.slice(0, 2).map((x) => x.page);

  const typed = q.replace(/ /g, '');
  const slips = Math.min(2, Math.floor(typed.length / 6));
  if (slips === 0) return [];
  return pages.filter((p) => namesOf(p).some((n) => editDistanceWithin(typed, n.replace(/ /g, ''), slips) <= slips)).slice(0, 2);
}

/**
 * The query is the page's own name, not the start of something else: Enter opens the page before any comp. Two letters
 * count only as typed ("ấn"): "an" is also the start of Annie.
 */
export function isPageName(page: PalettePage, query: string): boolean {
  const q = folded(query);
  const typed = query.trim().toLowerCase().normalize('NFC');
  if (PATCH_NUMBER.test(query.trim())) return page.id === 'news';
  return [page.title, ...(page.words ?? [])].some((name) => folded(name) === q && (q.length > 2 || name.toLowerCase() === typed));
}

/** "ấn", "ấn jazz", "Jazz Emblem": the reader wants emblems, so they come before the items that only contain the letters */
export const asksForEmblem = (query: string): boolean =>
  /^an( |$)|(^| )emblem\w*( |$)/.test(normalizeSearch(query)) || /상징|紋章|エンブレム|徽章|(^|\s)ตรา/.test(query);
