/**
 * Guide prose for the server-rendered champion, augment and item detail pages, in every language search engines index
 * them in (vi, en, ko, ja, zh-tw, pt-br, es since 02/01/2027).
 *
 * Why: those pages used to carry one description line (~50–70 words). Google crawled them and left
 * them out of the index ("Crawled – currently not indexed"). Each page now explains how its kind of
 * augment / item is played, when it shows up, and links the comps, champions and related entities
 * that use it — real data per page, with this copy as the connective text.
 *
 * A language without a guide here (th, id) renders only the data lists and stays noindex: write its guide before
 * taking it off CLOSED_LOCALES in scripts/lib/set19-locale-sources.mjs (`npm run test:locale-indexing`).
 */
import type { Champion } from '../../types/tft';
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
  // Champion pages
  /** Heading over the champion's items in each comp */
  unitBuilds: (name: string) => string;
  /** One comp: the champion ("Ahri 2★") and its items, already linked */
  unitBuild: (unit: string, items: string) => string;
  unitStats: (name: string) => string;
  unitStatsLine: (stats: Champion['stats']) => string;
}

function list(xs: string[], sep = ', '): string {
  return xs.join(sep);
}

/** pt-br and es tier labels in the plural: "Aumento de Plata" → "Aumentos de Plata" */
function plural(tierLabel: string): string {
  return tierLabel.replace(/^(Aumento|Aprimoramento)/, '$1s').replace('Prismático', 'Prismáticos');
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
    `Trong các trận xếp hạng gần đây (Vàng trở lên), đội hình có tướng cầm ${n} đạt hạng trung bình ${avg}, tỉ lệ Top 4 ${top4}% và Top 1 ${win}%. Món này đang ở hạng ${tier} trong bảng thống kê trang bị.`,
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
  unitBuilds: (n) => `Lên đồ ${n} theo từng đội hình`,
  unitBuild: (unit, items) => `${unit} cầm ${items}`,
  unitStats: (n) => `Chỉ số ${n} (1 sao)`,
  unitStatsLine: (s) =>
    `Máu ${s.hp}, Giáp ${s.armor}, Kháng Phép ${s.magicResist}, Sát Thương ${s.damage}, Tốc Độ Đánh ${s.attackSpeed}, tầm đánh ${s.range} ô, Năng Lượng ${s.initialMana}/${s.mana}.`,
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
    `In recent ranked games (Gold and above), boards with a champion holding ${n} averaged ${avg} in placement, with a ${top4}% top 4 rate and a ${win}% win rate. It currently sits in tier ${tier} of the item stats.`,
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
  unitBuilds: (n) => `${n} items in each comp`,
  unitBuild: (unit, items) => `${unit} with ${items}`,
  unitStats: (n) => `${n} base stats (1-star)`,
  unitStatsLine: (s) =>
    `Health ${s.hp}, Armor ${s.armor}, Magic Resist ${s.magicResist}, Attack Damage ${s.damage}, Attack Speed ${s.attackSpeed}, range ${s.range}, Mana ${s.initialMana}/${s.mana}.`,
};

