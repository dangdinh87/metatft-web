/**
 * The real lineups a suggestion starts from: a comp's level-8 boards from the payload, with the items, stars and hexes
 * its listed board gives the same units (emblem-autobuild.ts).
 */
import { champById } from '../../data/gameData';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { compNamedUnits } from '../../components/comps/comp-lineup';
import { AUTOBUILD } from './emblem-autobuild-config';
import { presenceOf } from './emblem-autobuild-evidence';
import { canonicalEmblemId, isEmblemItem, isLateGameOnly, itemSlotsOf, ITEM_SLOTS, type EmblemRules } from './emblem-rules';
import { roleRankOf } from './emblem-holder-fit';

/** One unit of a lineup being built */
export interface Slot {
  champId: string;
  stars: 1 | 2 | 3;
  row: number;
  col: number;
  /** Non-emblem items the comp's listed board gives it (none for a unit from outside the comp) */
  items: string[];
}

interface Lineup {
  units: readonly string[];
  stars?: readonly number[];
  games?: number;
}

/**
 * Real level-8 lineups of the comp, most played first (one may take the emblem with no swap), else its board trimmed;
 * empty when the comp cannot fill eight slots. A lineup is left out when it lost a unit the comp is named after while
 * another has it (Hát Chính started from a Mel board without Mel), or when a handful of boards is all it has while
 * another has lineupMinGames.
 */
export function seedLineups(rules: EmblemRules, comp: MetaComp): Slot[][] {
  const level = comp.levelBoards?.find((entry) => entry.level === AUTOBUILD.level);
  const real: Lineup[] = (level?.variants ?? [])
    .filter((v) => v.units.length === AUTOBUILD.level && v.units.every((id) => rules.units.has(id) && !isLateGameOnly(rules, id)))
    .sort((a, b) => b.games - a.games);
  const named = compNamedUnits(comp).filter((id) => rules.units.has(id) && !isLateGameOnly(rules, id));
  const keep = (list: Lineup[], ok: (v: Lineup) => boolean) => (list.some(ok) ? list.filter(ok) : list);
  const full = keep(keep(real, (v) => named.every((id) => v.units.includes(id))), (v) => (v.games ?? 0) >= AUTOBUILD.lineupMinGames);
  return (full.length ? full : [undefined]).map((lineup) => lineupOf(rules, comp, lineup)).filter((slots) => slots.length === AUTOBUILD.level);
}

/** A unit as the comp has it: items and stars of its listed board, else the stars a newcomer reaches */
export function unitOfComp(rules: EmblemRules, comp: MetaComp, champId: string): Pick<Slot, 'stars' | 'items'> {
  const own = comp.units.find((unit) => unit.champId === champId);
  return { stars: own ? clampStars(own.stars) : starsOnArrival(rules, champId), items: ownItems(rules, own) };
}

const ownItems = (rules: EmblemRules, own: BoardUnit | undefined) => (own?.items ?? []).filter((id) => !isEmblemItem(rules, id));

function lineupOf(rules: EmblemRules, comp: MetaComp, lineup?: Lineup): Slot[] {
  const byId = new Map<string, BoardUnit>();
  for (const unit of comp.units) if (!byId.has(unit.champId)) byId.set(unit.champId, unit);
  const used = new Set<string>();
  const taken = new Set<string>();
  const out: Slot[] = [];
  const push = (champId: string, stars: number) => {
    const unit = rules.units.get(champId);
    if (!unit || used.has(unit.rosterKey) || out.length >= AUTOBUILD.level) return;
    used.add(unit.rosterKey);
    const own = byId.get(champId);
    const pos = own && !taken.has(`${own.row}:${own.col}`) ? { row: own.row, col: own.col } : freeHex(champId, taken);
    taken.add(`${pos.row}:${pos.col}`);
    out.push({ champId, stars: clampStars(stars), ...pos, items: ownItems(rules, own) });
  };
  // Stars of a lineup seen on a handful of boards are chance: the comp's own then (comp-lineup.ts placeVariant)
  const measured = (lineup?.games ?? 0) >= AUTOBUILD.lineupMinGames;
  lineup?.units.forEach((id, i) => push(id, (measured ? lineup.stars?.[i] : undefined) ?? byId.get(id)?.stars ?? lineup.stars?.[i] ?? 2));
  // No real level-8 lineup, or a shorter one: the comp's most present units fill it, item holders first on a tie. A free
  // slot left open made one comp (seven units on three boards) the answer to 10 of 22 emblems: any unit joined for free
  const presence = presenceOf(comp);
  [...presence.keys()]
    .filter((id) => rules.units.has(id) && !isLateGameOnly(rules, id))
    .sort((a, b) => presence.get(b)! - presence.get(a)! || ownItems(rules, byId.get(b)).length - ownItems(rules, byId.get(a)).length || a.localeCompare(b))
    .forEach((id) => push(id, unitOfComp(rules, comp, id).stars));
  return out;
}

