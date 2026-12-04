/**
 * Set 19 copy that both the SSR page (page-seo.ts, Worker) and the React page use. VI and EN here;
 * the other locales live in set19-copy-locales.ts. Facts follow Riot's official Set 19 overview, in our own words (see
 * src/content/articles/posts/dtcl-mua-19-nhac-hoi-muon-mau.ts). No invented numbers.
 */
import type { SiteLang } from '../seo/site-config';
import { SET19_SEO_COPY_EXTRA } from './set19-copy-locales';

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
  compsLink: string;
  articleLink: string;
  itemListName: string;
}

export const SET19_SEO_COPY: Record<'vi' | 'en', Set19SeoCopy> = {
  vi: {
    title: 'Meta TFT Set 19 - ĐTCL Mùa 19: Mở Khóa Tướng & Ngày Ra Mắt',
    description: (locked) =>
      `ĐTCL Mùa 19 (TFT Set 19) Nhạc Hội Muôn Màu ra mắt 2/12/2026: điều kiện mở khóa ${locked} tướng, Nhiệm Vụ Kim Cương, tộc hệ ban nhạc K/DA, Pentakill, Heartsteel.`,
    h1: 'ĐTCL Mùa 19 (TFT Set 19): Nhạc Hội Muôn Màu',
    intro: (units, locked) =>
      `Mùa 19 Đấu Trường Chân Lý (Nhạc Hội Muôn Màu, Prismatic Tour) ra mắt ngày 2/12/2026 với chủ đề lễ hội âm nhạc. Mùa này có ${units} đơn vị, trong đó ${locked} tướng phải mở khóa bằng nhiệm vụ ngay trong trận. Trang này liệt kê điều kiện mở khóa từng tướng và cho bạn đánh dấu tiến độ.`,
    provisional: 'Điều kiện mở khóa theo dữ liệu máy chủ thử nghiệm (PBE) hiện tại, chưa phải ghi chú chính thức của bản 19.1, và có thể thay đổi theo các bản cập nhật.',
    unlockHeading: 'Điều kiện mở khóa tướng Mùa 19',
    unlockLead: 'Hoàn thành nhiệm vụ, tướng xuất hiện ở lần làm mới cửa hàng kế tiếp.',
    costLabel: (c) => `${c} vàng`,
    newHeading: 'Mùa 19 có gì mới',
    new: [
      {
        title: 'Mở khóa tướng',
        text: 'Một số tướng chỉ vào cửa hàng sau khi bạn hoàn thành nhiệm vụ trong trận.',
      },
      {
        title: 'Nhiệm Vụ Kim Cương',
        text: 'Nhiệm vụ hiếm từ Nâng Cấp, hoàn thành là mở mốc Kim Cương của tộc/hệ.',
      },
      {
        title: 'Nhạc nền động',
        text: 'Mỗi ban nhạc trên bàn góp một phần vào bản nhạc giao tranh.',
      },
    ],
    bandsHeading: 'Các tộc/hệ ban nhạc',
    moreHeading: 'Xem thêm',
    compsLink: 'Đội hình ĐTCL Mùa 19',
    articleLink: 'Bài viết: ĐTCL Mùa 19 Nhạc Hội Muôn Màu',
    itemListName: 'Tướng cần mở khóa trong ĐTCL Mùa 19',
  },
  en: {
    title: 'TFT Set 19 Prismatic Tour: Unlockable Champions & Launch Date',
    description: (locked) =>
      `TFT Set 19 Prismatic Tour launches Dec 2, 2026: every unlock condition for ${locked} locked champions, Prismatic Quests and the K/DA, Pentakill, Heartsteel bands.`,
    h1: 'TFT Set 19: Prismatic Tour',
    intro: (units, locked) =>
      `TFT Set 19 (Prismatic Tour, Vietnamese: Nhạc Hội Muôn Màu) launches on Dec 2, 2026 with a music-festival theme. The set has ${units} units, ${locked} of which must be unlocked with an in-game quest. This page lists every unlock condition and lets you track your progress.`,
    provisional: 'Unlock conditions follow the current PBE test-server data, not Riot\'s 19.1 patch notes yet, and may change with later patches.',
    unlockHeading: 'Set 19 champion unlock conditions',
    unlockLead: 'Complete the quest and the champion appears in your next shop refresh.',
    costLabel: (c) => `${c} cost`,
    newHeading: "What's new in Set 19",
    new: [
      {
        title: 'Unlockable champions',
        text: 'Some champions only enter your shop after you finish their quest in a game.',
      },
      {
        title: 'Prismatic Quests',
        text: "A rare trait quest you get from an Augment; completing it grants that trait's Prismatic tier.",
      },
      {
        title: 'Dynamic music',
        text: 'Every band on your board adds a layer to the combat music.',
      },
    ],
    bandsHeading: 'Band traits',
    moreHeading: 'More',
    compsLink: 'Set 19 comps',
    articleLink: 'Article: TFT Set 19 Prismatic Tour',
    itemListName: 'Champions you must unlock in TFT Set 19',
  },
};

export const set19SeoCopy = (lang: SiteLang): Set19SeoCopy =>
  lang === 'vi' ? SET19_SEO_COPY.vi : SET19_SEO_COPY_EXTRA[lang] ?? SET19_SEO_COPY.en;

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
