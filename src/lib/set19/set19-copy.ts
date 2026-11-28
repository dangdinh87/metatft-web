/**
 * Set 19 copy that both the SSR page (page-seo.ts, Worker) and the React page use. VI and EN only;
 * other locales read English. Facts follow Riot's official Set 19 overview, in our own words (see
 * src/content/articles/posts/dtcl-mua-19-nhac-hoi-muon-mau.ts). No invented numbers.
 */
import type { SiteLang } from '../seo/site-config';

export interface Set19SeoCopy {
  title: string;
  description: (locked: number) => string;
  h1: string;
  intro: (units: number, locked: number) => string;
  provisional: string;
  unlockHeading: string;
  unlockLead: string;
  costLabel: (cost: number) => string;
  newHeading: string;
  new: { title: string; text: string }[];
  bandsHeading: string;
  moreHeading: string;
  pbeLink: string;
  articleLink: string;
  itemListName: string;
}

export const SET19_SEO_COPY: Record<'vi' | 'en', Set19SeoCopy> = {
  vi: {
    title: 'ĐTCL Mùa 19: Mở Khóa Tướng, Điều Kiện & Ngày Ra Mắt',
    description: (locked) =>
      `ĐTCL Mùa 19 Nhạc Hội Muôn Màu ra mắt 2/12/2026: điều kiện mở khóa ${locked} tướng, Nhiệm Vụ Kim Cương, tộc hệ ban nhạc K/DA, Pentakill, Heartsteel.`,
    h1: 'ĐTCL Mùa 19: Nhạc Hội Muôn Màu',
    intro: (units, locked) =>
      `Mùa 19 Đấu Trường Chân Lý (Nhạc Hội Muôn Màu, Prismatic Tour) ra mắt ngày 2/12/2026 với chủ đề lễ hội âm nhạc. Mùa này có ${units} đơn vị, trong đó ${locked} tướng phải mở khóa bằng nhiệm vụ ngay trong trận. Trang này liệt kê điều kiện mở khóa từng tướng và cho bạn đánh dấu tiến độ.`,
    provisional: 'Dữ liệu lấy từ bản PBE nên là tạm thời và có thể thay đổi trước khi mùa ra mắt chính thức.',
    unlockHeading: 'Điều kiện mở khóa tướng Mùa 19',
    unlockLead: 'Hoàn thành nhiệm vụ, tướng xuất hiện ở lần làm mới cửa hàng kế tiếp.',
    costLabel: (c) => `${c} vàng`,
    newHeading: 'Mùa 19 có gì mới',
    new: [
      {
        title: 'Mở khóa tướng',
        text: 'Cơ chế mở khóa quay lại: một phần tướng chỉ vào cửa hàng sau khi bạn hoàn thành nhiệm vụ. Điều kiện chia ba nhóm: lựa chọn linh hoạt (mở bất cứ lúc nào), cột mốc (tướng 5 vàng, cần đầu tư sâu vào một tộc/hệ) và mục tiêu đặc biệt (khó, không phải trận nào cũng gặp).',
      },
      {
        title: 'Nhiệm Vụ Kim Cương',
        text: 'Mỗi tộc/hệ có một nhiệm vụ hiếm nhận qua Nâng Cấp. Hoàn thành thì mốc Kim Cương của tộc/hệ đó được mở, thay cho việc gom đủ Ấn.',
      },
      {
        title: 'Nhạc nền động',
        text: 'Nhạc giao tranh đổi theo đội hình: mỗi ban nhạc trên bàn đóng góp một phần vào bản nhạc chung.',
      },
    ],
    bandsHeading: 'Các tộc/hệ ban nhạc',
    moreHeading: 'Xem thêm',
    pbeLink: 'Đội hình Mùa 19 trên PBE',
    articleLink: 'Bài viết: ĐTCL Mùa 19 Nhạc Hội Muôn Màu',
    itemListName: 'Tướng cần mở khóa trong ĐTCL Mùa 19',
  },
  en: {
    title: 'TFT Set 19 Prismatic Tour: Unlockable Champions & Launch Date',
    description: (locked) =>
      `TFT Set 19 Prismatic Tour launches Dec 2, 2026: every unlock condition for ${locked} locked champions, Diamond Quests and the K/DA, Pentakill, Heartsteel bands.`,
    h1: 'TFT Set 19: Prismatic Tour',
    intro: (units, locked) =>
      `TFT Set 19 (Prismatic Tour, Vietnamese: Nhạc Hội Muôn Màu) launches on Dec 2, 2026 with a music-festival theme. The set has ${units} units, ${locked} of which must be unlocked with an in-game quest. This page lists every unlock condition and lets you track your progress.`,
    provisional: 'Data comes from the PBE, so it is provisional and may change before the set goes live.',
    unlockHeading: 'Set 19 champion unlock conditions',
    unlockLead: 'Complete the quest and the champion appears in your next shop refresh.',
    costLabel: (c) => `${c} cost`,
    newHeading: "What's new in Set 19",
    new: [
      {
        title: 'Unlockable champions',
        text: 'Unlocking is back: some champions only enter the shop after you complete a quest. Conditions come in three groups: flexible picks (available any time), milestones (5-cost champions that reward deep investment in one trait) and special goals (hard, and not every game offers them).',
      },
      {
        title: 'Diamond Quests',
        text: "Each trait has a rare quest granted through Upgrades. Finishing it opens that trait's Diamond tier, instead of collecting enough Emblems.",
      },
      {
        title: 'Dynamic music',
        text: 'Combat music changes with your board: every band on it adds a layer to the shared track.',
      },
    ],
    bandsHeading: 'Band traits',
    moreHeading: 'More',
    pbeLink: 'Set 19 comps on the PBE',
    articleLink: 'Article: TFT Set 19 Prismatic Tour',
    itemListName: 'Champions you must unlock in TFT Set 19',
  },
};

