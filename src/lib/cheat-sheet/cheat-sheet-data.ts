/**
 * Numbers of /cheat-sheet that no other table of the site has: stage damage, augment tiers, encounters, orbs,
 * carousels, PvE drops and trait rewards. Shop odds, XP, pool sizes, interest and streak gold are NOT here: they come
 * from lib/tft-shop and the Roll Academy rules, so two pages can never print two values.
 *
 * Read by the page (cheat-sheet-tab.tsx) and by the server HTML (page-seo.ts). Drop odds are community-counted for
 * 19.2 (the game does not publish them); the page says so next to those tables.
 *
 * New patch: check the numbers, set CHEAT_SHEET_PATCH, then `node scripts/build-cheat-sheet-images.mjs` for the
 * downloadable pictures.
 */
export const CHEAT_SHEET_SET = 19;
export const CHEAT_SHEET_PATCH = '19.2';

export interface Copy {
  vi: string;
  en: string;
}

/** Base gold at the start of a round; from 2-2 on it stays at the last value. */
export const BASE_GOLD: ReadonlyArray<{ round: string; gold: number }> = [
  { round: '1-2', gold: 2 },
  { round: '1-3', gold: 2 },
  { round: '1-4', gold: 3 },
  { round: '2-1', gold: 4 },
  { round: '2-2+', gold: 5 },
];

/** Health lost on a defeat before adding 1 per surviving enemy unit. Stage 1 costs none. */
export const STAGE_DAMAGE: ReadonlyArray<{ stage: number; hp: number }> = [
  { stage: 2, hp: 2 },
  { stage: 3, hp: 6 },
  { stage: 4, hp: 7 },
  { stage: 5, hp: 10 },
  { stage: 6, hp: 12 },
  { stage: 7, hp: 17 },
  { stage: 8, hp: 150 },
];

export type RoundKind = 'encounter' | 'pvp' | 'augment' | 'carousel' | 'pve';
const LATE: readonly RoundKind[] = ['pvp', 'pvp', 'pvp', 'carousel', 'pvp', 'pvp', 'pve'];
const withAugment = (round: number): RoundKind[] => LATE.map((k, i) => (i === round - 1 ? 'augment' : k));
/** What each round is. The augment rounds (2-1, 3-2, 4-2) are fights against players too. */
export const ROUNDS: ReadonlyArray<{ stage: string; rounds: readonly RoundKind[] }> = [
  { stage: '1', rounds: ['encounter', 'pve', 'pve', 'pve'] },
  { stage: '2', rounds: withAugment(1) },
  { stage: '3', rounds: withAugment(2) },
  { stage: '4', rounds: withAugment(2) },
  { stage: '5+', rounds: LATE },
];
export const AUGMENT_ROUNDS = ['2-1', '3-2', '4-2'] as const;

export type AugmentTier = 'silver' | 'gold' | 'prismatic';
export const AUGMENT_TIERS: readonly AugmentTier[] = ['silver', 'gold', 'prismatic'];
/** Chance (%) of each run of three augment tiers when the encounter does not set them; most common first. */
export const AUGMENT_RUNS: ReadonlyArray<{ tiers: readonly [AugmentTier, AugmentTier, AugmentTier]; pct: number }> = (
  [
    ['ggg', 20.18], ['gsg', 16.51], ['sgg', 11.01], ['ggp', 11.01], ['gpg', 9.17], ['gps', 5.5], ['ssg', 4.59],
    ['ssp', 4.59], ['sgp', 4.59], ['psg', 3.67], ['gsp', 1.83], ['pgg', 1.83], ['spp', 0.92], ['gpp', 0.92],
    ['psp', 0.92], ['pgp', 0.92], ['ppg', 0.92], ['ppp', 0.92],
  ] as const
).map(([run, pct]) => ({
  tiers: [...run].map((c) => (c === 's' ? 'silver' : c === 'g' ? 'gold' : 'prismatic')) as [AugmentTier, AugmentTier, AugmentTier],
  pct,
}));

