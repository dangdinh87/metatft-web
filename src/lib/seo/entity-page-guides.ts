/**
 * Guide prose for the server-rendered augment and item detail pages (VI + EN only).
 *
 * Why: those pages used to carry one description line (~50–70 words). Google crawled them and left
 * them out of the index ("Crawled – currently not indexed"). Each page now explains how its kind of
 * augment / item is played, when it shows up, and links the comps, champions and related entities
 * that use it — real data per page, with this copy as the connective text.
 *
 * Other locales render only the data lists (their entity pages are noindex until fully translated),
 * so a Korean page never carries English paragraphs.
 */
import type { SiteLang } from './site-config';

export type AugmentCategoryKey = 'economy' | 'items' | 'combat' | 'traits';
export type ItemGuideCategory = 'component' | 'craftable' | 'emblem' | 'artifact' | 'radiant';
export type AugmentStage = '2-1' | '3-2' | '4-2';

export interface EntityPageGuide {
  // Augment pages
  augmentCategoryName: Record<AugmentCategoryKey, string>;
  augmentIntro: (name: string, tierLabel: string, category: string | null, set: number, patch: string) => string;
  augmentTierGuide: Record<1 | 2 | 3, string>;
  augmentCategoryGuide: Record<AugmentCategoryKey, string>;
  augmentStages: (stages: string[]) => string;
  augmentStageAdvice: Record<AugmentStage, string>;
  howToUse: string;
  whenOffered: string;
  mentioned: string;
  relatedAugments: (category: string | null, tierLabel: string) => string;
  // Item pages
  itemCategoryGuide: Record<ItemGuideCategory, string>;
  itemStats: (name: string, tier: string, avg: string, top4: string, win: string) => string;
  /**
   * `itemsMean`: mean placement over every item's rows (the item tiers' baseline, = stat.avgPlace −
   * stat.placeDelta). Boards that last longer finish more items, so nearly every item averages under the
   * lobby's 4.5 (VN2 10/12: 39/39) and "clearly better than 4.5" was said of 36/39 items (audit P2-4).
   * Without it, the sentence explains that instead of grading the item.
   */
  itemVsAverage: (avg: number, itemsMean?: number) => string;
  emblemGrants: (name: string, trait: string) => string;
  inGames: string;
  holders: (name: string) => string;
  /** Comps whose guide picks an augment, or whose carries hold an item */
  compsUsing: (name: string) => string;
  heldBy: (champ: string) => string;
  relatedItems: string;
}

function list(xs: string[]): string {
  return xs.join(', ');
}

