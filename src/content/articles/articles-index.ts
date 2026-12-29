/**
 * Article registry. To publish an article:
 *   1. add src/content/articles/posts/{slug}.ts exporting the Markdown body (see article-markdown.ts)
 *   2. add its metadata below and a loader in BODY_LOADERS
 * Newest first is not required; ARTICLES is sorted by date. See docs/articles-guide.md.
 */
import type { ArticleCategory, ArticleMeta, LocalizedArticleMeta } from './article-types';
import type { SiteLang } from '../../lib/seo/site-config';
import { ARTICLE_TRANSLATIONS, LOCALIZED_BODY_LOADERS, LOCALIZED_META_LOADERS } from './i18n';

const RIOT_NEWS = 'https://teamfighttactics.leagueoflegends.com/vi-vn/news';

const ENTRIES: ArticleMeta[] = [
  {
    slug: 'ban-cap-nhat-dtcl-19-2',
    title: 'Bản cập nhật ĐTCL 19.2: giảm Gragas, Jax, Seraphine, tướng 5 vàng 3 sao dọn sàn',
    description:
      'Tóm tắt ĐTCL 19.2: giảm Gragas, Jax, Seraphine, Akali K/DA; tướng 5 vàng 3 sao lên 8.000 sát thương; buff Pháp Sư, Heartsteel, True Damage, Jazz làm lại.',
    category: 'patch',
    publishedAt: '2026-12-16',
    coversDate: '2026-12-15',
    cover: '/art/news/ban-cap-nhat-dtcl-19-2.webp',
    coverLabel: 'Cập nhật ĐTCL 19.2',
    patch: '19.2',
    tags: ['ĐTCL 19.2', 'Mùa 19', 'Nhạc Hội Muôn Màu', 'cân bằng', 'Nâng Cấp', 'Trang bị'],
    sources: [
      { title: 'Đấu Trường Chân Lý - Bản Cập Nhật 19.2 (Riot Games)', url: `${RIOT_NEWS}/game-updates/teamfight-tactics-patch-19-2/` },
      { title: 'Teamfight Tactics patch 19.2 (Riot Games, tiếng Anh)', url: 'https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/' },
    ],
  },
  {
    slug: 'ban-cap-nhat-dtcl-19-1',
    title: 'Bản cập nhật ĐTCL 19.1: ra mắt Mùa 19, luật mở khóa và làm lại trang bị',
    description:
      'Tóm tắt ĐTCL 19.1: luật mở khóa tướng, Nhiệm Vụ Kim Cương, XP cấp 8 lên 60, bỏ Vòng Đi Chợ 2/3 vàng, Kỳ Ngộ mới, làm lại Kiếm Tử Thần, Rabadon, Bùa Xanh.',
    category: 'patch',
    publishedAt: '2026-12-02',
    coversDate: '2026-12-01',
    cover: '/art/news/ban-cap-nhat-dtcl-19-1.webp',
    coverLabel: 'Cập nhật ĐTCL 19.1',
    patch: '19.1',
    tags: ['ĐTCL 19.1', 'Mùa 19', 'Nhạc Hội Muôn Màu', 'mở khóa', 'Nâng Cấp', 'Trang bị'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 19.1 (Riot Games)', url: `${RIOT_NEWS}/game-updates/teamfight-tactics-patch-19-1/` }],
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
    slug: 'dtcl-macos-client-moi-va-nhiem-vu-tri-an',
    title: 'ĐTCL client mới và macOS: lộ trình, hé lộ Mùa 19 và quà tri ân 19.1',
    description:
      'Client ĐTCL độc lập ra mắt bản 18.6, macOS trở lại, True Damage hai mặt đĩa ở Mùa 19 và quà 19.1: 500 Kỉ Vật Kho Báu, Tí Nị Thần Thoại.',
    category: 'news',
    publishedAt: '2026-11-28',
    coversDate: '2026-11-03',
    cover: '/art/news/dtcl-macos-client-moi-va-nhiem-vu-tri-an.webp',
    coverLabel: 'Client ĐTCL mới',
    patch: '19.1',
    tags: ['Client ĐTCL', 'macOS', 'Mùa 19', 'Phần thưởng', 'Unreal'],
    sources: [{ title: 'ĐNPT ĐTCL: macOS, Client, Hé Lộ Mùa Tiếp Theo & Nhiệm Vụ Tri Ân (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/dev/new-client-set-19-tease-and-compensation-rewards' }],
  },
  {
    slug: 'huong-dan-tai-dtcl-pbe',
    title: 'Hướng dẫn tải ĐTCL PBE: tạo tài khoản và chơi máy chủ thử nghiệm',
    description:
      'Cách chơi ĐTCL trên PBE: tạo tài khoản PBE riêng, vào qua Riot Client, bản Android và iOS (TestFlight, 10.000 suất), máy chủ Bắc Mỹ và luật cần biết.',
    category: 'guide',
    publishedAt: '2026-11-28',
    cover: '/art/news/huong-dan-tai-dtcl-pbe.webp',
    coverLabel: 'Hướng dẫn PBE',
    tags: ['hướng dẫn', 'PBE', 'Mùa 19'],
    unfeatured: true,
    sources: [{ title: 'Public Beta Environment FAQ (Riot Games Support)', url: 'https://support.riotgames.com/en-us/league-of-legends/support-tools/public-beta-environment-faq' }, { title: 'TFTm (mobile) PBE FAQ (Riot Games Support)', url: 'https://support.riotgames.com/en-us/tft/account/tftm-mobile-pbe-faq' }, { title: 'Câu Hỏi Thường Gặp Về Việc ĐTCL Chuyển Sang Unreal (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/faq-tft-unreal-migration/' }, { title: 'Đấu Trường Chân Lý - Bản Cập Nhật 17.8 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-17-8/' }, { title: 'ĐNPT ĐTCL: macOS, Client, Hé Lộ Mùa Tiếp Theo & Nhiệm Vụ Tri Ân (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/dev/new-client-set-19-tease-and-compensation-rewards/' }, { title: 'Tổng Quan ĐTCL Mùa 19: Nhạc Hội Muôn Màu (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/media/tft-set-19-prismatic-tour-overview/' }],
  },
  {
    slug: 'kinh-nghiem-len-cap-dtcl',
    title: 'XP lên cấp ĐTCL: bảng Kinh Nghiệm từng cấp và khi nào nên lên cấp',
    description:
      'Bảng XP lên cấp ĐTCL mới nhất: cấp 8 cần 60 XP từ bản 19.1, cấp 9 và 10 cần 68 XP. Giá Mua XP, Nâng Cấp liên quan và cách chọn lúc lên cấp.',
    category: 'guide',
    publishedAt: '2026-11-28',
    cover: '/art/news/kinh-nghiem-len-cap-dtcl.webp',
    coverLabel: 'XP lên cấp ĐTCL',
    tags: ['hướng dẫn', 'kinh tế', 'lên cấp'],
    updatedAt: '2026-12-02',
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 19.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-19-1/' }, { title: 'Đấu Trường Chân Lý phiên bản 18.2 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-2/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 16.4 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-16-4/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 16.3 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-16-3/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 16.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-16-1/' }, { title: 'ĐTCL phiên bản 14.23 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-14-23-notes/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 14.15 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-14-15-notes/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 13.23 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-13-23-notes/' }],
  },
  {
    slug: 'loi-tuc-va-chuoi-thang-thua-dtcl',
    title: 'Lợi tức và chuỗi thắng/thua ĐTCL: mốc vàng, cách giữ kinh tế',
    description:
      'Lợi tức ĐTCL: 1 vàng mỗi 10 vàng giữ lại, trần 5. Vàng chuỗi thắng/thua 1-3 vàng theo độ dài chuỗi, khi nào nên đánh chuỗi thua và Nâng Cấp kinh tế.',
    category: 'guide',
    publishedAt: '2026-11-28',
    cover: '/art/news/loi-tuc-va-chuoi-thang-thua-dtcl.webp',
    coverLabel: 'Lợi tức & chuỗi',
    tags: ['hướng dẫn', 'kinh tế', 'lợi tức'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 18.7 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-7/' }, { title: 'Đấu Trường Chân Lý phiên bản 18.2 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-2/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 16.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-16-1/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 14.8 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/dau-truong-chan-ly-thong-tin-ban-cap-nhat-14-8/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 14.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-14-1-notes/' }],
  },
  {
    slug: 'huong-dan-luyen-roll-dtcl',
    title: 'Hướng dẫn Luyện roll ĐTCL: tập roll down, reroll 3 sao',
    description:
      'Hướng dẫn dùng Luyện roll của MetaTFT: phím D/F/E/W, 5 thử thách roll, 8 kịch bản Roll thực chiến có nhặt cầu và lắp đồ, cách chấm hạng S đến D.',
    category: 'guide',
    publishedAt: '2026-12-01',
    updatedAt: '2026-12-10',
    cover: '/art/news/huong-dan-luyen-roll-dtcl.webp',
    coverLabel: 'Luyện roll ĐTCL',
    patch: '19.1',
    tags: ['hướng dẫn', 'Mùa 19', 'Luyện roll', 'roll'],
  },
  {
    slug: 'ti-le-ra-tuong-dtcl',
    title: 'Tỉ lệ ra tướng ĐTCL theo cấp và kích thước bể tướng',
    description:
      'Tỉ lệ cửa hàng ĐTCL từ cấp 6 đến 10 theo ghi chú mới nhất của Riot, số bản sao mỗi bậc tướng (30/25/18/10/9) và cách tính xác suất khi roll.',
    category: 'guide',
    publishedAt: '2026-11-28',
    cover: '/art/news/ti-le-ra-tuong-dtcl.webp',
    coverLabel: 'Tỉ lệ ra tướng',
    tags: ['hướng dẫn', 'tỉ lệ cửa hàng', 'roll'],
    sources: [{ title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 17.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-17-1/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 16.4 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-16-4/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 16.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-16-1/' }, { title: 'Đấu Trường Chân Lý - Bản Cập Nhật 18.1 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-18-1/' }, { title: 'Thông tin cập nhật Đấu Trường Chân Lý 15.1 (2025) (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-15-1-notes-2025/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 14.24 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-14-24-notes/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 14.15 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-14-15-notes/' }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 13.23 (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/game-updates/teamfight-tactics-patch-13-23-notes/' }, { title: 'Tổng Quan ĐTCL Mùa 19: Nhạc Hội Muôn Màu (Riot Games)', url: 'https://teamfighttactics.leagueoflegends.com/vi-vn/news/media/tft-set-19-prismatic-tour-overview/' }],
  },
  {
    slug: 'doi-hinh-dtcl-mua-19-manh-nhat',
    // "đội hình đtcl" belongs to the home page (live tier list): this guide targets how to climb
    // with the top comps, so the two pages stop competing for the same query (11/12/2026)
    title: 'Leo rank ĐTCL 19.2: cách chơi Jinx, Kayle, Qiyana',
    description:
      'Cách leo rank ĐTCL 19.2 với các đội bậc S từ trận xếp hạng thật: Ionic Spark Jazz Jinx, Pentakill Kayle, Ngoại Đạo Qiyana. Chủ lực, lên đồ, lên cấp, tranh tướng.',
    category: 'guide',
    publishedAt: '2026-11-28',
    updatedAt: '2026-12-22',
    cover: '/art/news/doi-hinh-dtcl-mua-19-manh-nhat.webp',
    coverLabel: 'Leo rank 19.2',
    patch: '19.2',
    tags: ['hướng dẫn', 'Mùa 19', '19.2', 'đội hình', 'tier list', 'đội hình mạnh nhất'],
    sources: [{ title: 'Tổng Quan ĐTCL Mùa 19: Nhạc Hội Muôn Màu (Riot Games)', url: `${RIOT_NEWS}/media/tft-set-19-prismatic-tour-overview/` }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 17.1 (Riot Games)', url: `${RIOT_NEWS}/game-updates/teamfight-tactics-patch-17-1/` }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 14.24 (Riot Games)', url: `${RIOT_NEWS}/game-updates/teamfight-tactics-patch-14-24-notes/` }],
  },
  {
    slug: 'huong-dan-dtcl-mua-19-cho-nguoi-moi',
    title: 'Hướng dẫn ĐTCL Mùa 19 cho người mới: cách chơi, mở khóa tướng và tộc/hệ',
    description:
      'Hướng dẫn ĐTCL Mùa 19 cho người mới: vòng chơi, kinh tế, mở khóa 32 tướng, Nhiệm Vụ Kim Cương và các tộc/hệ ban nhạc dễ làm quen như Ionic Spark.',
    category: 'guide',
    publishedAt: '2026-11-28',
    cover: '/art/news/huong-dan-dtcl-mua-19-cho-nguoi-moi.webp',
    coverLabel: 'Hướng dẫn Mùa 19',
    patch: '19.1',
    tags: ['hướng dẫn', 'Mùa 19', 'người mới', 'tộc/hệ'],
    sources: [{ title: 'Tổng Quan ĐTCL Mùa 19: Nhạc Hội Muôn Màu (Riot Games)', url: `${RIOT_NEWS}/media/tft-set-19-prismatic-tour-overview/` }, { title: 'Làm Lại Vị Trí + Cập Nhật Trang Bị (Riot Games)', url: `${RIOT_NEWS}/game-updates/roles-revamped-and-item-changes/` }, { title: 'Đấu Trường Chân Lý phiên bản 18.2 (Riot Games)', url: `${RIOT_NEWS}/game-updates/teamfight-tactics-patch-18-2/` }, { title: 'Đấu Trường Chân Lý - Thông Tin Bản Cập Nhật 14.15 (Riot Games)', url: `${RIOT_NEWS}/game-updates/teamfight-tactics-patch-14-15-notes/` }],
  },
  {
    slug: 'huong-dan-su-dung-metatft',
    title: 'Hướng dẫn sử dụng MetaTFT: tier list, thống kê, xếp bài và công cụ ĐTCL',
    description:
      'Cách dùng MetaTFT.cc: lọc tier list theo khu vực và rank, đọc trang đội hình, xếp bài, tra hồ sơ kỳ thủ, công cụ xác suất roll, chọn Lõi và theo dõi mở khóa Mùa 19.',
    category: 'guide',
    publishedAt: '2026-11-28',
    cover: '/art/news/huong-dan-su-dung-metatft.webp',
    coverLabel: 'Hướng dẫn sử dụng',
    tags: ['hướng dẫn', 'MetaTFT'],
  },
  {
    slug: 'lich-trinh-phat-trien-dtcl-mua-19',
    title: 'Lịch trình phát triển ĐTCL Mùa 19: mở khóa, Cổ Phong Cấp 11, Illbeats và True Damage',
    description:
      'Tóm tắt video Lịch Trình Phát Triển ĐTCL Mùa 19: luật mở khóa, hai Akali, Cổ Phong Cấp 11, bàn phối Illbeats, Mặt A/B True Damage, nhạc động, Convergence Fest.',
    category: 'news',
    publishedAt: '2026-11-28',
    coversDate: '2026-11-15',
    cover: '/art/news/lich-trinh-phat-trien-dtcl-mua-19.webp',
    coverLabel: 'Lịch trình Mùa 19',
    patch: '19.1',
    tags: ['Mùa 19', 'Nhạc Hội Muôn Màu', 'lịch trình phát triển', 'mở khóa', 'Convergence Fest'],
    sources: [{ title: 'Lịch Trình Phát Triển ĐTCL: Nhạc Hội Muôn Màu (Riot Games, YouTube)', url: 'https://www.youtube.com/watch?v=wJT7IFCofN8' }],
  },
  {
    slug: 'cach-mo-khoa-tuong-dtcl-mua-19',
    title: 'Cách mở khóa tướng ĐTCL Mùa 19: điều kiện cả 32 tướng và mẹo chọn',
    description:
      'Hướng dẫn mở khóa 32 tướng ĐTCL Mùa 19: tướng rẻ, tướng 4 vàng Cấp 7, tướng 5 vàng theo tộc/hệ, chuỗi Hyperpop, Cổ Phong và tướng 7 vàng.',
    category: 'guide',
    publishedAt: '2026-11-28',
    coversDate: '2026-11-28',
    cover: '/art/news/cach-mo-khoa-tuong-dtcl-mua-19.webp',
    coverLabel: 'Mở khóa tướng Mùa 19',
    patch: '19.1',
    tags: ['Mùa 19', 'hướng dẫn', 'mở khóa', 'Hyperpop', 'Cổ Phong'],
    sources: [{ title: 'Tổng Quan ĐTCL Mùa 19: Nhạc Hội Muôn Màu (Riot Games)', url: `${RIOT_NEWS}/media/tft-set-19-prismatic-tour-overview/` }, { title: 'Lịch Trình Phát Triển ĐTCL: Nhạc Hội Muôn Màu (Riot Games, YouTube)', url: 'https://www.youtube.com/watch?v=wJT7IFCofN8' }],
  },
  {
    slug: 'toc-he-mua-19-co-che-dac-biet',
    title: 'Tộc/hệ ĐTCL Mùa 19 có cơ chế đặc biệt: K/DA, True Damage, Illbeats và hơn thế',
    description:
      'Giải thích cơ chế tộc/hệ đặc biệt ĐTCL Mùa 19: mốc sao K/DA, Mặt A/B True Damage, bàn phối Illbeats, Phấn Khích Hyperpop, Ionic Spark, Cổ Phong, Baron.',
    category: 'guide',
    publishedAt: '2026-11-28',
    coversDate: '2026-11-28',
    cover: '/art/news/toc-he-mua-19-co-che-dac-biet.webp',
    coverLabel: 'Tộc/hệ Mùa 19',
    patch: '19.1',
    tags: ['Mùa 19', 'hướng dẫn', 'tộc/hệ', 'K/DA', 'True Damage'],
    sources: [{ title: 'Tổng Quan ĐTCL Mùa 19: Nhạc Hội Muôn Màu (Riot Games)', url: `${RIOT_NEWS}/media/tft-set-19-prismatic-tour-overview/` }, { title: 'Lịch Trình Phát Triển ĐTCL: Nhạc Hội Muôn Màu (Riot Games, YouTube)', url: 'https://www.youtube.com/watch?v=wJT7IFCofN8' }],
  },
  {
    slug: 'cach-len-do-dtcl-mua-19',
    title: 'Cách lên đồ ĐTCL Mùa 19: trang bị theo vai tướng sau bản 19.1',
    description:
      'Cách lên đồ ĐTCL Mùa 19 cho xạ thủ, pháp sư, đấu sĩ và tướng đỡ đòn: công thức ghép, món nên ưu tiên và các trang bị đổi cách dùng ở bản 19.1.',
    category: 'guide',
    publishedAt: '2026-12-08',
    cover: '/art/news/ban-cap-nhat-dtcl-19-1.webp',
    coverLabel: 'Cách lên đồ Mùa 19',
    patch: '19.1',
    tags: ['hướng dẫn', 'Mùa 19', 'trang bị', 'lên đồ'],
    sources: [{ title: 'Đấu Trường Chân Lý - Bản Cập Nhật 19.1 (Riot Games)', url: `${RIOT_NEWS}/game-updates/teamfight-tactics-patch-19-1/` }],
  },
];

/** Bodies load on demand (separate chunks in the browser, inlined in the Worker bundle). */
const BODY_LOADERS: Record<string, () => Promise<{ default: string }>> = {
  'ban-cap-nhat-dtcl-19-2': () => import('./posts/ban-cap-nhat-dtcl-19-2'),
  'ban-cap-nhat-dtcl-19-1': () => import('./posts/ban-cap-nhat-dtcl-19-1'),
  'dtcl-mua-19-nhac-hoi-muon-mau': () => import('./posts/dtcl-mua-19-nhac-hoi-muon-mau'),
  'cach-doc-tier-list-doi-hinh-dtcl': () => import('./posts/cach-doc-tier-list-doi-hinh-dtcl'),
  'dtcl-macos-client-moi-va-nhiem-vu-tri-an': () => import('./posts/dtcl-macos-client-moi-va-nhiem-vu-tri-an'),
  'huong-dan-tai-dtcl-pbe': () => import('./posts/huong-dan-tai-dtcl-pbe'),
  'kinh-nghiem-len-cap-dtcl': () => import('./posts/kinh-nghiem-len-cap-dtcl'),
  'loi-tuc-va-chuoi-thang-thua-dtcl': () => import('./posts/loi-tuc-va-chuoi-thang-thua-dtcl'),
  'ti-le-ra-tuong-dtcl': () => import('./posts/ti-le-ra-tuong-dtcl'),
  'huong-dan-luyen-roll-dtcl': () => import('./posts/huong-dan-luyen-roll-dtcl'),
  'doi-hinh-dtcl-mua-19-manh-nhat': () => import('./posts/doi-hinh-dtcl-mua-19-manh-nhat'),
  'huong-dan-dtcl-mua-19-cho-nguoi-moi': () => import('./posts/huong-dan-dtcl-mua-19-cho-nguoi-moi'),
  'huong-dan-su-dung-metatft': () => import('./posts/huong-dan-su-dung-metatft'),
  'lich-trinh-phat-trien-dtcl-mua-19': () => import('./posts/lich-trinh-phat-trien-dtcl-mua-19'),
  'cach-mo-khoa-tuong-dtcl-mua-19': () => import('./posts/cach-mo-khoa-tuong-dtcl-mua-19'),
  'toc-he-mua-19-co-che-dac-biet': () => import('./posts/toc-he-mua-19-co-che-dac-biet'),
  'cach-len-do-dtcl-mua-19': () => import('./posts/cach-len-do-dtcl-mua-19'),
};

/** Sort key of the news list: the date the article covers, else its publish date. */
export const orderDate = (a: ArticleMeta) => a.coversDate || a.publishedAt;

/** Newest first (by the date the article covers); ties keep their input order. */
function sortArticles(list: readonly ArticleMeta[]): ArticleMeta[] {
  // ISO dates order as plain text; this runs while the app loads, and localeCompare set up a collator for it
  return [...list].sort((x, y) => {
    const a = orderDate(x);
    const b = orderDate(y);
    return a === b ? 0 : a < b ? 1 : -1;
  });
}

/** Hand-written articles shipped with the site. */
export const ARTICLES: readonly ArticleMeta[] = sortArticles(ENTRIES);

/**
 * Hand-written + auto-written (D1) articles in one list. A hand-written article wins when both use
 * the same slug.
 */
export function mergeArticles(auto: readonly ArticleMeta[] | null | undefined): readonly ArticleMeta[] {
  if (!auto?.length) return ARTICLES;
  const own = new Set(ARTICLES.map((a) => a.slug));
  return sortArticles([...ARTICLES, ...auto.filter((a) => !own.has(a.slug))]);
}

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

/** Absolute URL for a cover (OG image, JSON-LD). */
export function absoluteCover(cover: string, origin: string): string {
  return /^https?:\/\//.test(cover) ? cover : `${origin}${cover}`;
}

// ---------------------------------------------------------------------------
// Translations (src/content/articles/i18n, generated by `npm run translate-articles`)
// ---------------------------------------------------------------------------

/** Languages a hand-written article can be read in: Vietnamese plus its translations. */
export function articleLangs(slug: string): readonly SiteLang[] {
  return ['vi', ...(ARTICLE_TRANSLATIONS[slug] ?? [])];
}

export function hasArticleTranslation(slug: string, lang: SiteLang): boolean {
  return lang === 'vi' || (ARTICLE_TRANSLATIONS[slug]?.includes(lang) ?? false);
}

const metaCache = new Map<SiteLang, Promise<Record<string, LocalizedArticleMeta>>>();

/** Translated titles/descriptions of every hand-written article in a language ({} for vi or none). */
export function loadLocalizedArticleMeta(lang: SiteLang): Promise<Record<string, LocalizedArticleMeta>> {
  const load = LOCALIZED_META_LOADERS[lang];
  if (lang === 'vi' || !load) return Promise.resolve({});
  let p = metaCache.get(lang);
  if (!p) {
    p = load()
      .then((m) => m.default)
      .catch(() => {
        metaCache.delete(lang);
        return {};
      });
    metaCache.set(lang, p);
  }
  return p;
}

/** Translated Markdown body, or null when the article has no translation in that language. */
export async function loadLocalizedArticleBody(slug: string, lang: SiteLang): Promise<string | null> {
  if (lang === 'vi') return loadArticleBody(slug);
  const load = LOCALIZED_BODY_LOADERS[`${lang}/${slug}`];
  return load ? (await load()).default : null;
}

/** The article's metadata with the translated title, description and cover label laid over it. */
export function localizeArticleMeta(
  meta: ArticleMeta,
  localized: Pick<LocalizedArticleMeta, 'title' | 'description' | 'coverLabel'> | null | undefined
): ArticleMeta {
  return localized ? { ...meta, title: localized.title, description: localized.description, coverLabel: localized.coverLabel } : meta;
}