/** Chance (%) of a tier at the 1st, 2nd or 3rd augment (slot 0–2). */
export function augmentTierChance(tier: AugmentTier, slot: 0 | 1 | 2): number {
  return AUGMENT_RUNS.reduce((sum, run) => (run.tiers[slot] === tier ? sum + run.pct : sum), 0);
}

export interface Encounter {
  /** Who opens the show, by the champion's English name (portrait when the set has the unit) */
  host: string;
  name: Copy;
  effect: Copy;
  pct: number;
}
const enc = (pct: number, host: string, en: string, vi: string, effectEn: string, effectVi: string): Encounter => ({
  host, pct, name: { vi, en }, effect: { vi: effectVi, en: effectEn },
});
/** One of these opens every game. Two sites count the same odds (28/12/2026). */
export const ENCOUNTERS: readonly Encounter[] = [
  enc(6, 'Malzahar', 'Augment Crescendo', 'Khúc Cao Trào Nâng Cấp', 'Augments are silver, then gold, then prismatic.', 'Ba lần chọn Lõi lần lượt là Bạc, Vàng, Kim Cương.'),
  enc(6, 'Janna', 'Cheaper Levels', 'Lên Cấp Tiết Kiệm', 'Each level costs 2 XP less.', 'Mỗi cấp cần ít hơn 2 XP.'),
  enc(6, 'Mel', 'Golden Gala', 'Gala Hoàng Kim', 'All augments are gold.', 'Cả ba Lõi đều bậc Vàng.'),
  enc(6, 'Yuumi', 'Scouting Party', 'Biệt Đội Trinh Sát', '1 more augment reroll this game.', 'Thêm 1 lượt đổi Lõi trong trận.'),
  enc(4.5, 'Ekko', 'Completed Item Anvil', 'Gói Trang Bị Hoàn Chỉnh', 'Start with a completed item anvil.', 'Bắt đầu với 1 đe trang bị hoàn chỉnh.'),
  enc(4.5, 'Jinx', 'Component Anvils', 'Gói Trang Bị Thành Phần', 'Start with 2 component anvils.', 'Bắt đầu với 2 đe mảnh trang bị.'),
  enc(4.5, 'Illaoi', 'Gold Subscription', 'Gói Đăng Ký Vàng', 'Gold at the start of every stage, the same for all players.', 'Đầu mỗi giai đoạn nhận vàng, cả phòng như nhau.'),
  enc(4.5, 'Rell', 'Golden Finale', 'Kết Thúc Hoàng Kim', 'The last augment is gold.', 'Lõi cuối là bậc Vàng.'),
  enc(4.5, 'Ahri', 'Golden Prelude', 'Khúc Dạo Hoàng Kim', 'The first augment is gold.', 'Lõi đầu là bậc Vàng.'),
  enc(4.5, 'Gwen', "Gwen's Gifts", 'Món Quà Từ Gwen', 'After each of the first 2 carousels: a component and scissors that break an item apart.', 'Sau 2 Vòng Đi Chợ đầu, nhận 1 mảnh và 1 kéo tháo rời trang bị.'),
  enc(4.5, 'Alune', 'Item Forge', 'Lò Rèn Trang Bị', 'On 3-3: 2 random completed items and 2 Reforgers.', 'Vòng 3-3 nhận 2 trang bị hoàn chỉnh ngẫu nhiên và 2 Búa Rèn.'),
  enc(4.5, 'Teemo', 'Reroll Subscription', 'Gói Đổi Lại', 'Free shop rerolls at the start of every stage: 4 in stage 2, then 1 more each stage.', 'Đầu mỗi giai đoạn nhận lượt đổi miễn phí: 4 lượt ở giai đoạn 2, mỗi giai đoạn sau thêm 1.'),
  // Official 19.1 notes: "Tiệc Cua"; players know it as "Đầm Cua", its name in earlier sets
  enc(4.5, 'Scuttle Crab', 'Scuttle Party', 'Tiệc Cua (Đầm Cua)', 'PvE rounds become crabs that drop bonus loot.', 'Vòng đánh quái thay bằng cua, rơi thêm phần thưởng.'),
  enc(3.8, 'Qiyana', '2 Cost Start', 'Khởi Đầu Với Tướng 2 Vàng', 'Start with a random 2-cost champion.', 'Khởi đầu với 1 tướng 2 vàng ngẫu nhiên.'),
  enc(3.8, 'Seraphine', '3 Cost Start', 'Khởi Đầu Với Tướng 3 Vàng', 'Start with a random 3-cost champion.', 'Khởi đầu với 1 tướng 3 vàng ngẫu nhiên.'),
  enc(3.8, 'Kobuko', 'Upgraded Start', 'Nâng Cấp Khởi Điểm', 'Your starting champion is 2-star.', 'Tướng khởi đầu lên sẵn 2 sao.'),
  enc(3, 'Braum', 'Beat Drop', 'Đổi Nhịp', 'A powerful loot orb when you drop to 40 health.', 'Khi còn 40 máu, nhận 1 quả cầu phần thưởng mạnh.'),
  enc(3, 'Smeech', 'Emblem Ensemble', 'Bộ Sưu Tập Ấn', 'Start with 3 random emblems.', 'Bắt đầu với 3 Ấn ngẫu nhiên.'),
  enc(3, 'Nunu & Willump', 'Prismatic Finale', 'Kết Thúc Tối Thượng', 'The last augment is prismatic.', 'Lõi cuối là bậc Kim Cương.'),
  enc(3, 'Akali', 'Prismatic Opener', 'Mở Đầu Với Nâng Cấp Kim Cương', 'The first augment is prismatic.', 'Lõi đầu là bậc Kim Cương.'),
  enc(3, 'Rakan', 'Prismatic Party', 'Tiệc Kim Cương', 'All augments are prismatic.', 'Cả ba Lõi đều bậc Kim Cương.'),
  enc(3, 'Lee Sin', 'Star Attraction', 'Sức Hút Tinh Tú', 'A 5-cost champion holding a recommended item; it can be fielded from 4-6.', 'Nhận 1 tướng 5 vàng cầm sẵn trang bị, tới vòng 4-6 mới ra sân được.'),
  enc(2.3, 'Dr. Mundo', 'Lucky Treasure', 'Kho Báu May Mắn', 'On 3-5: a Radiant Lucky Item Chest.', 'Vòng 3-5 nhận 1 Rương Trang Bị Ánh Sáng May Mắn.'),
  enc(2.3, 'Sona', 'Prismatic Tour', 'Nhạc Hội Muôn Màu', 'All augments are prismatic, plus 3 different 1-cost Prismatic Tour champions.', 'Cả ba Lõi đều Kim Cương, thêm 3 tướng 1 vàng khác nhau của Nhạc Hội Muôn Màu.'),
  enc(1.5, 'Xayah', 'Superstar', 'Siêu Sao', 'Another copy of your starting champion every 3 combats.', 'Cứ 3 vòng giao tranh nhận thêm 1 bản sao tướng khởi đầu.'),
];

