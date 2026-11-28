/**
 * Article registry. To publish an article:
 *   1. add src/content/articles/posts/{slug}.ts exporting the Markdown body (see article-markdown.ts)
 *   2. add its metadata below and a loader in BODY_LOADERS
 * Newest first is not required; ARTICLES is sorted by date. See docs/articles-guide.md.
 */
import type { ArticleCategory, ArticleMeta } from './article-types';

const RIOT_NEWS = 'https://teamfighttactics.leagueoflegends.com/vi-vn/news';

const ENTRIES: ArticleMeta[] = [
  {
    slug: 'ban-cap-nhat-dtcl-18-7',
    title: 'Bản cập nhật ĐTCL 18.7: tóm tắt thay đổi tướng, tộc/hệ và nâng cấp',
    description:
      'Tóm tắt ĐTCL 18.7: Kennen sang Tinh Nghịch, Ivern sang Thần Rừng, reroll Kobuko trở lại, Búa Rèn không đổi ngược và các thay đổi nâng cấp.',
    category: 'patch',
    publishedAt: '2026-11-18',
    coversDate: '2026-11-17',
    cover: '/art/news/ban-cap-nhat-dtcl-18-7.webp',
    coverLabel: 'Cập nhật ĐTCL 18.7',
    patch: '18.7',
    tags: ['18.7', 'Mùa 18', 'cân bằng'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 18.7 (Riot Games)', url: `${RIOT_NEWS}/game-updates/teamfight-tactics-patch-18-7/` }],
  },
  {
    slug: 'dtcl-mua-19-nhac-hoi-muon-mau',
    title: 'ĐTCL Mùa 19 Nhạc Hội Muôn Màu: tộc/hệ, cơ chế mở khóa và ngày ra mắt',
    description:
      'Tổng quan ĐTCL Mùa 19 Nhạc Hội Muôn Màu: 94 tướng, 32 tướng mở khóa, Nhiệm Vụ Kim Cương, các ban nhạc K/DA, Pentakill, True Damage và ngày ra mắt 2/12.',
    category: 'set',
    publishedAt: '2026-11-18',
    coversDate: '2026-11-17',
    cover: '/art/news/dtcl-mua-19-nhac-hoi-muon-mau.webp',
    coverLabel: 'ĐTCL Mùa 19',
    patch: '19.1',
    tags: ['Mùa 19', 'Nhạc Hội Muôn Màu', 'tộc/hệ'],
    sources: [{ title: 'Tổng Quan ĐTCL Mùa 19: Nhạc Hội Muôn Màu (Riot Games)', url: `${RIOT_NEWS}/media/tft-set-19-prismatic-tour-overview/` }],
  },
  {
    slug: 'cach-doc-tier-list-doi-hinh-dtcl',
    title: 'Cách đọc tier list đội hình ĐTCL: hạng trung bình, top 4 và bậc S–D',
    description:
      'Tier list đội hình ĐTCL của MetaTFT được tính thế nào: hạng trung bình, tỉ lệ top 4, cách xếp bậc S, A, B, C và cách lọc theo rank, khu vực.',
    category: 'guide',
    publishedAt: '2026-11-28',
    cover: '/art/ambient/set18-1320.webp',
    coverLabel: 'Cách đọc tier list',
    tags: ['hướng dẫn', 'tier list'],
  },
  {
    slug: 'ban-cap-nhat-dtcl-18-1',
    title: 'Bản cập nhật ĐTCL 18.1: ra mắt Mùa 18, Tinh Linh và Vòng Đi Chợ',
    description:
      'Tóm tắt ĐTCL 18.1: cơ chế Tinh Linh, Vòng Đi Chợ trở lại, tướng giữ mục tiêu sau khống chế, Nâng Cấp và Tạo Tác thay máu, giảm Quái Rừng (7).',
    category: 'patch',
    publishedAt: '2026-11-28',
    coversDate: '2026-08-25',
    cover: '/art/news/ban-cap-nhat-dtcl-18-1.webp',
    coverLabel: 'Cập nhật ĐTCL 18.1',
    patch: '18.1',
    tags: ['ĐTCL 18.1', 'Mùa 18', 'Đại Ngàn Kỳ Bí', 'Tinh Linh', 'Nâng Cấp', 'Tạo Tác'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 18.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-1' }],
  },
  {
    slug: 'ban-cap-nhat-dtcl-18-2',
    title: 'Bản cập nhật ĐTCL 18.2: tóm tắt thay đổi tướng, tộc/hệ và trang bị',
    description:
      'Tóm tắt ĐTCL 18.2: XP lên cấp 8-10 giảm 4, Tinh Linh Giao Tranh rẻ hơn, tăng Gai Đen và Thợ Săn, giảm Người Đá và Mặt Trời, gần hết tướng 5 vàng được tăng.',
    category: 'patch',
    publishedAt: '2026-11-28',
    coversDate: '2026-09-09',
    cover: '/art/news/ban-cap-nhat-dtcl-18-2.webp',
    coverLabel: 'Cập nhật ĐTCL 18.2',
    patch: '18.2',
    tags: ['ĐTCL 18.2', 'Mùa 18', 'Đại Ngàn Kỳ Bí', 'Tinh Linh', 'Tướng', 'Trang bị'],
    sources: [{ title: 'Đấu Trường Chân Lý phiên bản 18.2 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-2' }],
  },
  {
    slug: 'ban-cap-nhat-dtcl-18-3',
    title: 'Bản cập nhật ĐTCL 18.3: tóm tắt thay đổi tướng, tộc/hệ và trang bị',
    description:
      'Tóm tắt ĐTCL 18.3: giảm Hoa Linh và mốc cao Thợ Săn, Vệ Quân; tăng Warwick, Sói Hắc Ám, Karma; Veigar và Ornn 3 sao bị hãm; sửa lỗi mất quái PvE.',
    category: 'patch',
    publishedAt: '2026-11-28',
    coversDate: '2026-09-22',
    cover: '/art/news/ban-cap-nhat-dtcl-18-3.webp',
    coverLabel: 'Cập nhật ĐTCL 18.3',
    patch: '18.3',
    tags: ['ĐTCL 18.3', 'Mùa 18', 'Đại Ngàn Kỳ Bí', 'Quái Rừng', 'Tướng', 'Nâng Cấp'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 18.3 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-3' }],
  },
  {
    slug: 'ban-cap-nhat-dtcl-18-4',
    title: 'Bản cập nhật ĐTCL 18.4: tóm tắt thay đổi tướng, tộc/hệ và trang bị',
    description:
      'ĐTCL 18.4: giao tranh ngắn hơn 2 giây, reroll Mặt Trời với Xayah, Rakan, Varus được tăng, Veigar bị giảm, Ấn Thần Rừng yếu đi, mốc cao Hoa Linh mạnh lên.',
    category: 'patch',
    publishedAt: '2026-11-28',
    coversDate: '2026-10-06',
    cover: '/art/news/ban-cap-nhat-dtcl-18-4.webp',
    coverLabel: 'Cập nhật ĐTCL 18.4',
    patch: '18.4',
    tags: ['ĐTCL', 'Mùa 18', '18.4', 'bản cập nhật', 'cân bằng'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 18.4 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-4' }],
  },
  {
    slug: 'ban-cap-nhat-dtcl-18-5',
    title: 'Bản cập nhật ĐTCL 18.5: tóm tắt thay đổi tướng, tộc/hệ và bản 18.5B',
    description:
      'ĐTCL 18.5: Azir bị giảm cùng Gai Đen và Thực Vật, Soraka, Morgana, Taric được tăng, Nâng Cấp ra hợp hướng SMCK/SMPT; bản 18.5B giảm hồi máu Bụi Gai Đỏ.',
    category: 'patch',
    publishedAt: '2026-11-28',
    coversDate: '2026-10-20',
    cover: '/art/news/ban-cap-nhat-dtcl-18-5.webp',
    coverLabel: 'Cập nhật ĐTCL 18.5',
    patch: '18.5',
    tags: ['ĐTCL', 'Mùa 18', '18.5', '18.5B', 'bản cập nhật', 'cân bằng'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 18.5 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-5' }],
  },
  {
    slug: 'ban-cap-nhat-dtcl-18-6',
    title: 'Bản cập nhật ĐTCL 18.6: client độc lập, thay đổi tướng và tộc/hệ',
    description:
      'ĐTCL 18.6: client độc lập ra mắt, Linh Thú mới thôi dùng chung với LMHT từ 19.1, Hoa Linh và Tinh Nghịch mốc cao được tăng, Thần Rừng (9) bị giảm.',
    category: 'patch',
    publishedAt: '2026-11-28',
    coversDate: '2026-11-03',
    cover: '/art/news/ban-cap-nhat-dtcl-18-6.webp',
    coverLabel: 'Cập nhật ĐTCL 18.6',
    patch: '18.6',
    tags: ['ĐTCL', 'Mùa 18', '18.6', 'bản cập nhật', 'client độc lập', 'Tactician\'s Crown'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 18.6 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-6' }],
  },
  {
    slug: 'dtcl-macos-client-moi-va-nhiem-vu-tri-an',
    title: 'ĐTCL client mới và macOS: lộ trình, hé lộ Mùa 19 và quà tri ân 19.1',
    description:
      'Client ĐTCL độc lập ra mắt bản 18.6, macOS trở lại, True Damage hai mặt đĩa ở Mùa 19 và quà 19.1: 500 Kỉ Vật Kho Báu, Tí Nị Thần Thoại.',
    category: 'news',
    publishedAt: '2026-11-28',
    coversDate: '2026-11-02',
    cover: '/art/news/dtcl-macos-client-moi-va-nhiem-vu-tri-an.webp',
    coverLabel: 'Client ĐTCL mới',
    patch: '18.6',
    tags: ['Client ĐTCL', 'macOS', 'Mùa 19', 'Phần thưởng', 'Unreal'],
    sources: [{ title: 'ĐNPT ĐTCL: macOS, Client, Hé Lộ Mùa Tiếp Theo & Nhiệm Vụ Tri Ân (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/dev/new-client-set-19-tease-and-compensation-rewards' }],
  },
  {
    slug: 'dtcl-mua-18-dai-ngan-ky-bi',
    title: 'ĐTCL Mùa 18 Đại Ngàn Kỳ Bí: tổng quan Tinh Linh, tộc/hệ và tướng',
    description:
      'Tổng quan ĐTCL Mùa 18 Đại Ngàn Kỳ Bí: cơ chế Tinh Linh, các tộc/hệ Hoa Linh, Quái Rừng, Thần Rừng, cùng Lux Thế Thần và Ivern Thụ Thần.',
    category: 'set',
    publishedAt: '2026-11-28',
    coversDate: '2026-07-27',
    cover: '/art/news/dtcl-mua-18-dai-ngan-ky-bi.webp',
    coverLabel: 'Mùa 18 Đại Ngàn Kỳ Bí',
    patch: '18.1',
    tags: ['Mùa 18', 'Đại Ngàn Kỳ Bí', 'Tinh Linh', 'Tộc/Hệ', 'Lux'],
    sources: [{ title: 'Tổng Quan Đại Ngàn Kỳ Bí (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/enchanted-wilds-overview' }],
  },
  {
    slug: 'hoi-dap-dtcl-chuyen-sang-unreal',
    title: 'Hỏi đáp ĐTCL chuyển sang Unreal: tài khoản, cài đặt, cấu hình',
    description:
      'ĐTCL chuyển từ Hextech sang Unreal từ Mùa 18: không cần tài khoản mới, cài đặt bị đặt lại, RP và vật phẩm giữ nguyên, cấu hình tối thiểu Windows 10.',
    category: 'news',
    publishedAt: '2026-11-28',
    coversDate: '2026-06-12',
    cover: '/art/news/hoi-dap-dtcl-chuyen-sang-unreal.webp',
    coverLabel: 'ĐTCL lên Unreal',
    tags: ['Unreal', 'Mùa 18', 'Client ĐTCL', 'Cấu hình', 'Hỏi đáp'],
    sources: [{ title: 'Câu Hỏi Thường Gặp Về Việc ĐTCL Chuyển Sang Unreal (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/faq-tft-unreal-migration' }],
  },
];

/** Bodies load on demand (separate chunks in the browser, inlined in the Worker bundle). */
const BODY_LOADERS: Record<string, () => Promise<{ default: string }>> = {
  'ban-cap-nhat-dtcl-18-7': () => import('./posts/ban-cap-nhat-dtcl-18-7'),
  'dtcl-mua-19-nhac-hoi-muon-mau': () => import('./posts/dtcl-mua-19-nhac-hoi-muon-mau'),
  'cach-doc-tier-list-doi-hinh-dtcl': () => import('./posts/cach-doc-tier-list-doi-hinh-dtcl'),
  'ban-cap-nhat-dtcl-18-1': () => import('./posts/ban-cap-nhat-dtcl-18-1'),
  'ban-cap-nhat-dtcl-18-2': () => import('./posts/ban-cap-nhat-dtcl-18-2'),
  'ban-cap-nhat-dtcl-18-3': () => import('./posts/ban-cap-nhat-dtcl-18-3'),
  'ban-cap-nhat-dtcl-18-4': () => import('./posts/ban-cap-nhat-dtcl-18-4'),
  'ban-cap-nhat-dtcl-18-5': () => import('./posts/ban-cap-nhat-dtcl-18-5'),
  'ban-cap-nhat-dtcl-18-6': () => import('./posts/ban-cap-nhat-dtcl-18-6'),
  'dtcl-macos-client-moi-va-nhiem-vu-tri-an': () => import('./posts/dtcl-macos-client-moi-va-nhiem-vu-tri-an'),
  'dtcl-mua-18-dai-ngan-ky-bi': () => import('./posts/dtcl-mua-18-dai-ngan-ky-bi'),
  'hoi-dap-dtcl-chuyen-sang-unreal': () => import('./posts/hoi-dap-dtcl-chuyen-sang-unreal'),
};

const orderDate = (a: ArticleMeta) => a.coversDate || a.publishedAt;

/** Newest first (by the date the article covers); ties keep their order in ENTRIES. */
export const ARTICLES: readonly ArticleMeta[] = ENTRIES.map((a, i) => ({ a, i }))
  .sort((x, y) => orderDate(y.a).localeCompare(orderDate(x.a)) || x.i - y.i)
  .map(({ a }) => a);

const BY_SLUG = new Map(ARTICLES.map((a) => [a.slug, a]));

export const ARTICLE_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,100}$/;

export function articleBySlug(slug: string): ArticleMeta | undefined {
  return BY_SLUG.get(slug);
}

export function articlesInCategory(category: ArticleCategory | null): readonly ArticleMeta[] {
  return category ? ARTICLES.filter((a) => a.category === category) : ARTICLES;
}

/** Markdown body, or null for an unknown slug. */
export async function loadArticleBody(slug: string): Promise<string | null> {
  const load = BODY_LOADERS[slug];
  if (!load) return null;
  return (await load()).default;
}

/** Up to `limit` other articles: same category first, then newest. */
export function relatedArticles(slug: string, limit = 3): ArticleMeta[] {
  const self = BY_SLUG.get(slug);
  const others = ARTICLES.filter((a) => a.slug !== slug);
  if (!self) return others.slice(0, limit);
  const same = others.filter((a) => a.category === self.category);
  return [...same, ...others.filter((a) => a.category !== self.category)].slice(0, limit);
}

/** Absolute URL for a cover (OG image, JSON-LD). */
export function absoluteCover(cover: string, origin: string): string {
  return /^https?:\/\//.test(cover) ? cover : `${origin}${cover}`;
}
