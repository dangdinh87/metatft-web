import { hasObservedSample } from '../../lib/observed-stats';
import {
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
  BoardUnit,
  Champion,
  ItemComboStat,
  MetaComp,
  PlaystyleTag,
} from '../../types/tft';
import { parseLevelPlan, rerollPlanTo, rollLevelOfPlaystyle } from '../../lib/comp-level-plan';
import { ITEM_DELTA_MIN_GAMES } from './comp-item-signals';
import { compNamedUnits, unitsNamedInTitle } from './comp-lineup';
import { orderTraits } from '../../lib/trait-order';
import {
  capAdditionsFromLevelBoards,
  endLevelAdvice,
  planLevelSteps,
  type LevelStep,
  type LevelStepTemplate,
} from '../../lib/comp-guide-facts';

/** Drawer / full-screen comp view data: level timings, item holders, level-up add-ons. */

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

  // Past a 9-unit lineup the next unit comes at level 10, not 9 (Nunu Lăn Cầu showed "Cấp 9 · Aphelios", 01/01/2027)
  const nextLevel = Math.max(9, comp.units.length + 1);
  const named = (comp.offbeat?.capUnits ?? []).map((id) => champById.get(id)).filter((c): c is Champion => Boolean(c));
  if (named.length > 0) return named.map((champ) => ({ champ, level: nextLevel, sharedTrait: traitLabel(champ) }));

  if (comp.levelBoards?.length) {
    return capAdditionsFromLevelBoards(comp.units.map((u) => u.champId), comp.levelBoards, compNamedUnits(comp))
      .map(({ champId, level }) => ({ champ: champById.get(champId), level }))
      .filter((x): x is { champ: Champion; level: number } => Boolean(x.champ && !x.champ.isSummon))
      .map(({ champ, level }) => ({ champ, level, sharedTrait: traitLabel(champ) }));
  }
  if (comp.playstyle !== 'Fast 9' || nextLevel > 10) return [];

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
    .map(({ champ }) => ({ champ, level: nextLevel, sharedTrait: traitLabel(champ) }));
}

/**
 * Leveling template per playstyle: the one source for the comp drawer's stepper and the comp page's
 * leveling plan (they used to carry two copies, the drawer's in shorthand: "dát vàng 1v 3★", "Cap").
 */