/** What an encounter changes: 25 names in one list were hard to scan (owner 28/12: "xem khá rối cho user"). By host. */
export const ENCOUNTER_GROUPS = {
  augments: ['Malzahar', 'Mel', 'Yuumi', 'Rell', 'Ahri', 'Nunu & Willump', 'Akali', 'Rakan', 'Sona'],
  items: ['Ekko', 'Jinx', 'Gwen', 'Alune', 'Smeech', 'Dr. Mundo'],
  units: ['Qiyana', 'Seraphine', 'Kobuko', 'Lee Sin', 'Xayah'],
  economy: ['Janna', 'Illaoi', 'Teemo', 'Scuttle Crab', 'Braum'],
} as const;
export type EncounterGroup = keyof typeof ENCOUNTER_GROUPS;

/**
 * A reward as space-separated parts, so the text exists once per language and unit costs keep their colour:
 * `g15` = 15 gold · `u4x2` = two 4-cost champions · `anvil` / `anvilx2` = a named part (REWARD_PARTS).
 */
export type Reward = string;
export const REWARD_PARTS: Readonly<Record<string, Copy>> = {
  component: { vi: 'mảnh trang bị', en: 'component' },
  anvil: { vi: 'đe mảnh', en: 'component anvil' },
  item: { vi: 'trang bị hoàn chỉnh', en: 'completed item' },
  itemAnvil: { vi: 'đe trang bị hoàn chỉnh', en: 'completed item anvil' },
  artifact: { vi: 'đe Tạo Tác', en: 'artifact anvil' },
  emblem: { vi: 'Ấn', en: 'emblem' },
  radiant: { vi: 'trang bị Ánh Sáng', en: 'Radiant item' },
  spatOrPan: { vi: 'Xẻng Vàng hoặc Chảo Vàng', en: 'Spatula or Frying Pan' },
  spatula: { vi: 'Xẻng Vàng', en: 'Spatula' },
  pan: { vi: 'Chảo Vàng', en: 'Frying Pan' },
  thief: { vi: 'Găng Đạo Tặc', en: "Thief's Gloves" },
  crown: { vi: 'Vương Miện Chiến Thuật', en: "Tactician's Crown" },
  reforger: { vi: 'Búa Rèn', en: 'Reforger' },
  remover: { vi: 'Nam Châm Ma Thuật', en: 'Magnetic Remover' },
  goldRemover: { vi: 'Nam Châm Hoàng Kim', en: 'Golden Item Remover' },
  duplicator: { vi: 'Máy Sao Chép Tướng', en: 'Champion Duplicator' },
  lesserDuplicator: { vi: 'Máy Sao Chép Tướng Cỡ Nhỏ', en: 'Lesser Champion Duplicator' },
  tinyDuplicator: { vi: 'Máy Sao Chép Tướng Tí Hon', en: 'Tiny Champion Duplicator' },
  masterwork: { vi: 'Nâng Cấp Tuyệt Phẩm', en: 'Masterwork Upgrade' },
  luckyRadiant: { vi: 'Rương Trang Bị Ánh Sáng May Mắn', en: 'Radiant Lucky Item Chest' },
  allRadiant: { vi: 'mọi trang bị thành Ánh Sáng', en: 'every item turns Radiant' },
  radiantSet: { vi: 'Ngọn Giáo Shojin, Vô Cực Kiếm và Kiếm Tử Thần bản Ánh Sáng', en: 'Radiant Spear of Shojin, Infinity Edge and Deathblade' },
};
/**
 * Picture(s) of each part: a file of public/cheat-sheet/rewards, or the apiName of an item of the set (its own icon).
 * `gold` and `item` are also used outside rewards (carousels).
 */