const VI: EntityPageGuide = {
  augmentCategoryName: { economy: 'Kinh tế', items: 'Trang bị', combat: 'Giao tranh', traits: 'Tộc/Hệ' },
  augmentIntro: (n, tier, cat, set, patch) =>
    `${n} là ${tier}${cat ? ` thuộc nhóm ${cat}` : ''} trong ĐTCL Mùa ${set}${patch ? ` (bản ${patch})` : ''}.`,
  augmentTierGuide: {
    1: 'Lõi Bạc là bậc thấp nhất: hiệu ứng nhẹ hơn Lõi Vàng và Lõi Kim Cương, nhưng một Lõi Bạc khớp với đội hình vẫn thường tốt hơn một lõi bậc cao mà bàn cờ không tận dụng được.',
    2: 'Lõi Vàng là bậc giữa: mạnh hơn Lõi Bạc nhưng chưa bằng Lõi Kim Cương. Hãy cân nhắc lõi theo mức độ khớp với chủ lực và tộc hệ đang theo, không chỉ theo bậc.',
    3: 'Lõi Kim Cương là bậc cao nhất với hiệu ứng mạnh nhất. Khi có một Lõi Kim Cương hợp với đội hình, nó thường định hướng cả phần còn lại của trận đấu.',
  },
  augmentCategoryGuide: {
    economy:
      'Lõi kinh tế đổi sức mạnh trước mắt lấy vàng, kinh nghiệm hoặc tài nguyên về sau. Chúng hợp nhất khi bàn cờ hiện tại đủ giữ máu, hoặc khi bạn định lên cấp sớm để tìm tướng 4–5 vàng. Nếu đang thua liên tục và máu thấp, lõi kinh tế dễ khiến bạn bị loại trước khi kịp hưởng lợi.',
    items:
      'Lõi trang bị cho thêm mảnh, trang bị hoàn chỉnh hoặc trang bị đặc biệt. Giá trị của chúng phụ thuộc vào việc bạn đã có chủ lực rõ ràng chưa: trang bị đúng người cầm giúp đội hình mạnh lên ngay, còn trang bị không ai dùng được thì gần như vô ích.',
    combat:
      'Lõi giao tranh tăng sức mạnh cho tướng trên sân ngay khi chọn. Đây là lựa chọn an toàn khi cần giữ chuỗi thắng hoặc cầm máu, và mạnh nhất khi khớp với kiểu đội hình bạn đang chơi: đỡ đòn, sát thương phép hay đánh thường.',
    traits:
      'Lõi tộc/hệ gắn với một tộc hệ cụ thể: cộng thêm Ấn, giúp đạt mốc kích hoạt cao hơn hoặc thêm hiệu ứng cho tướng thuộc tộc hệ đó. Chỉ nên chọn khi đội hình đã hoặc chắc chắn sẽ chơi tộc hệ này.',
  },
  augmentStages: (s) => `Lõi này có thể xuất hiện ở lượt chọn lõi ${list(s)}.`,
  augmentStageAdvice: {
    '2-1': 'Chọn ở 2-1, lõi có gần như cả trận để phát huy, nhưng lúc này hướng đội hình chưa rõ, nên lõi linh hoạt thường an toàn hơn lõi gắn chặt với một tộc hệ.',
    '3-2': 'Đến 3-2 hướng đội hình đã rõ hơn: đây là lúc chọn lõi khớp với chủ lực và tộc hệ bạn đang theo.',
    '4-2': 'Ở 4-2 trận đấu đã vào giai đoạn quyết định, nên lõi tăng sức mạnh giao tranh ngay lập tức thường có giá trị hơn lõi cần thời gian tích lũy.',
  },
  howToUse: 'Cách dùng',
  whenOffered: 'Thời điểm xuất hiện',
  mentioned: 'Liên quan trong hiệu ứng',
  relatedAugments: (cat, tier) => `${tier}${cat ? ` nhóm ${cat}` : ''} khác`,
  itemCategoryGuide: {
    component:
      'Mảnh trang bị là nguyên liệu cơ bản: hai mảnh ghép thành một trang bị hoàn chỉnh. Mảnh ghép được nhiều món mạnh thì nên giữ linh hoạt lâu hơn, thay vì ghép vội khi chưa rõ chủ lực.',
    craftable:
      'Đây là trang bị ghép từ hai mảnh. Nên ghép sớm khi đã biết tướng chủ lực, vì một món hoàn chỉnh ở đầu trận giúp giữ máu và chuỗi thắng, rồi chuyển sang đúng người cầm khi đội hình thành hình.',
    emblem:
      'Ấn cho tướng cầm thêm một tộc hệ, giúp đạt mốc kích hoạt cao hơn mà không cần thêm tướng. Đặt Ấn lên tướng chưa có tộc hệ đó, ưu tiên tướng chắc chắn còn trên sân ở cuối trận.',
    artifact:
      'Tạo Tác không ghép được từ mảnh mà chỉ đến từ lõi, sự kiện hoặc phần thưởng đặc biệt. Hiệu ứng thường mạnh và rất riêng, nên hãy đưa cho tướng tận dụng hiệu ứng đó tốt nhất thay vì mặc định cho chủ lực.',
    radiant:
      'Trang bị Ánh Sáng là bản nâng cấp của trang bị thường, chỉ có từ lõi hoặc phần thưởng đặc biệt. Chỉ số cao hơn hẳn bản thường, nên đặt lên chủ lực chính của đội hình.',
  },
  itemStats: (n, tier, avg, top4, win) =>
    `Trong các trận xếp hạng gần đây (Bạch Kim trở lên), đội hình có tướng cầm ${n} đạt hạng trung bình ${avg}, tỉ lệ Top 4 ${top4}% và Top 1 ${win}%. Món này đang ở hạng ${tier} trong bảng thống kê trang bị.`,
  itemVsAverage: (avg, mean) => {
    if (mean === undefined || !Number.isFinite(mean)) {
      return 'Bàn cờ trụ lâu thường hoàn thành nhiều trang bị hơn, nên gần như món nào cũng có hạng trung bình dưới mức 4.5 của một trận 8 người. Hãy so món này với các món khác trong bảng thống kê trang bị.';
    }
    const m = mean.toFixed(2);
    return avg <= mean - 0.15
      ? `Kết quả này tốt hơn rõ rệt so với hạng trung bình chung của mọi trang bị (${m}).`
      : avg >= mean + 0.15
        ? `Kết quả này kém hơn hạng trung bình chung của mọi trang bị (${m}), nên chỉ dùng khi đội hình thật sự cần đúng hiệu ứng của món này.`
        : `Kết quả này sát hạng trung bình chung của mọi trang bị (${m}): món đồ ổn định, mạnh hay yếu tùy người cầm.`;
  },
  emblemGrants: (n, t) => `${n} cho tướng cầm thêm tộc hệ ${t}.`,
  inGames: 'Hiệu quả trong trận',
  holders: (n) => `Tướng nên cầm ${n}`,
  compsUsing: (n) => `Đội hình dùng ${n}`,
  heldBy: (c) => `trên ${c}`,
  relatedItems: 'Trang bị cùng loại',
};