export function levelStepTemplate(playstyle: PlaystyleTag): LevelStepTemplate[] {
  const gold = (n: string) => tx('{n} gold', '{n} vàng', { n });
  const hp = (n: string) => tx('{n} HP', '{n} máu', { n });
  const mk = (stage: string, levels: number[], g: string, h: string, action: string, note: string): LevelStepTemplate => ({
    stage,
    levels,
    gold: g,
    hp: h,
    action,
    note,
  });

  if (playstyle === 'Fast 9') {
    return [
      mk('2-1', [4], gold('10+'), hp('90+'), tx('Level to 4 with your strongest 2★ units to start a win streak.', 'Lên cấp 4 với các tướng 2★ mạnh nhất để bắt chuỗi thắng.'), tx('Early 2★ units, win streak', 'Ra tướng 2★ sớm, bắt chuỗi thắng')),
      mk('2-5', [5], gold('20+'), hp('82+'), tx('Level to 5 and build the first item for your carry and your frontline.', 'Lên cấp 5, ghép món đầu tiên cho chủ lực và tuyến đầu.'), tx('First items on carry and frontline', 'Ghép món đầu cho chủ lực và tuyến đầu')),
      mk('3-2', [6], gold('50'), hp('72+'), tx('Hold 50 gold for interest. Do not roll.', 'Giữ 50 vàng để ăn lãi. Không roll.'), tx('Take interest, no rolling', 'Ăn lãi, không roll')),
      mk('4-1', [7], gold('50'), hp('60+'), tx('Buy XP only with the gold above 50.', 'Chỉ dùng số vàng trên 50 để mua kinh nghiệm.'), tx('Buy XP with the gold above 50', 'Mua kinh nghiệm bằng số vàng trên 50')),
      mk('4-2', [8], gold('30–40'), hp('48+'), tx('Roll 10–20 gold only if you are losing HP fast; otherwise save for level 9.', 'Chỉ roll 10–20 vàng nếu đang mất máu nhanh, còn lại để dành lên cấp 9.'), tx('Roll 10–20 gold only if losing HP fast', 'Mất máu nhanh mới roll 10–20 vàng')),
      mk('5-2', [9], tx('Roll down', 'Roll hết'), hp('30+'), tx('Level to 9 and roll down for 2★ 5-cost units.', 'Lên cấp 9 rồi roll hết vàng tìm tướng 5 vàng 2★.'), tx('Find 2★ 5-cost units', 'Tìm tướng 5 vàng 2★')),
    ];
  }
  if (playstyle === 'Slow Roll 5') {
    return [
      mk('2-1', [3], gold('10+'), hp('88+'), tx('Do not buy XP. Keep the 1-cost pairs you need.', 'Không mua kinh nghiệm. Giữ các cặp tướng 1 vàng cần lên 3★.'), tx('No XP, keep 1-cost pairs', 'Không mua kinh nghiệm, giữ cặp tướng 1 vàng')),
      mk('2-5', [4], gold('30+'), hp('72+'), tx('Losing is fine: you build interest and pick earlier on carousel.', 'Thua cũng được: tích lãi và được chọn đồ sớm ở vòng đi chợ.'), tx('Losing is fine, take interest', 'Thua cũng được, cứ tích lãi')),
      mk('3-2', [5], tx('Roll >50 gold', 'Roll >50 vàng'), hp('62+'), tx('At level 5, roll only the gold above 50 until your 1-costs are 3★.', 'Ở cấp 5, chỉ roll số vàng trên 50 cho tới khi tướng 1 vàng lên 3★.'), tx('Roll until your 1-costs are 3★', 'Roll tới khi tướng 1 vàng lên 3★')),
      mk('4-1', [5, 6], tx('Roll → 20 gold', 'Roll → 20 vàng'), hp('50+'), tx('Still missing copies: roll down to 20 gold to finish your 3★ units.', 'Còn thiếu bản sao: roll xuống 20 vàng để chốt các tướng 3★.'), tx('Still missing copies: keep rolling', 'Còn thiếu bản sao thì roll tiếp')),
      mk('4-2', [6, 7], gold('20+'), hp('42+'), tx('Your 3★ units are done: level up to reach higher trait tiers.', 'Đã đủ 3★: lên cấp để mở mốc tộc/hệ cao hơn.'), tx('3★ done: level for higher traits', 'Đủ 3★ thì lên cấp mở mốc tộc/hệ')),
      mk('5-2', [8], tx('Keep the board', 'Giữ bài'), hp('28+'), tx('Reach level 8 and add 4–5 cost units around your core.', 'Lên cấp 8, thêm tướng 4–5 vàng quanh bộ khung.'), tx('Add 4–5 cost units', 'Thêm tướng 4–5 vàng')),
    ];
  }
  if (playstyle.startsWith('Slow Roll')) {
    const target = Number(playstyle.replace('Slow Roll ', '')) || 7;
    return [
      mk('2-1', [4], gold('10+'), hp('88+'), tx('Build interest and keep copies of your reroll carry and tank.', 'Tích lãi, giữ bản sao của chủ lực và tướng chống chịu reroll.'), tx('Take interest, keep copies', 'Tích lãi, giữ bản sao tướng cần 3★')),
      mk('2-5', [5], gold('25+'), hp('76+'), tx('Build 1–2 finished items early to save HP.', 'Ghép sớm 1–2 món hoàn chỉnh để giữ máu.'), tx('Build 1–2 items early', 'Ghép sớm 1–2 món để giữ máu')),
      target === 6
        ? mk('3-2', [6], tx('Roll >50 gold', 'Roll >50 vàng'), hp('66+'), tx('At level 6, roll only the gold above 50 for your 2-cost 3★ units.', 'Ở cấp 6, chỉ roll số vàng trên 50 để lên 3★ tướng 2 vàng.'), tx('Roll until your carry is 3★', 'Roll tới khi chủ lực lên 3★'))
        : mk('3-2', [6], gold('50'), hp('66+'), tx('Hold a 2★ board at level 6 and keep 50 gold.', 'Giữ đội hình 2★ ở cấp 6 và giữ 50 vàng.'), tx('Hold a 2★ board, no rolling', 'Giữ đội hình 2★, chưa roll')),
      mk('4-1', [target], tx('Roll >50 gold', 'Roll >50 vàng'), hp('54+'), tx('Each round at level {lv}, roll the gold above 50 for your 3★ carry.', 'Mỗi vòng ở cấp {lv}, roll số vàng trên 50 để lên 3★ chủ lực.', { lv: target }), tx('Roll until your carry is 3★', 'Roll tới khi chủ lực lên 3★')),
      mk('4-2', [target], tx('Roll → 20 gold', 'Roll → 20 vàng'), hp('42+'), tx('1–2 copies from 3★: roll down to 20 gold to keep up with the lobby.', 'Chỉ thiếu 1–2 bản sao lên 3★: roll xuống 20 vàng để theo kịp sảnh.'), tx('1–2 copies short: roll down to 20 gold', 'Thiếu 1–2 bản sao thì roll xuống 20 vàng')),
      mk('5-2', target === 6 ? [7, 8] : [8], tx('Keep the board', 'Giữ bài'), hp('28+'), tx('With your 3★ carry done, level to 8–9 and add 5-cost units.', 'Có chủ lực 3★ rồi thì lên cấp 8–9 và thêm tướng 5 vàng.'), tx('3★ done: add 5-cost units', 'Đủ 3★ thì thêm tướng 5 vàng')),
    ];
  }
  return [
    mk('2-1', [4], gold('10+'), hp('88+'), tx('Level to 4 with a 2★ frontline and one item holder to save HP.', 'Lên cấp 4 với tuyến đầu 2★ và một tướng cầm đồ để giữ máu.'), tx('2★ frontline and one item holder', 'Tuyến đầu 2★ và một tướng cầm đồ')),
    mk('2-5', [5], gold('20+'), hp('78+'), tx('Level to 5, activate 2–3 traits and build your first items.', 'Lên cấp 5, kích 2–3 tộc/hệ và ghép những món đầu tiên.'), tx('2–3 traits and your first items', 'Kích 2–3 tộc/hệ, ghép món đầu tiên')),
    mk('3-2', [6], gold('50'), hp('68+'), tx('Level to 6 and keep 50 gold. Scout who plays your units.', 'Lên cấp 6, giữ 50 vàng. Xem các nhà khác ai đang chơi cùng tướng.'), tx('Scout who plays your units', 'Xem ai đang chơi cùng tướng')),
    mk('4-1', [7], gold('50'), hp('55+'), tx('Level to 7 and save 30–40 gold above 50 for the level 8 roll.', 'Lên cấp 7, để dành thêm 30–40 vàng trên mốc 50 cho lần roll ở cấp 8.'), tx('Save 30–40 more gold for level 8', 'Để dành thêm 30–40 vàng cho cấp 8')),
    mk('4-2', [8], tx('Roll → 10 gold', 'Roll → 10 vàng'), hp('42+'), tx('Main roll: get your 4-cost carry and tank to 2★.', 'Lần roll chính: đưa chủ lực và tướng chống chịu 4 vàng lên 2★.'), tx('Main roll: 2★ carry and tank', 'Roll chính: chủ lực và đỡ đòn lên 2★')),
    mk('5-2', [9], gold('40+'), hp('25+'), tx('Rebuild gold, then level to 9 for 5-cost units.', 'Tích lại vàng rồi lên cấp 9 lấy tướng 5 vàng.'), tx('Rebuild gold, then 5-cost units', 'Tích lại vàng rồi tìm tướng 5 vàng')),
  ];
}