export const REWARD_ICONS: Readonly<Record<string, readonly string[]>> = {
  gold: ['gold.webp'],
  component: ['component.webp'],
  anvil: ['component-anvil.webp'],
  item: ['item.webp'],
  itemAnvil: ['item-anvil.webp'],
  artifact: ['artifact-anvil.webp'],
  emblem: ['emblem.webp'],
  radiant: ['radiant.webp'],
  spatOrPan: ['TFT_Item_Spatula', 'TFT_Item_FryingPan'],
  spatula: ['TFT_Item_Spatula'],
  pan: ['TFT_Item_FryingPan'],
  thief: ['TFT_Item_ThiefsGloves'],
  crown: ['TFT_Item_ForceOfNature'],
  reforger: ['reforger.webp'],
  remover: ['remover.webp'],
  goldRemover: ['golden-remover.webp'],
  duplicator: ['duplicator.webp'],
  lesserDuplicator: ['lesser-duplicator.webp'],
  tinyDuplicator: ['tiny-duplicator.webp'],
  masterwork: ['masterwork.webp'],
  luckyRadiant: ['radiant-chest.webp'],
  allRadiant: ['radiant.webp'],
  radiantSet: ['DA_SpearOfShojinRadiant', 'DA_InfinityEdgeRadiant', 'DA_DeathbladeRadiant'],
};
/** Parts that are one thing, never "1 …" */
const UNCOUNTED = new Set(['spatOrPan', 'allRadiant', 'radiantSet']);