function clampStars(stars: number): 1 | 2 | 3 {
  return stars >= 3 ? 3 : stars <= 1 ? 1 : 2;
}

/** Stars a unit joins a level-8 board with: a 4–5 cost at 1★, cheaper ones at 2★ */
export function starsOnArrival(rules: EmblemRules, champId: string): 1 | 2 {
  return (rules.units.get(champId)?.cost ?? 1) >= 4 ? 1 : 2;
}

/** Whether a unit reaches the enemy from the back rows */
const isRanged = (champId: string) => (champById.get(champId)?.stats.range ?? 1) >= 3;

/** Tanks stand in the two front rows, ranged units in the two back rows, a melee fighter anywhere but the last one */
export function suitsRow(champId: string, row: number): boolean {
  if (roleRankOf(champId) === 0) return row <= 1;
  return isRanged(champId) ? row >= 2 : row <= 2;
}

/** A free hex for a unit with no seed position: tanks front row, fighters second, ranged units back */
export function freeHex(champId: string, taken: ReadonlySet<string>): { row: number; col: number } {
  const rows = roleRankOf(champId) === 0 ? [0, 1, 2, 3] : isRanged(champId) ? [3, 2, 1, 0] : [1, 0, 2, 3];
  for (const row of rows) for (const col of [3, 2, 4, 1, 5, 0, 6]) if (!taken.has(`${row}:${col}`)) return { row, col };
  return { row: 3, col: 6 };
}

/** Item slots a build fills, emblems aside: Thief's Gloves alone fill all three */
export function itemWeight(rules: EmblemRules, items: readonly string[]): number {
  return Math.min(ITEM_SLOTS, items.reduce((sum, id) => sum + (isEmblemItem(rules, id) ? 0 : itemSlotsOf(rules, id)), 0));
}

/**
 * The items a holder keeps beside its emblems. Which one goes out is the players' choice, not the list's order: the
 * build they wear with this very emblem, else the items most of the unit's builds have (Lulu kept Bùa Xanh, in 40% of
 * her builds, over Quyền Trượng Thiên Thần, in 94%).
 */
export function holderItems(rules: EmblemRules, comp: MetaComp, champId: string, items: readonly string[], emblems: readonly string[]): string[] {
  const room = Math.max(0, ITEM_SLOTS - emblems.length);
  const usable = (list: readonly string[]) => list.filter((id) => !isEmblemItem(rules, id) && itemSlotsOf(rules, id) < ITEM_SLOTS);
  const own = usable(items);
  if (own.length <= room) return [...own, ...emblems];
  if (emblems.length === 1) {
    const worn = comp.emblemUse?.find((use) => canonicalEmblemId(rules, use?.itemId) === emblems[0])?.holders?.find((holder) => holder.unitId === champId);
    const build = usable(worn?.items ?? []);
    if ((worn?.copies ?? 0) >= AUTOBUILD.wearerCopies && build.length === room) return [...build, ...emblems];
  }
  const canonical = (id: string) => rules.itemById.get(id)?.apiName ?? id;
  const kept = new Map<string, number>();
  for (const build of comp.bisDeltas?.[champId] ?? []) {
    for (const id of new Set(build.items.map(canonical))) kept.set(id, (kept.get(id) ?? 0) + build.games);
  }
  return [
    ...own
      .map((id, i) => ({ id, i, games: kept.get(canonical(id)) ?? 0 }))
      .sort((a, b) => b.games - a.games || a.i - b.i)
      .slice(0, room)
      .sort((a, b) => a.i - b.i)
      .map((entry) => entry.id),
    ...emblems,
  ];
}