/**
 * Leveling steps for a comp: its own plan (each step borrows gold, HP and the tip of the template step for
 * its level), plus the level most of its ranked games end at when the plan stops short of it.
 */
export function getLevelSteps(comp: MetaComp): LevelStep[] {
  const end = endLevelAdvice(comp.levelBoards)?.common.level ?? null;
  const plan = parseLevelPlan(comp.guide);
  const top = plan[plan.length - 1]?.lv ?? null;
  const roll = rollLevelOfPlaystyle(comp.playstyle);
  return planLevelSteps(rerollPlanTo(plan, comp.playstyle, end), levelStepTemplate(comp.playstyle), end, (n) =>
    tx('Level to {n}.', 'Lên cấp {n}.', { n })
  ).map((st) =>
    // The level most games end at, past where the comp's own plan stops
    st.fromData || (top !== null && end !== null && end > top && st.levels.includes(end))
      ? { ...st, action: `${tx('Most ranked games of this comp end at this level.', 'Đa số trận rank của đội hình kết thúc ở cấp này.')} ${st.action}` }
      : st
  ).map((st) =>
    // Past the roll level the reroll is done: no level left without its line
    st.gold === '' && roll !== null && st.levels[0] > roll ? { ...st, gold: tx('Keep the board', 'Giữ bài') } : st
  );
}

