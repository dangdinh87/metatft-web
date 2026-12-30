/**
 * The lineup a comp row and comp page show, built from the comp's ranked boards.
 *
 * Archetype comps start from a hand-written template (positions, which units). Before this, the template's
 * items and stars were shown as-is, so a carry the template left empty (K/DA Neeko: Neeko, 150 of ~740 boards
 * on Jeweled Gauntlet + Power Gauntlet + Shojin) showed no items at all. Now every unit's items and stars come
 * from the boards, template units nobody plays are swapped for the units players actually field, and the
 * template only keeps its say on where units stand.
 */

import { itemById } from '../../data/gameData';
import { keepLoneUnitsApart } from '../lone-unit-positioning';
import { radiantBaseId } from '../radiant-base';
import { chosenItems, isFullBuild, slotsTaken } from '../three-slot-items';
import { LOCKED_ARTIFACTS } from '../stats/special-item-tiers';
import { CORE_SHARE } from './comp-signals';

export interface ObservedUnitStats {
  /** Boards (of this comp) the unit appears on */
  count: number;
  /** stars → boards */
  stars: Partial<Record<1 | 2 | 3, number>>;
  /** completed item id → boards the unit held it on */
  items: Map<string, number>;
  /** sorted full builds ("a+b+c", or Thief's Gloves alone) → boards; optional (older callers) */
  builds?: Map<string, number>;
  /** boards the unit held 2+ completed items on; optional (defaults to the item-count estimate) */
  itemized?: number;
  /** most common hex first */
  hexes: Array<{ row: number; col: number }>;
}

export interface LineupUnit {
  champId: string;
  row: number;
  col: number;
  stars: 1 | 2 | 3;
  items: string[];
  luxElement?: string;
}

/** A template unit seen on fewer of the comp's boards than this is replaced by a unit players field more */
export const TEMPLATE_KEEP_SHARE = 0.35;
/** An item is listed on a unit when the unit holds it on at least this share of the boards it appears on */
export const ITEM_HOLD_SHARE = 0.25;
/** A unit is an item holder when it holds 2+ completed items on at least this share of its boards */
export const ITEM_HOLDER_SHARE = 0.4;
/** Item holders shown per lineup: MetaTFT shows 4, Blitz 3 (measured 08/12/2026); a 5th was always a partial build */
export const MAX_ITEM_HOLDERS = 4;
/**
 * Item holders on a row with the swappable ones: 15 item slots. Boards finishing top 4 hold 13–16 (27,400 boards,
 * 30/12/2026); True Damage Senna and Ionic Spark Xayah showed six holders, 18 items nobody has.
 */
export const MAX_SHOWN_HOLDERS = 5;
/** A unit is listed at 3★ when it is 3★ on at least this share of its boards */
export const THREE_STAR_SHARE = 0.4;

/**
 * The same counts in items a player can build on purpose: a radiant counts as the item it upgrades, an artifact is
 * left out together with the builds holding it. Both are handed out by the game, so listed on a unit they read as
 * "build this" (30/12/2026: Đồ Tể Viego listed Infinity Force on Yone, True Damage Senna a radiant Sterak's on Yasuo).
 * Which comps an artifact belongs on is artifact-use.ts. Emblems stay (a comp is built around them), and so do the
 * artifacts a trait or champion always gives (LOCKED_ARTIFACTS): the scrolls every Cổ Phong board holds.
 */
function buildableStats(input: ObservedUnitStats): ObservedUnitStats {
  const isArtifact = (id: string) => itemById.get(id)?.category === 'artifact' && !LOCKED_ARTIFACTS.includes(id);
  const items = new Map<string, number>();
  for (const [id, n] of input.items) {
    if (isArtifact(id)) continue;
    const base = radiantBaseId(id) ?? id;
    items.set(base, (items.get(base) ?? 0) + n);
  }
  const builds = new Map<string, number>();
  for (const [build, n] of input.builds ?? []) {
    const ids = build.split('+');
    if (ids.some(isArtifact)) continue;
    const key = ids.map((id) => radiantBaseId(id) ?? id).sort().join('+');
    builds.set(key, (builds.get(key) ?? 0) + n);
  }
  return { ...input, items, builds };
}

/**
 * Items a unit carries in this comp: its most common full 3-item build when that build is a real pattern
 * (≥ 10% of the boards it is itemized on), otherwise the items each held on ≥ ITEM_HOLD_SHARE of its boards,
 * completed to a full build. A unit that is rarely itemized gets none (see isItemHolder).
 *
 * Always 3 items or none (owner 18/12/2026: "1 là hiện 2 là ko hiện, sao hiện mà đeo 2 đồ là sao ?"): Graves
 * showed Sterak's + Unstable Concoction alone because his third item varies from game to game, so none of them
 * reached the share bar. The core items stay; the third comes from the most common full build holding them, else
 * the next most held item. Too few items seen to fill three → no items. Only buildable items (buildableStats).
 */