const EN: EntityPageGuide = {
  augmentCategoryName: { economy: 'Economy', items: 'Items', combat: 'Combat', traits: 'Traits' },
  augmentIntro: (n, tier, cat, set, patch) =>
    `${n} is a ${tier}${cat ? ` in the ${cat} group` : ''} in TFT Set ${set}${patch ? ` (patch ${patch})` : ''}.`,
  augmentTierGuide: {
    1: 'Silver is the lowest augment tier: weaker effects than Gold or Prismatic, but a Silver augment that fits your board usually beats a higher-tier one your comp cannot use.',
    2: 'Gold is the middle tier: stronger than Silver but below Prismatic. Weigh it by how well it fits your carry and traits, not by its tier alone.',
    3: 'Prismatic is the highest tier with the strongest effects. When a Prismatic augment fits your comp, it usually shapes the rest of the game.',
  },
  augmentCategoryGuide: {
    economy:
      'Economy augments trade power now for gold, experience or resources later. They work best when your current board can hold HP, or when you plan to level early to find 4- and 5-cost champions. On a long loss streak with low HP, an economy augment can get you knocked out before it pays off.',
    items:
      'Item augments give extra components, completed items or special items. Their value depends on having a clear carry: items on the right holder make your board stronger at once, while items nobody can use are close to worthless.',
    combat:
      'Combat augments power up the champions on your board the moment you take them. They are the safe pick when you need to keep a win streak or save HP, and they shine when they match your comp style: tanks, magic damage or attack damage.',
    traits:
      'Trait augments are tied to one trait: an extra emblem, a higher breakpoint or a bonus effect for that trait’s champions. Take one only when your comp already plays, or will surely play, that trait.',
  },
  augmentStages: (s) => `This augment can be offered at the ${list(s)} augment selection.`,
  augmentStageAdvice: {
    '2-1': 'Taken at 2-1, an augment has almost the whole game to pay off, but your direction is not set yet, so flexible augments are usually safer than ones tied to a single trait.',
    '3-2': 'By 3-2 your direction is clearer: this is the time to pick augments that match your carry and the traits you are building.',
    '4-2': 'At 4-2 the game is in its deciding stage, so augments that add combat power right away usually beat ones that need time to build up.',
  },
  howToUse: 'How to use it',
  whenOffered: 'When it is offered',
  mentioned: 'Mentioned in the effect',
  relatedAugments: (cat, tier) => `Other ${tier}s${cat ? ` (${cat})` : ''}`,
  itemCategoryGuide: {
    component:
      'Components are the basic building blocks: two of them combine into a completed item. Components that build into many strong items are worth keeping flexible instead of slamming before your carry is clear.',
    craftable:
      'This item is combined from two components. Build it early once you know your carry: a completed item in the early game saves HP and keeps a streak going, and you can move it to the right holder as the comp comes together.',
    emblem:
      'An emblem gives its holder one extra trait, reaching a higher breakpoint without adding a champion. Put it on a champion that lacks the trait, preferably one sure to stay on your late-game board.',
    artifact:
      'Artifacts cannot be crafted from components: they come from augments, events or special rewards. Their effects are strong and unusual, so give them to the champion that uses the effect best rather than defaulting to your carry.',
    radiant:
      'Radiant items are upgraded versions of regular items, only available from augments or special rewards. Their stats are far higher than the base item, so put them on your main carry.',
  },
  itemStats: (n, tier, avg, top4, win) =>
    `In recent ranked games of every rank, boards with a champion holding ${n} averaged ${avg} in placement, with a ${top4}% top 4 rate and a ${win}% win rate. It currently sits in tier ${tier} of the item stats.`,
  itemVsAverage: (avg, mean) => {
    if (mean === undefined || !Number.isFinite(mean)) {
      return 'Boards that last longer finish more items, so almost every item averages better than the 4.5 placement of an eight-player lobby. Compare this item with the others in the item stats.';
    }
    const m = mean.toFixed(2);
    return avg <= mean - 0.15
      ? `That is clearly better than the average placement of all items (${m}).`
      : avg >= mean + 0.15
        ? `That is worse than the average placement of all items (${m}), so use it only when your comp needs this exact effect.`
        : `That is close to the average placement of all items (${m}): a steady item whose value depends on the holder.`;
  },
  emblemGrants: (n, t) => `${n} grants its holder the ${t} trait.`,
  inGames: 'Performance in games',
  holders: (n) => `Champions that use ${n}`,
  compsUsing: (n) => `Comps that use ${n}`,
  heldBy: (c) => `on ${c}`,
  relatedItems: 'Items of the same kind',
};

/** Guide copy for a page language, or null for locales that render data lists only. */
export function entityPageGuide(lang: SiteLang): EntityPageGuide | null {
  return lang === 'vi' ? VI : lang === 'en' ? EN : null;
}

/** Maps the dataset's augment category (stored in Vietnamese) to a language-neutral key. */
export function augmentCategoryKey(category: string | undefined): AugmentCategoryKey | null {
  switch (category) {
    case 'Kinh tế':
      return 'economy';
    case 'Trang bị':
      return 'items';
    case 'Giao tranh':
      return 'combat';
    case 'Tộc/Hệ':
      return 'traits';
    default:
      return null;
  }
}