/** "Lv 6–7" from a step's levels */
export function levelStepLabel(levels: number[]): string {
  return `${tx('Lv', 'Cấp')} ${levels.length > 1 ? `${levels[0]}–${levels[levels.length - 1]}` : levels[0]}`;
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

/**
 * Boards an item needs in the comp's detail sample before its "with this item" placement is shown as a
 * lift or a drag. Without it, Ionic Spark Shyvana (VN2: 164 headline games, 3 detail boards) showed
 * "Cung Xanh 6.00 (−1.00)" from a single game (audit 10/12/2026 P2-1). One threshold, shared with the
 * panel's better/worse lists (comp-item-signals.ts).
 */
export { ITEM_DELTA_MIN_GAMES };

/**
 * Boards behind the detail blocks (item deltas, builds, stars, level boards): the newest-boards sample of
 * the last rebuild, not `gamesSampled` (the recency-weighted headline total, often far larger). Label the
 * blocks with it ("từ N ván gần nhất"), never with gamesSampled.
 */
export function detailSampleSize(comp: Pick<MetaComp, 'analysedBoards' | 'gamesSampled'>): number {
  return comp.analysedBoards ?? comp.gamesSampled ?? 0;
}

/** Observed per-item placement deltas for the comp, each from at least ITEM_DELTA_MIN_GAMES boards. Empty when the sample has none. */
export function buildCompItemDeltas(
  comp: MetaComp
): Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number }> {
  if (!hasObservedSample(comp)) return [];
  return (comp.itemDeltas ?? []).filter((d) => d.games >= ITEM_DELTA_MIN_GAMES);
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

/** "5 K/DA · 2 Dũng Sĩ · 2 Vệ Sĩ" — the traits a lineup turns on, biggest first */
export function traitLine(units: BoardUnit[], en: boolean, compName: string): string {
  return orderTraits(calculateSynergies(units), compName)
    .filter((s) => s.style > 0 && !(s.style === 4 && s.count <= 1))
    .slice(0, 4)
    .map((s) => `${s.count} ${en ? s.trait.nameEn || s.trait.name : s.trait.name}`)
    .join(' · ');
}