export interface RewardPart {
  text: string;
  /** Cost of the champions in this part, for the rarity colour */
  cost?: number;
  icons: readonly string[];
}
export function rewardParts(reward: Reward, lang: 'vi' | 'en'): RewardPart[] {
  return reward.split(' ').map((part) => {
    const gold = /^g(\d+)$/.exec(part);
    if (gold) return { icons: REWARD_ICONS.gold, text: lang === 'vi' ? `${gold[1]} vàng` : `${gold[1]} gold` };
    const units = /^u(\d)(?:x(\d+))?$/.exec(part);
    if (units) {
      const n = Number(units[2] ?? 1);
      const cost = Number(units[1]);
      return { cost, icons: [`champion-${cost}.webp`], text: lang === 'vi' ? `${n} tướng ${cost} vàng` : `${n} ${cost}-cost${n > 1 ? 's' : ''}` };
    }
    const named = /^([a-zA-Z]+?)(?:x(\d+))?$/.exec(part);
    const copy = named && REWARD_PARTS[named[1]];
    if (!copy) throw new Error(`Unknown reward part "${part}"`);
    const icons = REWARD_ICONS[named[1]];
    if (UNCOUNTED.has(named[1])) return { icons, text: copy[lang] };
    const n = Number(named[2] ?? 1);
    const plural = lang === 'en' && n > 1 && !copy.en.endsWith('s') ? 's' : '';
    return { icons, text: `${n} ${copy[lang]}${plural}` };
  });
}
export const rewardText = (reward: Reward, lang: 'vi' | 'en') => rewardParts(reward, lang).map((p) => p.text).join(', ');

export type OrbColor = 'silver' | 'blue' | 'gold' | 'prismatic';
export interface OrbTable {
  orb: OrbColor;
  when: Copy;
  /** Average worth in gold */
  worth: number;
  rewards: ReadonlyArray<readonly [pct: number, reward: Reward]>;
}
const stages = (vi: string, en: string): Copy => ({ vi: `Giai đoạn ${vi}`, en: `Stage ${en}` });
export const ORBS: readonly OrbTable[] = [
  { orb: 'silver', when: stages('1–2', '1–2'), worth: 2, rewards: [[48, 'u1x2'], [47, 'u2'], [3, 'g2 reforger'], [1, 'g2 remover'], [1, 'lesserDuplicator']] },
  { orb: 'silver', when: stages('3 trở đi', '3+'), worth: 3, rewards: [[49, 'u3'], [46, 'g1 u2'], [3, 'g3 reforger'], [1, 'g3 remover'], [1, 'lesserDuplicator']] },
  { orb: 'blue', when: stages('1–3', '1–3'), worth: 6, rewards: [[33, 'u3x2'], [31, 'g3 u3'], [31, 'u2x3'], [2, 'u2x2 lesserDuplicator'], [2, 'g6 reforger'], [1, 'u3 duplicator']] },
  { orb: 'blue', when: stages('4 trở đi', '4+'), worth: 8, rewards: [[49, 'g4 u4'], [47, 'g2 u3x2'], [3, 'g8 reforger'], [1, 'g3 duplicator']] },
  { orb: 'gold', when: stages('2–3', '2–3'), worth: 15, rewards: [[20, 'g15'], [18, 'itemAnvil'], [15, 'g4 spatOrPan reforger'], [15, 'g6 u4x2'], [13, 'g2 u3x4'], [10, 'g1 thief'], [3, 'g6 duplicator'], [3, 'g2 duplicator lesserDuplicator'], [3, 'g5 u3x3']] },
  { orb: 'gold', when: stages('4 trở đi', '4+'), worth: 18, rewards: [[21, 'g13 u5'], [21, 'g2 anvilx2'], [16, 'g10 u4x2'], [16, 'g2 itemAnvil'], [11, 'g3 thief'], [5, 'g8 duplicator'], [5, 'g7 u5x2'], [5, 'g1 anvil spatOrPan reforger']] },
  { orb: 'prismatic', when: stages('3 trở đi', '3+'), worth: 40, rewards: [[15, 'artifactx2 remover'], [15, 'masterwork anvil remover'], [15, 'g24 masterwork'], [15, 'g10 luckyRadiant'], [15, 'g18 anvil itemAnvil pan reforger'], [15, 'g18 anvil itemAnvil spatula reforger'], [10, 'g25 artifact remover']] },
];