export const set19SeoCopy = (lang: SiteLang): Set19SeoCopy => (lang === 'vi' ? SET19_SEO_COPY.vi : SET19_SEO_COPY.en);

/** One line per band (key: English trait name), from Riot's Set 19 overview. */
export const BAND_MECHANICS: Record<string, { vi: string; en: string }> = {
  'Beach Pop': {
    vi: 'Nhạc cụ đặt trên bàn cường hóa đồng minh liền kề',
    en: 'Instruments placed on the board empower adjacent allies',
  },
  Classical: {
    vi: 'Mê hoặc kẻ địch, Khuếch Đại Sát Thương tăng dần',
    en: 'Captivates enemies and ramps up Damage Amp',
  },
  EDM: { vi: 'Kỹ năng mạnh và nhanh hơn', en: 'Abilities hit harder and come faster' },
  'Gu Feng': {
    vi: 'Chỉ số tăng theo cấp, mốc 4 có Cuộn mở đường tới Cấp 11',
    en: 'Stats grow with level; the 4-unit tier adds a Scroll that leads to Level 11',
  },
  Heartsteel: {
    vi: 'Chọn Bias ở mốc 3 và 5 để cường hóa kỹ năng',
    en: 'Pick a Bias at 3 and 5 units to boost abilities',
  },
  Hyperpop: {
    vi: 'Tích Phấn Khích sau giao tranh, đạt mốc nhận thưởng',
    en: 'Builds Hype after combat and pays out at thresholds',
  },
  Illbeats: {
    vi: 'Bàn Phối Nhạc chia Decibel thành chỉ số',
    en: 'A mixing board splits Decibels into stats',
  },
  'Ionic Spark': {
    vi: 'Fan gửi quà: hồi Máu, chỉ số, thưởng vĩnh viễn ở mốc cao',
    en: 'Fans send gifts: healing, stats and permanent rewards at high tiers',
  },
  Jazz: {
    vi: 'Mỗi tộc/hệ đang kích hoạt cho thêm Máu và Khuếch Đại Sát Thương',
    en: 'Each active trait adds Health and Damage Amp',
  },
  'K/DA': {
    vi: 'Phát hành bài hát theo tổng cấp sao, mạnh lên theo từng bài',
    en: 'Releases songs as total star levels grow, stronger with each song',
  },
  Pentakill: {
    vi: 'Hành quyết kẻ địch thấp Máu, biến thành ma sương đồng minh',
    en: 'Executes low-health enemies and turns them into allied mist ghosts',
  },
  'R&B': {
    vi: 'Giảm sát thương kỹ năng, mốc 2 liên kết linh hồn Mel và Rell',
    en: 'Reduces ability damage; at 2 units Mel and Rell link souls',
  },
  Rock: {
    vi: 'Triệu hồi Thần Tượng Hỏa Ngục mạnh dần theo tướng Rock',
    en: 'Summons an Infernal Idol that grows with Rock champions',
  },
  'True Damage': {
    vi: 'Kiếm Hào Nhoáng ở Mặt A (thắng) hoặc Mặt B (thua), đổi thưởng định kỳ',
    en: 'Earns Bling on Side A (win) or Side B (loss) and cashes it in periodically',
  },
};