const KO: EntityPageGuide = {
  augmentCategoryName: { economy: '운영', items: '아이템', combat: '전투', traits: '시너지' },
  augmentIntro: (n, tier, cat, set, patch) =>
    `${n}: 롤토체스 시즌 ${set}${patch ? ` (${patch} 패치)` : ''}의 ${tier}${cat ? `, ${cat} 계열` : ''}입니다.`,
  augmentTierGuide: {
    1: '실버는 가장 낮은 증강 등급입니다. 골드나 프리즘보다 효과는 약하지만, 덱에 잘 맞는 실버 증강이 덱에서 쓰지 못하는 높은 등급 증강보다 나은 경우가 많습니다.',
    2: '골드는 중간 등급으로, 실버보다 강하고 프리즘보다 약합니다. 등급만 보지 말고 메인 캐리와 시너지에 얼마나 맞는지를 기준으로 고르세요.',
    3: '프리즘은 효과가 가장 강한 최고 등급입니다. 덱에 맞는 프리즘 증강을 얻으면 남은 게임의 방향이 정해지는 경우가 많습니다.',
  },
  augmentCategoryGuide: {
    economy:
      '운영 증강은 당장의 전력을 포기하고 나중에 골드, 경험치, 자원을 얻습니다. 지금 보드로 체력을 지킬 수 있거나, 빨리 레벨업해 4~5코스트 챔피언을 찾을 계획일 때 가장 좋습니다. 연패 중이고 체력이 낮다면 이득을 보기 전에 탈락할 수 있습니다.',
    items:
      '아이템 증강은 재료 아이템, 완성 아이템, 특수 아이템을 추가로 줍니다. 가치는 메인 캐리가 정해졌는지에 달려 있습니다. 맞는 챔피언이 들면 바로 강해지지만, 쓸 챔피언이 없으면 거의 쓸모가 없습니다.',
    combat:
      '전투 증강은 고르는 즉시 보드의 챔피언을 강화합니다. 연승을 이어가거나 체력을 지켜야 할 때 안전한 선택이며, 탱커, 마법 피해, 기본 공격 등 내 덱의 방식과 맞을 때 가장 강합니다.',
    traits:
      '시너지 증강은 특정 시너지 하나와 연결됩니다. 상징을 주거나, 더 높은 단계를 열어 주거나, 그 시너지 챔피언에게 추가 효과를 줍니다. 이미 그 시너지를 쓰고 있거나 확실히 갈 때만 고르세요.',
  },
  augmentStages: (s) => `이 증강은 ${list(s)} 증강 선택에서 나올 수 있습니다.`,
  augmentStageAdvice: {
    '2-1': '2-1에 고른 증강은 거의 게임 내내 효과를 봅니다. 다만 아직 덱 방향이 정해지지 않았으므로, 시너지 하나에 묶인 증강보다 어디에나 맞는 증강이 더 안전합니다.',
    '3-2': '3-2에는 방향이 더 뚜렷해집니다. 메인 캐리와 모으고 있는 시너지에 맞는 증강을 고를 때입니다.',
    '4-2': '4-2는 승부가 갈리는 시점입니다. 시간이 지나야 좋아지는 증강보다 바로 전투력을 올려 주는 증강이 대체로 낫습니다.',
  },
  howToUse: '사용법',
  whenOffered: '등장 시점',
  mentioned: '효과에 나오는 항목',
  relatedAugments: (cat, tier) => `다른 ${tier}${cat ? ` (${cat})` : ''}`,
  itemCategoryGuide: {
    component:
      '재료 아이템은 기본 재료로, 두 개를 합치면 완성 아이템이 됩니다. 강한 아이템으로 많이 이어지는 재료는 메인 캐리가 정해지기 전에 급히 합치지 말고 남겨 두는 편이 좋습니다.',
    craftable:
      '재료 아이템 두 개로 만드는 아이템입니다. 메인 캐리가 정해지면 일찍 만드세요. 초반의 완성 아이템은 체력을 지키고 연승을 이어 주며, 덱이 갖춰지면 맞는 챔피언에게 옮길 수 있습니다.',
    emblem:
      '상징은 장착한 챔피언에게 시너지를 하나 더 줘서, 챔피언을 추가하지 않고도 더 높은 단계를 열 수 있게 합니다. 그 시너지가 없는 챔피언 중 후반까지 보드에 남을 챔피언에게 주세요.',
    artifact:
      '유물은 재료 아이템으로 만들 수 없고 증강, 이벤트, 특별 보상으로만 얻습니다. 효과가 강하고 독특하므로 무조건 메인 캐리에게 주기보다 그 효과를 가장 잘 살리는 챔피언에게 주세요.',
    radiant:
      '찬란한 아이템은 일반 아이템의 강화판으로, 증강이나 특별 보상으로만 얻습니다. 능력치가 일반 아이템보다 훨씬 높으니 메인 캐리에게 주세요.',
  },
  itemStats: (n, tier, avg, top4, win) =>
    `최근 랭크 게임(골드 이상)에서 ${n} 착용 챔피언이 있는 덱의 평균 등수는 ${avg}, 순방률은 ${top4}%, 1등률은 ${win}%입니다. 현재 아이템 통계에서 ${tier}티어입니다.`,
  itemVsAverage: (avg, mean) => {
    if (mean === undefined || !Number.isFinite(mean)) {
      return '오래 살아남은 덱일수록 완성 아이템이 많기 때문에, 거의 모든 아이템의 평균 등수가 8인 게임의 평균인 4.5보다 좋게 나옵니다. 아이템 통계에서 다른 아이템과 비교해 보세요.';
    }
    const m = mean.toFixed(2);
    return avg <= mean - 0.15
      ? `전체 아이템 평균 등수(${m})보다 확실히 좋습니다.`
      : avg >= mean + 0.15
        ? `전체 아이템 평균 등수(${m})보다 나쁘므로, 덱에 꼭 이 효과가 필요할 때만 쓰세요.`
        : `전체 아이템 평균 등수(${m})와 비슷합니다. 무난한 아이템이며 누가 드느냐에 따라 가치가 달라집니다.`;
  },
  emblemGrants: (n, t) => `${n}: 장착한 챔피언에게 ${t} 시너지를 줍니다.`,
  inGames: '실전 성적',
  holders: (n) => `${n} 추천 챔피언`,
  compsUsing: (n) => `${n} 사용 덱`,
  heldBy: (c) => `${c} 착용`,
  relatedItems: '같은 종류의 아이템',
  unitBuilds: (n) => `덱별 ${n} 아이템`,
  unitBuild: (unit, items) => `${unit} – ${items}`,
  unitStats: (n) => `${n} 기본 능력치 (1성)`,
  unitStatsLine: (s) =>
    `체력 ${s.hp}, 방어력 ${s.armor}, 마법 저항력 ${s.magicResist}, 공격력 ${s.damage}, 공격 속도 ${s.attackSpeed}, 사거리 ${s.range}, 마나 ${s.initialMana}/${s.mana}.`,
};

