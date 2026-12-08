import { hasObservedSample } from '../../lib/observed-stats';
import {
  augmentById,
  calculateSynergies,
  champById,
  itemById,
  resolveCanonicalItemId,
  tftData,
} from '../../data/gameData';
import { onActiveSetChange } from '../../data/set-registry';
import { type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type {
  ActiveTrait,
  Augment,
  BoardUnit,
  Champion,
  ItemComboStat,
  MetaComp,
  PlaystyleTag,
} from '../../types/tft';
import { parseLevelPlan } from '../../lib/comp-level-plan';
import {
  capAdditionsFromLevelBoards,
  endLevelAdvice,
  planLevelSteps,
  type LevelStep,
  type LevelStepTemplate,
} from '../../lib/comp-guide-facts';
import { AP_CORE_ITEM_IDS } from './ItemBagOptimizer';
import type { LevelBoardVariant } from '../../lib/clustering/level-boards';

/** Drawer / full-screen comp view data: level timings, item holders, positioning tip, augments. */

const fiveCostChamps = (): Champion[] => tftData.champions.filter((c) => c.cost === 5 && !c.isSummon);
let FIVE_COST_CHAMPS = fiveCostChamps();
onActiveSetChange(() => {
  FIVE_COST_CHAMPS = fiveCostChamps();
});

/**
 * Units to add past the comp's lineup ("Cấp 9: + Ahri"). From the lineups players really end on at the
 * higher levels when the comp has them; comps that have them but never extend there get none. Without any
 * level data, only a Fast 9 comp gets the 5-costs that push its active traits (a reroll comp never goes 9).
 * The trait label is the active trait the unit adds to, if any.
 */
export function suggestLv9CapUnits(
  comp: MetaComp,
  synergies: ActiveTrait[],
  lang: Language
): { champ: Champion; sharedTrait?: string; level?: number }[] {
  const synergyByTrait = new Map<string, ActiveTrait>(synergies.map((s) => [s.trait.name, s]));
  const traitLabel = (c: Champion): string | undefined => {
    let label: string | undefined;
    for (let idx = 0; idx < c.traits.length; idx++) {
      const syn = synergyByTrait.get(c.traits[idx]);
      if (!syn) continue;
      const name = lang === 'en' ? c.traitsEn?.[idx] || c.traits[idx] : c.traits[idx];
      if (syn.nextBreakpoint !== null && syn.count + 1 >= syn.nextBreakpoint) return `${name} (${syn.nextBreakpoint})`;
      label ??= name;
    }
    return label;
  };

  if (comp.levelBoards?.length) {
    return capAdditionsFromLevelBoards(comp.units.map((u) => u.champId), comp.levelBoards)
      .map(({ champId, level }) => ({ champ: champById.get(champId), level }))
      .filter((x): x is { champ: Champion; level: number } => Boolean(x.champ && !x.champ.isSummon))
      .map(({ champ, level }) => ({ champ, level, sharedTrait: traitLabel(champ) }));
  }
  if (comp.playstyle !== 'Fast 9') return [];

  const placedIds = new Set(comp.units.map((u) => u.champId));
  const scored = FIVE_COST_CHAMPS.filter((c) => !placedIds.has(c.apiName)).map((c) => {
    let score = 0;
    for (const tName of c.traits) {
      const syn = synergyByTrait.get(tName);
      if (!syn) continue;
      score += syn.nextBreakpoint !== null && syn.count + 1 >= syn.nextBreakpoint ? 40 : 22;
    }
    return { champ: c, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.champ.apiName.localeCompare(b.champ.apiName))
    .slice(0, 3)
    .map(({ champ }) => ({ champ, level: 9, sharedTrait: traitLabel(champ) }));
}

export function buildPositioningTip(
  comp: MetaComp,
  carryUnit: BoardUnit,
  lang: Language,
  carryChamp?: Champion,
  tankChamp?: Champion
): { badge: string; text: string } {
  const carryName =
    lang === 'en'
      ? carryChamp?.nameEn || carryChamp?.name || 'Carry'
      : carryChamp?.name || 'Chủ lực';
  const tankName =
    lang === 'en'
      ? tankChamp?.nameEn || tankChamp?.name || 'Frontline'
      : tankChamp?.name || 'tuyến đầu';
  const range = carryChamp?.stats.range ?? 1;

  const isCovenCenter =
    carryUnit.row === 2 &&
    comp.units.some((u) => champById.get(u.champId)?.traits.includes('Tiên Hắc Ám'));

  if (isCovenCenter) {
    return {
      badge: tx('Range {range} · Row 3 Coven Pocket', 'Tầm {range} ô · Trục Giữa Hàng 3', { range }),
      text: tx(
        'Keep {carry} centered in the Coven triangle to absorb Leader mana surges and maximize spell coverage; anchor {tank} directly ahead to soak initial aggro.',
        'Đặt {carry} ở ô trung tâm giữa khung Tiên Hắc Ám để nhận bùa Thủ Lĩnh hồi năng lượng và phủ kỹ năng diện rộng; giữ {tank} chắn trực diện ngay phía trước để hút mục tiêu đầu giao tranh.',
        { carry: carryName, tank: tankName }
      ),
    };
  }

  if (range >= 3) {
    const isSpellSniper =
      carryChamp?.apiName === 'DA_Lux18_Base' ||
      carryChamp?.role === 'APCaster' ||
      carryUnit.items.some((id) => AP_CORE_ITEM_IDS.has(resolveCanonicalItemId(id)));

    if (isSpellSniper) {
      return {
        badge: tx('Range {range} · Row 4 Diagonal Snipe', 'Tầm {range} ô · góc hàng 4', { range }),
        text: tx(
          'Corner {carry} in Row 4 diagonal from the enemy carry to maximize piercing spell angles; place a bait unit adjacent against assassins and stack {tank} on the weak side.',
          'Xếp {carry} ở góc hàng 4, chéo với chủ lực đối thủ để kỹ năng bắn xuyên hàng. Đặt 1 tướng phụ cạnh bên để chặn sát thủ, cho {tank} đứng cùng cánh.',
          { carry: carryName, tank: tankName }
        ),
      };
    }

    return {
      badge: tx('Range {range} · Same-Side Focus Fire', 'Tầm {range} ô · Góc Hàng 4 Cùng Cánh Tank', { range }),
      text: tx(
        'Position {carry} in the Row 4 corner on the same side as {tank} to focus targets affected by Armor/MR shred; use Mirror to flip corners against Lux or Ezreal snipes.',
        'Giữ {carry} ở góc hàng 4 cùng bên với {tank} để bắn xuyên mục tiêu đã bị bào giáp/kháng phép; dùng nút Lật góc đảo sang cánh đối diện nếu do thám thấy sát thủ hoặc kỹ năng chéo góc (Lux, Ezreal).',
        { carry: carryName, tank: tankName }
      ),
    };
  }

  return {
    badge: tx('Range {range} · Row 1–2 Flank Wrap', 'Tầm {range} ô · rìa cánh hàng 1–2', { range }),
    text: tx(
      'Place {carry} on the outer edge of Row 1–2 beside {tank} so {tank} takes initial target lock, allowing {carry} to wrap onto the enemy backline safely.',
      'Xếp {carry} ở rìa cánh hàng 1–2 ngay sát {tank} để né đợt khóa mục tiêu đầu tiên, tạo góc vòng cánh luồn thẳng vào tuyến sau địch ngay khi hàng thủ đối phương bị kéo nhịp.',
      { carry: carryName, tank: tankName }
    ),
  };
}

export interface EconomyTimingStep {
  stage: string;
  lv: string;
  gold: string;
  note: string;
}

/**
 * Leveling template per playstyle: the one source for the comp drawer's stepper and the comp page's
 * leveling plan (they used to carry two copies, the drawer's in shorthand: "dát vàng 1v 3★", "Cap").
 */
function levelStepTemplate(playstyle: PlaystyleTag): LevelStepTemplate[] {
  const gold = (n: string) => tx('{n} gold', '{n} vàng', { n });
  const hp = (n: string) => tx('{n} HP', '{n} máu', { n });
  const mk = (stage: string, levels: number[], g: string, h: string, action: string): LevelStepTemplate => ({
    stage,
    levels,
    gold: g,
    hp: h,
    action,
  });

  if (playstyle === 'Fast 9') {
    return [
      mk('2-1', [4], gold('10+'), hp('90+'), tx('Level to 4 with your strongest 2★ units to start a win streak.', 'Lên cấp 4 với các tướng 2★ mạnh nhất để bắt chuỗi thắng.')),
      mk('2-5', [5], gold('20+'), hp('82+'), tx('Level to 5 and build the first item for your carry and your frontline.', 'Lên cấp 5, ghép món đầu tiên cho chủ lực và tuyến đầu.')),
      mk('3-2', [6], gold('50'), hp('72+'), tx('Hold 50 gold for interest. Do not roll.', 'Giữ 50 vàng để ăn lãi. Không roll.')),
      mk('4-1', [7], gold('50'), hp('60+'), tx('Buy XP only with the gold above 50.', 'Chỉ dùng số vàng trên 50 để mua kinh nghiệm.')),
      mk('4-2', [8], gold('30–40'), hp('48+'), tx('Roll 10–20 gold only if you are losing HP fast; otherwise save for level 9.', 'Chỉ roll 10–20 vàng nếu đang mất máu nhanh, còn lại để dành lên cấp 9.')),
      mk('5-2', [9], tx('Roll down', 'Roll hết'), hp('30+'), tx('Level to 9 and roll down for 2★ 5-cost units.', 'Lên cấp 9 rồi roll hết vàng tìm tướng 5 vàng 2★.')),
    ];
  }
  if (playstyle === 'Slow Roll 5') {
    return [
      mk('2-1', [3], gold('10+'), hp('88+'), tx('Do not buy XP. Keep the 1-cost pairs you need.', 'Không mua kinh nghiệm. Giữ các cặp tướng 1 vàng cần lên 3★.')),
      mk('2-5', [4], gold('30+'), hp('72+'), tx('Losing is fine: you build interest and pick earlier on carousel.', 'Thua cũng được: tích lãi và được chọn đồ sớm ở vòng đi chợ.')),
      mk('3-2', [5], tx('Roll >50 gold', 'Roll >50 vàng'), hp('62+'), tx('At level 5, roll only the gold above 50 until your 1-costs are 3★.', 'Ở cấp 5, chỉ roll số vàng trên 50 cho tới khi tướng 1 vàng lên 3★.')),
      mk('4-1', [5, 6], tx('Roll → 20 gold', 'Roll → 20 vàng'), hp('50+'), tx('Still missing copies: roll down to 20 gold to finish your 3★ units.', 'Còn thiếu bản sao: roll xuống 20 vàng để chốt các tướng 3★.')),
      mk('4-2', [6, 7], gold('20+'), hp('42+'), tx('Your 3★ units are done: level up to reach higher trait tiers.', 'Đã đủ 3★: lên cấp để mở mốc tộc/hệ cao hơn.')),
      mk('5-2', [8], tx('Keep the board', 'Giữ bài'), hp('28+'), tx('Reach level 8 and add 4–5 cost units around your core.', 'Lên cấp 8, thêm tướng 4–5 vàng quanh bộ khung.')),
    ];
  }
  if (playstyle.startsWith('Slow Roll')) {
    const target = Number(playstyle.replace('Slow Roll ', '')) || 7;
    return [
      mk('2-1', [4], gold('10+'), hp('88+'), tx('Build interest and keep copies of your reroll carry and tank.', 'Tích lãi, giữ bản sao của chủ lực và tướng chống chịu reroll.')),
      mk('2-5', [5], gold('25+'), hp('76+'), tx('Build 1–2 finished items early to save HP in stage 2.', 'Ghép sớm 1–2 món hoàn chỉnh để giữ máu ở vòng 2.')),
      mk('3-2', [6], gold('50'), hp('66+'), target === 6
        ? tx('At level 6, roll only the gold above 50 for your 2-cost 3★ units.', 'Ở cấp 6, chỉ roll số vàng trên 50 để lên 3★ tướng 2 vàng.')
        : tx('Hold a 2★ board at level 6 and keep 50 gold.', 'Giữ đội hình 2★ ở cấp 6 và giữ 50 vàng.')),
      mk('4-1', [target], tx('Roll >50 gold', 'Roll >50 vàng'), hp('54+'), tx('Each round at level {lv}, roll the gold above 50 for your 3★ carry.', 'Mỗi vòng ở cấp {lv}, roll số vàng trên 50 để lên 3★ chủ lực.', { lv: target })),
      mk('4-2', [target], tx('Roll → 20 gold', 'Roll → 20 vàng'), hp('42+'), tx('1–2 copies from 3★: roll down to 20 gold to keep up with the lobby.', 'Chỉ thiếu 1–2 bản sao lên 3★: roll xuống 20 vàng để theo kịp sảnh.')),
      mk('5-2', [8, 9], tx('Keep the board', 'Giữ bài'), hp('28+'), tx('With your 3★ carry done, level to 8–9 and add 5-cost units.', 'Có chủ lực 3★ rồi thì lên cấp 8–9 và thêm tướng 5 vàng.')),
    ];
  }
  return [
    mk('2-1', [4], gold('10+'), hp('88+'), tx('Level to 4 with a 2★ frontline and one item holder to save HP.', 'Lên cấp 4 với tuyến đầu 2★ và một tướng cầm đồ để giữ máu.')),
    mk('2-5', [5], gold('20+'), hp('78+'), tx('Level to 5, activate 2–3 traits and build your first items.', 'Lên cấp 5, kích 2–3 tộc/hệ và ghép những món đầu tiên.')),
    mk('3-2', [6], gold('50'), hp('68+'), tx('Level to 6 and keep 50 gold. Scout who plays your units.', 'Lên cấp 6, giữ 50 vàng. Xem các nhà khác ai đang chơi cùng tướng.')),
    mk('4-1', [7], gold('50'), hp('55+'), tx('Level to 7 and save 30–40 gold above 50 for the level 8 roll.', 'Lên cấp 7, để dành thêm 30–40 vàng trên mốc 50 cho lần roll ở cấp 8.')),
    mk('4-2', [8], tx('Roll → 10 gold', 'Roll → 10 vàng'), hp('42+'), tx('Main roll: get your 4-cost carry and tank to 2★.', 'Lần roll chính: đưa chủ lực và tướng chống chịu 4 vàng lên 2★.')),
    mk('5-2', [9], gold('40+'), hp('25+'), tx('Rebuild gold, then level to 9 for 5-cost units.', 'Tích lại vàng rồi lên cấp 9 lấy tướng 5 vàng.')),
  ];
}

/**
 * Leveling steps for a comp: its own plan (each step borrows gold, HP and the tip of the template step for
 * its level), plus the level most of its ranked games end at when the plan stops short of it.
 */
export function getLevelSteps(comp: MetaComp): LevelStep[] {
  const end = endLevelAdvice(comp.levelBoards)?.common.level ?? null;
  return planLevelSteps(parseLevelPlan(comp.guide), levelStepTemplate(comp.playstyle), end, (n) =>
    tx('Level to {n}.', 'Lên cấp {n}.', { n })
  ).map((st) =>
    st.fromData
      ? { ...st, action: `${tx('Most ranked games of this comp end at this level.', 'Đa số trận rank của đội hình kết thúc ở cấp này.')} ${st.action}` }
      : st
  );
}

/** "Lv 6–7" from a step's levels */
export function levelStepLabel(levels: number[]): string {
  return `${tx('Lv', 'Cấp')} ${levels.length > 1 ? `${levels[0]}–${levels[levels.length - 1]}` : levels[0]}`;
}

/** The drawer's compact stepper reads the same steps */
export function getLevelTimings(comp: MetaComp): EconomyTimingStep[] {
  return getLevelSteps(comp).map((s) => ({
    stage: s.stage,
    // already localized ("Cấp 6–7"): the economy tab prints it as is
    lv: levelStepLabel(s.levels),
    gold: s.gold,
    note: s.action,
  }));
}

export function resolveKnownItemIds(rawItems: string[]): string[] {
  const out: string[] = [];
  for (const rawId of rawItems) {
    const cid = resolveCanonicalItemId(rawId);
    const resolved = itemById.has(cid) ? cid : itemById.has(rawId) ? rawId : '';
    if (resolved) out.push(resolved);
  }
  return out;
}

/** Observed item combos for a unit, exactly as sampled. Empty when the sample has none. */
export function buildUnitBisCombos(comp: MetaComp, unit: BoardUnit): ItemComboStat[] {
  const live = hasObservedSample(comp) ? comp.bisDeltas?.[unit.champId] ?? [] : [];
  const out: ItemComboStat[] = [];
  for (const entry of live) {
    const items = resolveKnownItemIds(entry.items);
    if (items.length === 0) continue;
    out.push({ ...entry, items });
    if (out.length >= 3) break;
  }
  return out;
}

/** Observed per-item placement deltas for the comp. Empty when the sample has none. */
export function buildCompItemDeltas(
  comp: MetaComp
): Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number }> {
  return hasObservedSample(comp) ? (comp.itemDeltas ?? []).slice(0, 8) : [];
}

export function getRecommendedAugmentsByTier(comp: MetaComp): Augment[] {
  const result: Augment[] = [];
  const seen = new Set<string>();

  for (const id of comp.bestAugments) {
    const aug = augmentById.get(id);
    if (aug && !seen.has(aug.apiName)) {
      seen.add(aug.apiName);
      result.push(aug);
    }
  }

  // Only the comp's own augments: never pad missing tiers with generic picks unrelated to the comp
  return result.sort((a, b) => a.tierLevel - b.tierLevel || a.avgPlace - b.avgPlace);
}
/** Lineup order everywhere: the primary carry first, then units holding more items, then higher cost. */
export function sortUnitsCarryFirst(units: BoardUnit[], primaryCarryId: string | undefined): BoardUnit[] {
  return [...units].sort((a, b) => {
    const isCarryA = a.champId === primaryCarryId ? 1 : 0;
    const isCarryB = b.champId === primaryCarryId ? 1 : 0;
    if (isCarryA !== isCarryB) return isCarryB - isCarryA;
    const ca = champById.get(a.champId)?.cost ?? 1;
    const cb = champById.get(b.champId)?.cost ?? 1;
    return b.items.length - a.items.length || cb - ca;
  });
}

/** Whole-word, case-insensitive match of a champion name inside a comp title ("Vi" must not hit "Vladimir"). */
function titleNamesChampion(title: string, champName: string | undefined): boolean {
  if (!title || !champName) return false;
  const escaped = champName.toLocaleLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}'])${escaped}($|[^\\p{L}\\p{N}'])`, 'u').test(title.toLocaleLowerCase());
}

/** Units the comp is named after ("Cổ Điển Jhin Vladimir" → Jhin, Vladimir), in either language's title. */
function unitsNamedInTitle(comp: MetaComp, units: BoardUnit[]): Set<string> {
  const titles = [comp.name, comp.nameEn ?? ''];
  const named = new Set<string>();
  for (const u of units) {
    const champ = champById.get(u.champId);
    if (titles.some((t) => titleNamesChampion(t, champ?.name) || titleNamesChampion(t, champ?.nameEn))) named.add(u.champId);
  }
  return named;
}

/**
 * Blitz groups the lineup into Core and Flex units. Observed first: a unit on 80%+ of the comp's ranked
 * boards is core, whatever the template board holds; otherwise item holders, 3-stars, carry and tank.
 * Either way a unit the comp is named after is always core: "Pentakill Rock Kayle" with Kayle under
 * "Swappable" reads as a contradiction, whatever its board share is.
 */
export function splitCoreFlexUnits(
  comp: MetaComp,
  sortedUnits: BoardUnit[],
  primaryCarryId: string | undefined,
  primaryTankId: string | undefined
): { coreUnits: BoardUnit[]; flexUnits: BoardUnit[] } {
  const named = unitsNamedInTitle(comp, sortedUnits);
  const observedCore = new Set((comp.coreUnits ?? []).map((u) => u.champId));
  if (observedCore.size > 0) {
    const inCore = (u: BoardUnit) => observedCore.has(u.champId) || named.has(u.champId);
    const core = sortedUnits.filter(inCore);
    if (core.length > 0) return { coreUnits: core, flexUnits: sortedUnits.filter((u) => !inCore(u)) };
  }
  const isCore = (u: BoardUnit) =>
    u.items.length > 0 ||
    u.stars === 3 ||
    u.champId === primaryCarryId ||
    u.champId === primaryTankId ||
    named.has(u.champId);
  const core = sortedUnits.filter(isCore);
  const flex = sortedUnits.filter((u) => !isCore(u));
  return core.length === 0 ? { coreUnits: sortedUnits, flexUnits: [] } : { coreUnits: core, flexUnits: flex };
}

/**
 * An observed lineup on the board: units the comp's own lineup has keep their hex and items, the rest
 * go to a free hex next to it. Stars come from the boards.
 */
export function placeVariant(comp: MetaComp, v: LevelBoardVariant): BoardUnit[] {
  const board: BoardUnit[] = [];
  const extra: Array<{ champId: string; stars: 1 | 2 | 3 }> = [];
  v.units.forEach((champId, i) => {
    const own = comp.units.find((u) => u.champId === champId);
    if (own) board.push({ ...own, stars: v.stars[i] ?? own.stars });
    else extra.push({ champId, stars: v.stars[i] ?? 2 });
  });
  for (const e of extra) {
    const champ = champById.get(e.champId);
    const placed = champ ? placeExtraUnit(board, champ) : null;
    if (placed) board.push({ ...placed, stars: e.stars });
  }
  return board;
}

/** "5 K/DA · 2 Dũng Sĩ · 2 Vệ Sĩ" — the traits a lineup turns on, biggest first */
export function traitLine(units: BoardUnit[], en: boolean): string {
  return calculateSynergies(units)
    .filter((s) => s.style > 0 && !(s.style === 4 && s.count <= 1))
    .slice(0, 4)
    .map((s) => `${s.count} ${en ? s.trait.nameEn || s.trait.name : s.trait.name}`)
    .join(' · ');
}


/** Find a free hex for a cap unit: backline for ranged, frontline for melee. */
export function placeExtraUnit(board: BoardUnit[], champ: Champion): BoardUnit | null {
  const taken = new Set(board.map((u) => `${u.row}:${u.col}`));
  const preferredRows = (champ.stats.range ?? 1) >= 3 ? [3, 2, 1, 0] : [0, 1, 2, 3];
  for (const row of preferredRows) {
    for (const col of [3, 2, 4, 1, 5, 0, 6]) {
      if (!taken.has(`${row}:${col}`)) return { champId: champ.apiName, row, col, stars: 2, items: [] };
    }
  }
  return null;
}