export const CAROUSELS: ReadonlyArray<{
  rounds: string;
  /** `icons`: REWARD_ICONS names; `components` = the eight components */
  offers: ReadonlyArray<readonly [pct: number, offer: Copy, icons: readonly string[]]>;
}> = [
  {
    rounds: '2-4, 3-4, 4-4',
    offers: [
      [82, { vi: 'Đủ 8 loại mảnh, cộng mảnh lẻ', en: 'All 8 components, plus an extra one' }, ['components', 'component']],
      [15, { vi: 'Đủ 8 loại mảnh, cộng Xẻng Vàng hoặc Chảo Vàng', en: 'All 8 components, plus a Spatula or Frying Pan' }, ['components', 'spatOrPan']],
      [3, { vi: 'Mảnh ngẫu nhiên, nhiều Xẻng Vàng hoặc Chảo Vàng', en: 'Random components, several Spatulas or Frying Pans' }, ['component', 'spatOrPan']],
    ],
  },
  {
    rounds: '5-4',
    offers: [
      [50, { vi: 'Trang bị hoàn chỉnh ngẫu nhiên', en: 'Random completed items' }, ['item']],
      [24, { vi: 'Trang bị hoàn chỉnh và 1 Ấn, cùng chung một mảnh gốc', en: 'Completed items and 1 emblem sharing one component' }, ['item', 'emblem']],
      [15, { vi: 'Trang bị hoàn chỉnh và 2 Ấn', en: 'Completed items and 2 emblems' }, ['item', 'emblem', 'emblem']],
      [10, { vi: 'Trang bị hoàn chỉnh và 3 Ấn', en: 'Completed items and 3 emblems' }, ['item', 'emblem', 'emblem', 'emblem']],
      [1, { vi: 'Toàn đồ tăng số tướng ra sân', en: 'Only items that raise your team size' }, ['crown']],
    ],
  },
  {
    rounds: '6-4',
    offers: [
      [50, { vi: 'Trang bị hoàn chỉnh và mảnh trang bị', en: 'Completed items and components' }, ['item', 'component']],
      [25, { vi: 'Trang bị hoàn chỉnh ngẫu nhiên', en: 'Random completed items' }, ['item']],
      [15, { vi: 'Trang bị hoàn chỉnh và 2 Ấn', en: 'Completed items and 2 emblems' }, ['item', 'emblem', 'emblem']],
      [10, { vi: 'Trang bị hoàn chỉnh và 3 Ấn', en: 'Completed items and 3 emblems' }, ['item', 'emblem', 'emblem', 'emblem']],
    ],
  },
];

/**
 * MetaTFT and TFT Flow agree on these (19.2): each stage has an 11.4% chance of the richer table, already counted in.
 * Everyone in the lobby gets the same drops: [chance %, components, silver, blue, gold, prismatic orbs].
 */