const JA: EntityPageGuide = {
  augmentCategoryName: { economy: 'エコノミー', items: 'アイテム', combat: '戦闘', traits: '特性' },
  augmentIntro: (n, tier, cat, set, patch) =>
    `${n}は TFT セット${set}${patch ? `（パッチ${patch}）` : ''}の${tier}${cat ? `で、${cat}系に分類されます` : 'です'}。`,
  augmentTierGuide: {
    1: 'シルバーは最も低いオーグメントのティアです。効果はゴールドやプリズムより控えめですが、盤面に合うシルバーは、構成で活かせない上位ティアより役立つことがよくあります。',
    2: 'ゴールドは中間のティアで、シルバーより強く、プリズムには及びません。ティアだけで決めず、キャリーと特性にどれだけ合うかで選びましょう。',
    3: 'プリズムは効果が最も強い最上位のティアです。構成に合うプリズムを取れたら、その後の試合の方向がほぼ決まります。',
  },
  augmentCategoryGuide: {
    economy:
      'エコノミー系オーグメントは、今の強さと引き換えに後からゴールドや経験値などの資源を得るものです。今の盤面で体力を守れるとき、または早くレベルを上げて4～5コストのチャンピオンを探すときに向いています。連敗中で体力が低いと、元を取る前に脱落しかねません。',
    items:
      'アイテム系オーグメントは、素材、完成アイテム、特殊なアイテムを追加でくれます。価値はキャリーが決まっているかどうかで変わります。合うチャンピオンに持たせればすぐ強くなりますが、使い手がいなければほとんど意味がありません。',
    combat:
      '戦闘系オーグメントは、選んだ瞬間から盤面のチャンピオンを強化します。連勝を続けたいときや体力を守りたいときの安全な選択で、タンク、魔法ダメージ、通常攻撃など構成の戦い方に合うと特に強力です。',
    traits:
      '特性系オーグメントは一つの特性に結び付いています。紋章をくれる、上の発動段階に届く、その特性のチャンピオンに追加効果が付く、といった内容です。その特性をすでに使っているか、必ず使うときだけ選びましょう。',
  },
  augmentStages: (s) => `このオーグメントは${list(s)}のオーグメント選択で出ることがあります。`,
  augmentStageAdvice: {
    '2-1': '2-1で取ったオーグメントは試合のほぼ最後まで効きます。ただし方針はまだ決まっていないので、一つの特性に縛られるものより、どの構成でも使えるものが無難です。',
    '3-2': '3-2になると方針がはっきりしてきます。キャリーと集めている特性に合うオーグメントを選ぶタイミングです。',
    '4-2': '4-2は勝負どころです。育つまで時間がかかるものより、すぐに戦闘力が上がるオーグメントのほうがたいてい有利です。',
  },
  howToUse: '使い方',
  whenOffered: '出るタイミング',
  mentioned: '効果に出てくるもの',
  relatedAugments: (cat, tier) => `他の${tier}${cat ? `（${cat}）` : ''}`,
  itemCategoryGuide: {
    component:
      '素材は基本となるパーツで、2つ合わせると完成アイテムになります。強いアイテムに多くつながる素材は、キャリーが決まる前に急いで合成せず、残しておくのがおすすめです。',
    craftable:
      '素材2つから合成するアイテムです。キャリーが決まったら早めに作りましょう。序盤の完成アイテムは体力を守り連勝を支え、構成が整ったら本来の持ち主に移せます。',
    emblem:
      '紋章は持たせたチャンピオンに特性を一つ追加し、チャンピオンを増やさずに上の発動段階へ届かせます。その特性を持たず、終盤まで盤面に残るチャンピオンに持たせましょう。',
    artifact:
      'アーティファクトは素材から合成できず、オーグメント、イベント、特別な報酬で手に入ります。効果は強力で個性的なので、とりあえずキャリーに渡すのではなく、効果を一番活かせるチャンピオンに持たせましょう。',
    radiant:
      'レディアントアイテムは通常アイテムの強化版で、オーグメントか特別な報酬でしか手に入りません。数値が元のアイテムより大幅に高いので、メインキャリーに持たせましょう。',
  },
  itemStats: (n, tier, avg, top4, win) =>
    `直近のランク戦（ゴールド以上）では、${n}を持つチャンピオンがいる盤面の平均順位は${avg}、トップ4率は${top4}%、1位率は${win}%でした。現在のアイテム統計ではティア${tier}です。`,
  itemVsAverage: (avg, mean) => {
    if (mean === undefined || !Number.isFinite(mean)) {
      return '長く生き残る盤面ほど完成アイテムが増えるため、ほぼすべてのアイテムの平均順位は8人対戦の平均である4.5より良くなります。アイテム統計で他のアイテムと比べてみてください。';
    }
    const m = mean.toFixed(2);
    return avg <= mean - 0.15
      ? `全アイテムの平均順位（${m}）よりはっきり良い成績です。`
      : avg >= mean + 0.15
        ? `全アイテムの平均順位（${m}）より悪いので、構成にこの効果がどうしても必要なときだけ使いましょう。`
        : `全アイテムの平均順位（${m}）とほぼ同じです。安定したアイテムで、価値は持たせる相手次第です。`;
  },
  emblemGrants: (n, t) => `${n}を持たせたチャンピオンに「${t}」の特性が付きます。`,
  inGames: '実戦での成績',
  holders: (n) => `${n}を持たせたいチャンピオン`,
  compsUsing: (n) => `${n}を使う構成`,
  heldBy: (c) => `${c}が装備`,
  relatedItems: '同じ種類のアイテム',
  unitBuilds: (n) => `構成別の${n}のアイテム`,
  unitBuild: (unit, items) => `${unit} – ${items}`,
  unitStats: (n) => `${n}の基本ステータス（星1）`,
  unitStatsLine: (s) =>
    `体力${s.hp}、物理防御${s.armor}、魔法防御${s.magicResist}、攻撃力${s.damage}、攻撃速度${s.attackSpeed}、射程${s.range}、マナ${s.initialMana}/${s.mana}。`,
};