export function observedUnitItems(observed: ObservedUnitStats): string[] {
  const input = buildableStats(observed);
  const itemized = input.itemized ?? input.count;
  // Thief's Gloves (three slots on their own) only when no real item is held more and they pass the item bar. Real
  // builds split over dozens of combinations, so as one more "build" the gloves would beat a carry's core items.
  const top = [...input.items.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (top && isFullBuild([top[0]]) && top[1] >= Math.max(2, Math.ceil(itemized * ITEM_HOLD_SHARE))) return [top[0]];
  const stats: ObservedUnitStats = {
    ...input,
    items: new Map([...input.items].filter(([id]) => !isFullBuild([id]))),
    builds: new Map([...(input.builds ?? [])].filter(([key]) => !isFullBuild([key]))),
  };
  const topBuild = [...(stats.builds ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (topBuild && topBuild[1] >= Math.max(2, Math.ceil(itemized * 0.1))) {
    // most held first inside the build, so the icon order matches the single-item ranking
    return topBuild[0].split('+').sort((a, b) => (stats.items.get(b) ?? 0) - (stats.items.get(a) ?? 0) || a.localeCompare(b));
  }
  // Share of the boards where the unit is actually itemized: a late 5-cost carry (Vladimir, mostly 1★ on
  // boards where a placeholder still holds its items) spreads over many 3-item builds, so measured against
  // every board it showed up on, no single item reached the bar and the carry lost its items (08/12/2026)
  const min = Math.max(2, Math.ceil(itemized * ITEM_HOLD_SHARE));
  const byHeld = (a: string, b: string) => (stats.items.get(b) ?? 0) - (stats.items.get(a) ?? 0) || a.localeCompare(b);
  const core = [...stats.items.entries()]
    .filter(([, n]) => n >= min)
    .map(([id]) => id)
    .sort(byHeld)
    .slice(0, 3);
  if (core.length === 0) {
    // No real item stands out: the gloves when they are a real pattern (the 10% bar of a build), rather than nothing
    // (Heartsteel Aphelios' Yone, 356 boards on gloves and no other build above 24)
    const gloves = [...input.items].find(([id, n]) => isFullBuild([id]) && n >= Math.max(2, Math.ceil(itemized * 0.1)));
    return gloves ? [gloves[0]] : [];
  }
  if (core.length === 3) return core;
  const completion = [...(stats.builds ?? new Map<string, number>()).entries()]
    .filter(([build]) => core.every((id) => build.split('+').includes(id)))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (completion) return completion[0].split('+').sort(byHeld);
  const full = [...core, ...[...stats.items.keys()].filter((id) => !core.includes(id)).sort(byHeld)].slice(0, 3);
  return full.length === 3 ? full : [];
}

/** Holds 2+ completed items on ≥ ITEM_HOLDER_SHARE of its boards */
export function isItemHolder(stats: ObservedUnitStats): boolean {
  if (stats.itemized === undefined) return true;
  return stats.count > 0 && stats.itemized / stats.count >= ITEM_HOLDER_SHARE;
}

export function observedUnitStars(stats: ObservedUnitStats): 1 | 2 | 3 {
  const n = Math.max(1, stats.count);
  if ((stats.stars[3] ?? 0) / n >= THREE_STAR_SHARE) return 3;
  // 1★ only when most boards really end with it (a 5-cost bought late); otherwise the usual 2★
  if ((stats.stars[1] ?? 0) / n > 0.5) return 1;
  return 2;
}

/** Median number of (non-summon) units on the comp's final boards, clamped to a playable 6–10 */
export function medianBoardSize(sizes: number[]): number {
  if (sizes.length === 0) return 8;
  const s = [...sizes].sort((a, b) => a - b);
  const mid = s[Math.floor(s.length / 2)];
  return Math.min(10, Math.max(6, mid));
}

/**
 * Template positions + observed units, items and stars.
 * - Template units seen on ≥ TEMPLATE_KEEP_SHARE of the boards stay (in template order, at template hexes).
 * - The rest of the slots (up to the median board size) go to the most played other units, at their most
 *   common free hex.
 * - Without boards (`totalBoards` 0) the template comes back unchanged.
 */
export function buildObservedLineup(
  template: ReadonlyArray<LineupUnit>,
  stats: ReadonlyMap<string, ObservedUnitStats>,
  totalBoards: number,
  boardSize: number,
  /** Units the comp is named after ("Pentakill Rock Kayle" → Kayle): always kept while seen at all */
  namedUnits: ReadonlySet<string> = new Set()
): LineupUnit[] {
  if (totalBoards <= 0 || stats.size === 0) return template.map((u) => ({ ...u, items: [...u.items] }));

  const share = (id: string) => (stats.get(id)?.count ?? 0) / totalBoards;
  const kept = template.filter(
    (u) => share(u.champId) >= TEMPLATE_KEEP_SHARE || (namedUnits.has(u.champId) && share(u.champId) > 0)
  );
  const size = Math.max(boardSize, kept.length);
  const chosen = new Set(kept.map((u) => u.champId));
  const extra = [...stats.entries()]
    .filter(([id]) => !chosen.has(id))
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, Math.max(0, size - kept.length))
    // a filler must itself be a regular on the comp's boards, not a one-off
    .filter(([, st]) => st.count / totalBoards >= 0.2);

  const used = new Set<string>();
  const out: LineupUnit[] = [];
  for (const u of kept) {
    used.add(`${u.row}:${u.col}`);
    const st = stats.get(u.champId)!;
    out.push({
      champId: u.champId,
      row: u.row,
      col: u.col,
      stars: observedUnitStars(st),
      items: observedUnitItems(st),
      ...(u.luxElement ? { luxElement: u.luxElement } : {}),
    });
  }
  for (const [champId, st] of extra) {
    let spot = st.hexes.find((h) => !used.has(`${h.row}:${h.col}`));
    if (!spot) {
      // every observed hex is taken: first free cell, back row first (carries)
      for (let r = 3; r >= 0 && !spot; r--) {
        for (let c = 0; c < 7 && !spot; c++) if (!used.has(`${r}:${c}`)) spot = { row: r, col: c };
      }
    }
    if (!spot) break;
    used.add(`${spot.row}:${spot.col}`);
    out.push({ champId, row: spot.row, col: spot.col, stars: observedUnitStars(st), items: observedUnitItems(st) });
  }
  // Template + most-common hexes can still put a filler next to Amumu (Emo: no adjacent allies)
  return keepLoneUnitsApart(keepItemHolders(out, stats, namedUnits, totalBoards));
}

/**
 * Items only on the real item holders, at most MAX_ITEM_HOLDERS: the units the comp is named after first,
 * then full 3-item builds, then the most itemized. Shared by template comps (buildObservedLineup) and comps
 * found from boards alone (meta-engine), so both follow one item rule (18/12/2026: discovered comps still
 * showed 1–2 items, e.g. EDM Bard Vi with a lone Titan's Resolve).
 * The cap counts core units only (on ≥ CORE_SHARE of the boards, given totalBoards): a swappable unit that holds
 * items on its own boards keeps its full build, so the row says what to give it when you play it (owner 21/12/2026:
 * VN2 Ionic Spark Jazz Jinx's Smeech, the 5th holder after Jinx, Mel, Shyvana, Yuumi, showed no items), up to
 * MAX_SHOWN_HOLDERS on the row.
 */
export function keepItemHolders<T extends { champId: string; items: string[] }>(
  units: T[],
  stats: ReadonlyMap<string, ObservedUnitStats>,
  namedUnits: ReadonlySet<string> = new Set(),
  /** Boards behind the stats; without it every unit counts toward the cap */
  totalBoards = 0
): T[] {
  // a lone spare item is not a build (the big sites never show one either)
  const holds = (u: T) => slotsTaken(u.items) >= 2 && stats.has(u.champId) && isItemHolder(stats.get(u.champId)!);
  const swappable = (u: T) =>
    totalBoards > 0 && !namedUnits.has(u.champId) && (stats.get(u.champId)?.count ?? 0) / totalBoards < CORE_SHARE;
  const flexHolders = units.filter((u) => isFullBuild(u.items) && holds(u) && swappable(u)).map((u) => u.champId);
  const itemized = (id: string) => stats.get(id)?.itemized ?? stats.get(id)?.count ?? 0;
  const coreHolders = units
    .filter((u) => holds(u) && !flexHolders.includes(u.champId))
    .sort(
      (a, b) =>
        Number(namedUnits.has(b.champId)) - Number(namedUnits.has(a.champId)) ||
        slotsTaken(b.items) - slotsTaken(a.items) ||
        itemized(b.champId) - itemized(a.champId)
    )
    .slice(0, MAX_ITEM_HOLDERS)
    .map((u) => u.champId);
  // Swappable holders fill what is left of MAX_SHOWN_HOLDERS, the ones holding items on the most boards first
  const spare = [...flexHolders].sort((a, b) => itemized(b) - itemized(a)).slice(0, MAX_SHOWN_HOLDERS - coreHolders.length);
  const holders = new Set([...coreHolders, ...spare]);
  return units.map((u) => (holders.has(u.champId) ? u : { ...u, items: [] }));
}

/**
 * Last guard on every comp the API serves: a unit shows a full 3-item build or no items (owner 18/12/2026:
 * "1 là hiện 2 là ko hiện"). observedUnitItems already completes builds; this catches any other path that
 * still hands out a 1–2 item partial (Beach Pop Graves Aurora with a lone Rapid Firecannon). Thief's Gloves are a
 * full build alone, and lose the random items a payload stored before 28/12/2026 lists next to them.
 */
export function fullBuildsOnly<T extends { items: string[] }>(units: T[]): T[] {
  const fixed = units.map((u) => {
    const items = chosenItems(u.items);
    if (items.length > 0 && !isFullBuild(items)) return { ...u, items: [] };
    return items.length === u.items.length ? u : { ...u, items };
  });
  return fixed.some((u, i) => u !== units[i]) ? fixed : units;
}
