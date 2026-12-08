import { hasObservedSample } from '../../lib/observed-stats';
import {
  augmentById,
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
import { capAdditionsFromLevelBoards } from '../../lib/comp-guide-facts';
import { AP_CORE_ITEM_IDS } from './ItemBagOptimizer';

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

function templateLevelTimings(playstyle: PlaystyleTag): EconomyTimingStep[] {
  if (playstyle === 'Fast 9') {
    return [
      { stage: '2-1', lv: 'Lv 4', gold: tx('10g+', '10v+'), note: tx('Play strongest board / Win streak', 'Giữ máu / Đánh chuỗi thắng') },
      { stage: '2-5', lv: 'Lv 5', gold: tx('20g+', '20v+'), note: tx('Push tempo & Slam carry items', 'Kích hệ sớm & Ghép đồ luôn') },
      { stage: '3-2', lv: 'Lv 6', gold: tx('50g', '50v'), note: tx('Hold max 50g interest floor', 'Giữ mốc 50v tối đa lợi tức') },
      { stage: '4-2', lv: 'Lv 8', gold: tx('30g+', '30v+'), note: tx('Light stabilize roll if low HP', 'Roll nhẹ giữ máu nếu thấp HP') },
      { stage: '5-2', lv: 'Lv 9', gold: tx('Roll → 0g', 'Xả → 0v'), note: tx('Cap board with 2★ 5-costs', 'Xoay dàn chủ lực 5v 2★') },
    ];
  }
  if (playstyle === 'Slow Roll 5') {
    return [
      { stage: '2-1', lv: 'Lv 3', gold: tx('10g+', '10v+'), note: tx('Never buy XP; hold pairs', 'Không mua XP, bắt cặp 1 vàng') },
      { stage: '2-5', lv: 'Lv 4', gold: tx('30g+', '30v+'), note: tx('Loss streak cleanly for carousel', 'Tích lợi tức & ưu tiên đi chợ') },
      { stage: '3-1', lv: 'Lv 5', gold: tx('>50g Roll', 'Roll >50v'), note: tx('Slow Roll above 50g for 1g 3★', 'Slow Roll >50v dát vàng 1v 3★') },
      { stage: '4-1', lv: 'Lv 6–7', gold: tx('20g+', '20v+'), note: tx('Finish 3★ then push levels', 'Chốt 3★ rồi đẩy cấp kẹp hệ') },
      { stage: '5-1', lv: 'Lv 8', gold: tx('Cap', 'Hoàn thiện'), note: tx('Add high-cost trait synergies', 'Kẹp thêm tướng 4–5v cuối trận') },
    ];
  }
  if (playstyle.startsWith('Slow Roll')) {
    const targetLv = playstyle.replace('Slow Roll ', '');
    const rollStage = targetLv === '6' ? '3-2' : targetLv === '7' ? '3-5 / 4-1' : '4-2';
    return [
      { stage: '2-1', lv: 'Lv 4', gold: tx('10g+', '10v+'), note: tx('Build econ & Slam core BiS', 'Tích kinh tế & Ghép đồ chuẩn') },
      { stage: '2-5', lv: 'Lv 5', gold: tx('20g+', '20v+'), note: tx('Field 2★ frontline holders', 'Đưa khung chắn 2★ giữ máu') },
      { stage: '3-2', lv: 'Lv 6', gold: tx('50g', '50v'), note: tx('Stabilize mid-game synergies', 'Ổn định khung Tộc/Hệ giữa trận') },
      { stage: rollStage, lv: `Lv ${targetLv}`, gold: tx('>50g Roll', 'Roll >50v'), note: tx('Slow Roll >50g to hit 3★ carry', 'Slow Roll >50v kiếm chủ lực 3★') },
      { stage: '5-1', lv: 'Lv 8–9', gold: tx('Cap', 'Đẩy cấp'), note: tx('Push levels once 3★ is online', 'Lên cấp kẹp tướng 5v khóa bài') },
    ];
  }

  return [
    { stage: '2-1', lv: 'Lv 4', gold: tx('10g+', '10v+'), note: tx('Itemize early 2★ carry holder', 'Lắp đồ sớm trên tướng giữ hộ') },
    { stage: '2-5', lv: 'Lv 5', gold: tx('20g+', '20v+'), note: tx('Upgrade frontline & Scout lobby', 'Ổn định tuyến đầu & Check lobby') },
    { stage: '3-2', lv: 'Lv 6', gold: tx('50g', '50v'), note: tx('Level to 6 while holding 50g', 'Lên cấp 6 giữ lợi tức 50 vàng') },
    { stage: '4-1 / 4-2', lv: 'Lv 8', gold: tx('Roll → 10g', 'Roll → 10v'), note: tx('Roll deep for 2★ 4-cost core', 'Xả tiền kiếm bộ đôi 4v 2★') },
    { stage: '5-2', lv: 'Lv 9', gold: tx('50g → Cap', '50v → Cap'), note: tx('Rebuild econ & Cap with 5-cost', 'Hồi tiền lên 9 kẹp tướng 5 vàng') },
  ];
}

/**
 * Leveling steps for a comp. Every comp carries its own plan in its guide; the playstyle template used
 * to replace it and could contradict it (template "Lv 9 @ 5-2" for a comp that stops at Lv 8 @ 4-2).
 * The comp's plan drives the steps; the template only lends its gold/tip line to a matching level.
 */
export function getLevelTimings(comp: MetaComp): EconomyTimingStep[] {
  const template = templateLevelTimings(comp.playstyle);
  const plan = parseLevelPlan(comp.guide);
  if (plan.length === 0) return template;
  return plan.map(({ lv, stage }) => {
    const t = template.find((x) => x.lv === `Lv ${lv}`);
    return { stage, lv: `Lv ${lv}`, gold: t?.gold ?? '', note: t?.note ?? '' };
  });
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