const ZH_TW: EntityPageGuide = {
  augmentCategoryName: { economy: '經濟', items: '裝備', combat: '戰鬥', traits: '羈絆' },
  augmentIntro: (n, tier, cat, set, patch) =>
    `${n} 是聯盟戰棋第${set}季${patch ? `（${patch} 版本）` : ''}的${tier}${cat ? `，屬於${cat}類` : ''}。`,
  augmentTierGuide: {
    1: '白銀是最低的增幅裝置階級，效果比黃金和稜鏡弱。不過，適合自己陣容的白銀增幅裝置，往往比陣容用不上的高階增幅裝置更好。',
    2: '黃金是中間階級，比白銀強、比稜鏡弱。選擇時要看它和主C、羈絆合不合，不要只看階級。',
    3: '稜鏡是效果最強的最高階級。拿到適合陣容的稜鏡增幅裝置時，通常接下來整場的方向就定了。',
  },
  augmentCategoryGuide: {
    economy:
      '經濟類增幅裝置是用眼前的戰力換取之後的金幣、經驗或資源。目前的陣容守得住血量，或打算提早升級找 4、5 費英雄時最適合。如果正在連敗、血量又低，很可能還沒回本就被淘汰。',
    items:
      '裝備類增幅裝置會多給基礎裝備、成裝或特殊裝備。價值取決於主C是否已經確定：交給對的英雄，陣容馬上變強；沒有人用得上，就幾乎沒有作用。',
    combat:
      '戰鬥類增幅裝置一選就會增強場上的英雄。需要維持連勝或保住血量時，這是穩妥的選擇；和陣容打法相符時最強，例如坦克、魔法傷害或普攻輸出。',
    traits:
      '羈絆類增幅裝置只和一種羈絆有關：多給一個徽章、幫你達到更高階段，或為該羈絆的英雄增加效果。只有已經在玩、或確定會玩這個羈絆時才選。',
  },
  augmentStages: (s) => `這個增幅裝置可能在 ${list(s, '、')} 的增幅裝置選擇中出現。`,
  augmentStageAdvice: {
    '2-1': '在 2-1 拿到的增幅裝置幾乎整場都能發揮作用，但這時陣容方向還沒定，所以泛用的增幅裝置通常比綁定單一羈絆的增幅裝置更安全。',
    '3-2': '到了 3-2，方向比較明確，這時該選適合主C和目前羈絆的增幅裝置。',
    '4-2': '4-2 已經進入決勝階段，能立刻提升戰力的增幅裝置，通常比需要時間累積的增幅裝置更好。',
  },
  howToUse: '使用方式',
  whenOffered: '出現時機',
  mentioned: '效果中提到的內容',
  relatedAugments: (cat, tier) => `其他${tier}${cat ? `（${cat}）` : ''}`,
  itemCategoryGuide: {
    component:
      '基礎裝備是最基本的材料，兩件可以合成一件成裝。能合成多種強力裝備的材料，在主C還沒確定前最好先留著，不要急著合成。',
    craftable:
      '這件裝備由兩件基礎裝備合成。確定主C後就可以早點合成：前期有成裝能保住血量、延續連勝，等陣容成形後再交給合適的英雄。',
    emblem:
      '徽章會讓持有的英雄多一種羈絆，不必多上一名英雄就能達到更高階段。請交給原本沒有這個羈絆、而且後期一定會留在場上的英雄。',
    artifact:
      '神器無法用基礎裝備合成，只能從增幅裝置、事件或特殊獎勵取得。效果強而且很特別，所以應該交給最能發揮效果的英雄，而不是一律給主C。',
    radiant:
      '聖光裝備是一般裝備的強化版，只能從增幅裝置或特殊獎勵取得。數值遠高於一般版本，適合交給主C。',
  },
  itemStats: (n, tier, avg, top4, win) =>
    `在近期的積分對戰中（金牌以上），有英雄持有 ${n} 的陣容平均名次為 ${avg}，前四率 ${top4}%，第一率 ${win}%。目前在裝備數據中屬於 ${tier} 級。`,
  itemVsAverage: (avg, mean) => {
    if (mean === undefined || !Number.isFinite(mean)) {
      return '撐得越久的陣容，做出的成裝越多，所以幾乎每件裝備的平均名次都會優於八人對局的平均值 4.5。請在裝備數據中和其他裝備比較。';
    }
    const m = mean.toFixed(2);
    return avg <= mean - 0.15
      ? `明顯優於所有裝備的平均名次（${m}）。`
      : avg >= mean + 0.15
        ? `比所有裝備的平均名次（${m}）差，只有陣容真的需要這個效果時才使用。`
        : `和所有裝備的平均名次（${m}）差不多：表現穩定，價值取決於由誰持有。`;
  },
  emblemGrants: (n, t) => `${n} 會讓持有的英雄獲得「${t}」羈絆。`,
  inGames: '實戰表現',
  holders: (n) => `適合 ${n} 的英雄`,
  compsUsing: (n) => `使用 ${n} 的陣容`,
  heldBy: (c) => `由${c}持有`,
  relatedItems: '同類裝備',
  unitBuilds: (n) => `${n} 在各陣容的出裝`,
  unitBuild: (unit, items) => `${unit} – ${items}`,
  unitStats: (n) => `${n} 基礎數值（1 星）`,
  unitStatsLine: (s) =>
    `生命 ${s.hp}、物理防禦 ${s.armor}、魔法防禦 ${s.magicResist}、物理攻擊 ${s.damage}、攻擊速度 ${s.attackSpeed}、射程 ${s.range}、魔力 ${s.initialMana}/${s.mana}。`,
};