export type PveDrop = readonly [pct: number, components: number, silver: number, blue: number, gold: number, prismatic: number];
export const PVE_DROPS: ReadonlyArray<{ stage: number; drops: readonly PveDrop[] }> = [
  { stage: 1, drops: [[31.9, 3, 3, 0, 0, 0], [31.9, 3, 0, 1, 0, 0], [12.4, 2, 3, 1, 0, 0], [12.4, 2, 0, 2, 0, 0], [2.8, 5, 3, 0, 0, 0], [2.8, 5, 0, 1, 0, 0], [2.3, 4, 0, 1, 0, 0], [2.3, 3, 0, 2, 0, 0], [1.1, 3, 5, 0, 0, 0]] },
  { stage: 2, drops: [[17.7, 3, 1, 0, 0, 0], [17.7, 2, 1, 0, 0, 0], [17.7, 2, 0, 1, 0, 0], [13.3, 3, 0, 1, 0, 0], [13.3, 2, 2, 0, 0, 0], [5, 3, 3, 0, 0, 0], [5, 2, 1, 0, 1, 0], [4.4, 2, 1, 1, 0, 0], [4.4, 2, 0, 2, 0, 0], [1.4, 2, 0, 1, 1, 0]] },
  { stage: 3, drops: [[17.7, 4, 1, 0, 0, 0], [17.7, 4, 2, 0, 0, 0], [17.7, 3, 1, 1, 0, 0], [13.3, 3, 3, 0, 0, 0], [13.3, 3, 0, 2, 0, 0], [4.4, 4, 0, 1, 0, 0], [4.4, 2, 0, 2, 0, 0], [3.5, 3, 1, 0, 1, 0], [3.3, 5, 1, 0, 0, 0], [2.8, 3, 1, 0, 0, 1], [1.5, 3, 0, 1, 1, 0], [0.2, 4, 1, 0, 1, 0]] },
  { stage: 4, drops: [[17.7, 3, 2, 0, 0, 0], [17.7, 3, 1, 1, 0, 0], [17.7, 3, 2, 1, 0, 0], [13.3, 4, 1, 0, 0, 0], [13.3, 3, 3, 0, 0, 0], [4.4, 5, 1, 0, 0, 0], [4.4, 2, 0, 2, 0, 0], [3.6, 3, 1, 0, 1, 0], [3.4, 4, 1, 1, 0, 0], [3.1, 2, 2, 0, 0, 1], [0.9, 3, 0, 2, 1, 0], [0.3, 2, 0, 0, 1, 1]] },
];

/** One stage in one line: the fewest and most components, and the chance (%) of at least one orb of each colour. */
export function pveSummary(drops: readonly PveDrop[]) {
  const total = drops.reduce((sum, d) => sum + d[0], 0);
  const chance = (slot: 2 | 3 | 4 | 5) => (drops.reduce((sum, d) => (d[slot] > 0 ? sum + d[0] : sum), 0) / total) * 100;
  const counts = drops.map((d) => d[1]);
  return {
    min: Math.min(...counts),
    max: Math.max(...counts),
    orbs: { silver: chance(2), blue: chance(3), gold: chance(4), prismatic: chance(5) },
  };
}

/** Rewards of the two traits that pay out by a running score. `at` = Excitement (Hyperpop) or points (8-bit). */
export const TRAIT_REWARDS: ReadonlyArray<{ traitEn: string; score: Copy; rewards: ReadonlyArray<readonly [at: number, reward: Reward]> }> = [
  {
    traitEn: 'Hyperpop',
    score: { vi: 'Phấn Khích', en: 'Excitement' },
    rewards: [[5, 'g1'], [15, 'tinyDuplicator'], [50, 'g2'], [100, 'g3'], [200, 'g1 tinyDuplicator'], [350, 'u1 u2x2'], [450, 'g2 removerx2'], [600, 'lesserDuplicator'], [750, 'component'], [900, 'g9'], [1050, 'u4'], [1300, 'g3 anvil'], [1600, 'u4 u5'], [2050, 'componentx2'], [2400, 'emblem'], [2650, 'u5x2'], [2900, 'artifact'], [3300, 'g50'], [3750, 'g80 allRadiant crownx2']],
  },
  {
    traitEn: '8-Bit',
    score: { vi: 'Điểm', en: 'Score' },
    rewards: [[50000, 'g4'], [80000, 'g4 lesserDuplicator'], [125000, 'u5 u4'], [175000, 'thief'], [275000, 'item reforgerx2'], [500000, 'artifact'], [700000, 'radiantSet goldRemover'], [1000000, 'duplicatorx9']],
  },
];