const PT_BR: EntityPageGuide = {
  augmentCategoryName: { economy: 'Economia', items: 'Itens', combat: 'Combate', traits: 'Características' },
  augmentIntro: (n, tier, cat, set, patch) =>
    `${n} é um ${tier}${cat ? ` do grupo ${cat}` : ''} no TFT Set ${set}${patch ? ` (patch ${patch})` : ''}.`,
  augmentTierGuide: {
    1: 'Prata é o nível mais baixo de aprimoramento: os efeitos são mais fracos que os de Ouro e Prismático, mas um aprimoramento de Prata que combina com o seu tabuleiro costuma valer mais que um de nível superior que a sua comp não consegue usar.',
    2: 'Ouro é o nível intermediário: mais forte que Prata e abaixo de Prismático. Avalie o quanto ele combina com o seu carry e as suas características, e não só o nível.',
    3: 'Prismático é o nível mais alto, com os efeitos mais fortes. Quando um aprimoramento Prismático combina com a sua comp, ele costuma definir o resto da partida.',
  },
  augmentCategoryGuide: {
    economy:
      'Aprimoramentos de economia trocam força agora por ouro, experiência ou recursos depois. Funcionam melhor quando o seu tabuleiro atual consegue segurar a vida, ou quando você pretende subir de nível cedo para achar campeões de custo 4 e 5. Com uma sequência longa de derrotas e pouca vida, você pode ser eliminado antes de o aprimoramento render.',
    items:
      'Aprimoramentos de itens dão componentes, itens completos ou itens especiais a mais. O valor depende de ter um carry definido: itens no portador certo deixam o tabuleiro mais forte na hora, e itens que ninguém usa quase não valem nada.',
    combat:
      'Aprimoramentos de combate fortalecem os campeões do tabuleiro assim que você os escolhe. São a opção segura quando você precisa manter uma sequência de vitórias ou poupar vida, e brilham quando combinam com o estilo da comp: tanques, dano mágico ou dano de ataque.',
    traits:
      'Aprimoramentos de característica são ligados a uma única característica: um emblema extra, um nível mais alto ou um bônus para os campeões dela. Escolha só quando a sua comp já joga, ou com certeza vai jogar, essa característica.',
  },
  augmentStages: (s) => `Este aprimoramento pode aparecer na escolha de aprimoramentos do ${list(s)}.`,
  augmentStageAdvice: {
    '2-1': 'Escolhido no 2-1, um aprimoramento tem quase a partida inteira para render, mas a sua direção ainda não está definida. Por isso, aprimoramentos flexíveis costumam ser mais seguros que os presos a uma só característica.',
    '3-2': 'No 3-2 a sua direção está mais clara: é a hora de escolher aprimoramentos que combinam com o seu carry e com as características que você está montando.',
    '4-2': 'No 4-2 a partida está na fase decisiva, então aprimoramentos que dão força de combate na hora costumam valer mais que os que precisam de tempo para crescer.',
  },
  howToUse: 'Como usar',
  whenOffered: 'Quando aparece',
  mentioned: 'Citados no efeito',
  relatedAugments: (cat, tier) => `Outros ${plural(tier)}${cat ? ` (${cat})` : ''}`,
  itemCategoryGuide: {
    component:
      'Componentes são as peças básicas: dois deles formam um item completo. Vale guardar os componentes que viram vários itens fortes, em vez de combinar com pressa antes de o seu carry estar definido.',
    craftable:
      'Este item é feito com dois componentes. Monte cedo quando já souber quem é o seu carry: um item completo no começo da partida poupa vida e mantém a sequência de vitórias, e você pode passá-lo ao portador certo quando a comp tomar forma.',
    emblem:
      'Um emblema dá uma característica extra a quem o segura e permite chegar a um nível mais alto sem colocar outro campeão. Coloque em um campeão que não tenha essa característica, de preferência um que com certeza fique no tabuleiro até o fim da partida.',
    artifact:
      'Artefatos não são feitos com componentes: eles vêm de aprimoramentos, eventos ou recompensas especiais. Os efeitos são fortes e incomuns, então entregue ao campeão que melhor aproveita o efeito, e não automaticamente ao seu carry.',
    radiant:
      'Itens radiantes são versões melhoradas dos itens comuns e só vêm de aprimoramentos ou recompensas especiais. Os atributos são bem maiores que os do item comum, então coloque no seu carry principal.',
  },
  itemStats: (n, tier, avg, top4, win) =>
    `Em partidas ranqueadas recentes (de Ouro para cima), tabuleiros com um campeão segurando ${n} tiveram colocação média de ${avg}, com ${top4}% de top 4 e ${win}% de vitória. Hoje ele está no tier ${tier} das estatísticas de itens.`,
  itemVsAverage: (avg, mean) => {
    if (mean === undefined || !Number.isFinite(mean)) {
      return 'Tabuleiros que duram mais completam mais itens, então quase todo item tem média melhor que os 4.5 de uma partida de oito jogadores. Compare este item com os outros nas estatísticas de itens.';
    }
    const m = mean.toFixed(2);
    return avg <= mean - 0.15
      ? `É claramente melhor que a colocação média de todos os itens (${m}).`
      : avg >= mean + 0.15
        ? `É pior que a colocação média de todos os itens (${m}), então use só quando a sua comp precisar exatamente deste efeito.`
        : `É próximo da colocação média de todos os itens (${m}): um item estável, cujo valor depende de quem o segura.`;
  },
  emblemGrants: (n, t) => `${n} dá a característica ${t} a quem o segura.`,
  inGames: 'Desempenho nas partidas',
  holders: (n) => `Campeões que usam ${n}`,
  compsUsing: (n) => `Comps que usam ${n}`,
  heldBy: (c) => `em ${c}`,
  relatedItems: 'Itens do mesmo tipo',
  unitBuilds: (n) => `Itens de ${n} em cada comp`,
  unitBuild: (unit, items) => `${unit} com ${items}`,
  unitStats: (n) => `Atributos básicos de ${n} (1 estrela)`,
  unitStatsLine: (s) =>
    `Vida ${s.hp}, Armadura ${s.armor}, Resistência Mágica ${s.magicResist}, Dano de Ataque ${s.damage}, Velocidade de Ataque ${s.attackSpeed}, alcance ${s.range}, Mana ${s.initialMana}/${s.mana}.`,
};

const ES: EntityPageGuide = {
  augmentCategoryName: { economy: 'Economía', items: 'Objetos', combat: 'Combate', traits: 'Rasgos' },
  augmentIntro: (n, tier, cat, set, patch) =>
    `${n} es un ${tier}${cat ? ` del grupo ${cat}` : ''} en TFT Set ${set}${patch ? ` (parche ${patch})` : ''}.`,
  augmentTierGuide: {
    1: 'Plata es el nivel más bajo de aumento: sus efectos son más débiles que los de Oro y Prismático, pero un aumento de Plata que encaja en tu tablero suele ser mejor que uno de nivel superior que tu comp no puede aprovechar.',
    2: 'Oro es el nivel intermedio: más fuerte que Plata y por debajo de Prismático. Valora cuánto encaja con tu carry y tus rasgos, no solo el nivel.',
    3: 'Prismático es el nivel más alto, con los efectos más fuertes. Cuando un aumento Prismático encaja con tu comp, suele marcar el resto de la partida.',
  },
  augmentCategoryGuide: {
    economy:
      'Los aumentos de economía cambian fuerza ahora por oro, experiencia o recursos más adelante. Funcionan mejor cuando tu tablero actual aguanta la vida, o cuando planeas subir de nivel pronto para buscar campeones de costo 4 y 5. Con una racha larga de derrotas y poca vida, puedes quedar eliminado antes de que el aumento rinda.',
    items:
      'Los aumentos de objetos dan componentes, objetos completos u objetos especiales adicionales. Su valor depende de tener un carry claro: los objetos en el portador correcto refuerzan el tablero al instante, y los que nadie puede usar apenas valen nada.',
    combat:
      'Los aumentos de combate refuerzan a los campeones del tablero en cuanto los eliges. Son la opción segura cuando necesitas mantener una racha de victorias o ahorrar vida, y destacan cuando encajan con el estilo de tu comp: tanques, daño mágico o daño de ataque.',
    traits:
      'Los aumentos de rasgo van ligados a un solo rasgo: un emblema extra, un nivel más alto o un efecto adicional para los campeones de ese rasgo. Elige uno solo si tu comp ya juega, o va a jugar seguro, ese rasgo.',
  },
  augmentStages: (s) => `Este aumento puede aparecer en la elección de aumentos de la ${list(s)}.`,
  augmentStageAdvice: {
    '2-1': 'Elegido en la 2-1, un aumento tiene casi toda la partida para rendir, pero tu dirección aún no está definida. Por eso, los aumentos flexibles suelen ser más seguros que los ligados a un solo rasgo.',
    '3-2': 'En la 3-2 tu dirección está más clara: es el momento de elegir aumentos que encajen con tu carry y con los rasgos que estás armando.',
    '4-2': 'En la 4-2 la partida entra en su fase decisiva, así que los aumentos que dan fuerza de combate al instante suelen superar a los que necesitan tiempo para crecer.',
  },
  howToUse: 'Cómo usarlo',
  whenOffered: 'Cuándo aparece',
  mentioned: 'Mencionados en el efecto',
  relatedAugments: (cat, tier) => `Otros ${plural(tier)}${cat ? ` (${cat})` : ''}`,
  itemCategoryGuide: {
    component:
      'Los componentes son las piezas básicas: dos de ellos forman un objeto completo. Conviene guardar los componentes que sirven para varios objetos fuertes en lugar de combinarlos con prisa antes de tener claro tu carry.',
    craftable:
      'Este objeto se combina con dos componentes. Ármalo pronto cuando ya sepas quién es tu carry: un objeto completo al principio de la partida ahorra vida y mantiene la racha de victorias, y puedes pasarlo al portador correcto cuando la comp tome forma.',
    emblem:
      'Un emblema da un rasgo adicional a quien lo lleva y permite llegar a un nivel más alto sin añadir otro campeón. Ponlo en un campeón que no tenga el rasgo, mejor si es uno que seguro seguirá en tu tablero al final de la partida.',
    artifact:
      'Los artefactos no se combinan con componentes: salen de aumentos, eventos o recompensas especiales. Sus efectos son fuertes y poco comunes, así que dáselos al campeón que mejor aproveche el efecto, no siempre a tu carry.',
    radiant:
      'Los objetos radiantes son versiones mejoradas de los objetos normales y solo salen de aumentos o recompensas especiales. Sus estadísticas son mucho más altas que las del objeto normal, así que ponlos en tu carry principal.',
  },
  itemStats: (n, tier, avg, top4, win) =>
    `En partidas clasificatorias recientes (de Oro en adelante), los tableros con un campeón que lleva ${n} tuvieron una posición media de ${avg}, con un ${top4}% de top 4 y un ${win}% de victorias. Ahora está en el tier ${tier} de las estadísticas de objetos.`,
  itemVsAverage: (avg, mean) => {
    if (mean === undefined || !Number.isFinite(mean)) {
      return 'Los tableros que aguantan más completan más objetos, así que casi todos los objetos tienen una media mejor que el 4.5 de una partida de ocho jugadores. Compara este objeto con los demás en las estadísticas de objetos.';
    }
    const m = mean.toFixed(2);
    return avg <= mean - 0.15
      ? `Es claramente mejor que la posición media de todos los objetos (${m}).`
      : avg >= mean + 0.15
        ? `Es peor que la posición media de todos los objetos (${m}), así que úsalo solo cuando tu comp necesite justo este efecto.`
        : `Está cerca de la posición media de todos los objetos (${m}): un objeto estable cuyo valor depende de quién lo lleve.`;
  },
  emblemGrants: (n, t) => `${n} da el rasgo ${t} a quien lo lleva.`,
  inGames: 'Rendimiento en partidas',
  holders: (n) => `Campeones que usan ${n}`,
  compsUsing: (n) => `Comps que usan ${n}`,
  heldBy: (c) => `en ${c}`,
  relatedItems: 'Objetos del mismo tipo',
  unitBuilds: (n) => `Objetos de ${n} en cada comp`,
  unitBuild: (unit, items) => `${unit} con ${items}`,
  unitStats: (n) => `Estadísticas base de ${n} (1 estrella)`,
  unitStatsLine: (s) =>
    `Vida ${s.hp}, Armadura ${s.armor}, Resistencia Mágica ${s.magicResist}, Daño de Ataque ${s.damage}, Velocidad de Ataque ${s.attackSpeed}, alcance ${s.range}, Maná ${s.initialMana}/${s.mana}.`,
};

const GUIDES: Partial<Record<SiteLang, EntityPageGuide>> = { vi: VI, en: EN, ko: KO, ja: JA, 'zh-tw': ZH_TW, 'pt-br': PT_BR, es: ES };

/** Guide copy for a page language, or null for locales that render data lists only. */
export function entityPageGuide(lang: SiteLang): EntityPageGuide | null {
  return GUIDES[lang] ?? null;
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
