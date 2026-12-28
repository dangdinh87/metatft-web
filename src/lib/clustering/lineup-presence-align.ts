/**
 * The comp's main board (Xếp bài, positions, "Chép mã") must field who players really field (owner 17/12/2026,
 * True Damage Senna Xayah: "đội hình ở dưới có Amumu mà xếp bài lại ko có ???"). The lineup is built from an old
 * template plus fillers, while "Tướng cốt lõi / linh hoạt" and the level boards count real finished boards: Amumu sat
 * on 72% of them but not on the board, because template units seen far less (Wukong 31%, Janna, Lee Sin) held the
 * nine slots. This pass runs last on every comp: a unit on at least MUST_FIELD_SHARE % of the boards takes the slot
 * (same hex) of the board's least fielded unit, never a unit the comp is named after.
 *
 * Since 23/12/2026 this is the fallback for comps without level boards: the main board is a real board, or the one
 * of the tab the drawer opens on (real-board.ts), whole, and nothing is swapped unit by unit.
 */
import { champById } from '../../data/gameData';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { isHeroCompId, heroCompBaseId, heroCompIdOf } from '../hero-comp-id';
import { keepLoneUnitsApart } from '../lone-unit-positioning';
import { namedUnitIds } from './comp-named-carry';
import { MAX_ITEM_HOLDERS } from './observed-lineup';
import { pickOpenTabBoard, pickRealBoard, sameUnits, toBoard } from './real-board';
import { dropStaleSeedIdentity } from './stale-seed-identity';
import { isFullBuild } from '../three-slot-items';

/** A unit on at least this share (%) of the comp's finished boards belongs on the main board */
export const MUST_FIELD_SHARE = 50;
/** It only replaces a unit fielded at least this many points less, so near-ties keep the lineup as it is */
const SWAP_MARGIN = 10;

/** Most common star level of a unit on the comp's boards (2★ when unknown) */
function usualStars(comp: MetaComp, champId: string): 1 | 2 | 3 {
  const rates = comp.starRates?.[champId];
  if (!rates?.length) return 2;
  return rates.reduce((a, r) => (r.rate > a.rate ? r : a)).stars;
}

/** The comp is named after this unit ("True Damage Senna Xayah" → Senna, Xayah) */
function isNamedUnit(comp: MetaComp, champId: string): boolean {
  const c = champById.get(champId);
  if (!c) return false;
  const names = [c.name, c.nameEn].filter((n): n is string => Boolean(n));
  return names.some((n) => comp.name.includes(n) || Boolean(comp.nameEn?.includes(n)));
}

/** A unit joining a stored lineup shows a build when its most common ones cover this share of the comp's boards */
const JOIN_BUILD_SHARE = 0.1;

/** Its most common full build when it really is one of the comp's item holders, else none */
function usualItems(comp: MetaComp, champId: string): string[] {
  const builds = (comp.bisDeltas?.[champId] ?? []).filter((b) => isFullBuild(b.items));
  const games = builds.reduce((n, b) => n + b.games, 0);
  return builds.length > 0 && games >= Math.max(10, (comp.analysedBoards ?? 0) * JOIN_BUILD_SHARE) ? [...builds[0].items] : [];
}

/**
 * The comp on its real board (real-board.ts; thin comps: the lineup of the tab the drawer opens on), or undefined. New payloads are
 * already built this way (meta-engine), so this only changes the ones stored before.
 */
function onRealBoard(comp: MetaComp): MetaComp | undefined {
  const hero = isHeroCompId(comp.id) ? comp.units.find((u) => heroCompIdOf(u.champId) === heroCompBaseId(comp.id)) : undefined;
  const required = hero ? [hero.champId] : [];
  const repeated = pickRealBoard(comp.levelBoards, namedUnitIds(comp), required);
  const board = repeated ?? pickOpenTabBoard(comp.levelBoards, namedUnitIds(comp), required);
  if (!board) return undefined;
  // A lineup seen a few times doesn't outweigh the core of all the comp's boards
  if (!repeated && (comp.coreUnits ?? []).some((u) => !board.units.includes(u.champId))) return undefined;
  if (sameUnits(comp.units, board.units)) return comp;
  let holders = comp.units.filter((u) => u.items.length > 0 && board.units.includes(u.champId)).length;
  const units = toBoard<BoardUnit>(comp.units, board.units, (champId, spot) => {
    const items = holders < MAX_ITEM_HOLDERS ? usualItems(comp, champId) : [];
    if (items.length > 0) holders += 1;
    return { champId, ...spot, stars: usualStars(comp, champId), items };
  });
  // A core unit that is not on the comp's own most played board: the core / flex shares were counted on the boards
  // of a wrong carry (GLOBAL 'Encore Ezreal': 21 Ezreal boards out of 2,439). Better none until the next rebuild.
  const wrongCarry = (comp.coreUnits ?? []).some((u) => !board.units.includes(u.champId));
  return {
    ...comp,
    ...(wrongCarry ? { coreUnits: undefined, flexUnits: undefined, optionUnits: undefined } : {}),
    units: keepLoneUnitsApart(units),
  };
}

/**
 * No lineup repeats often enough: at least no unit nobody fields. A shown unit that is under the 10% listing bar
 * and on none of the level boards gives its slot to the most fielded unit left off (flex, >= 30%), or leaves.
 */
function dropUnplayedUnits(comp: MetaComp, share: (id: string) => number): MetaComp {
  const onBoards = new Set((comp.levelBoards ?? []).flatMap((l) => l.variants.flatMap((v) => v.units)));
  if (onBoards.size === 0) return comp;
  const unplayed = comp.units.filter((u) => share(u.champId) === 0 && !onBoards.has(u.champId));
  if (unplayed.length === 0) return comp;
  const spare = [...(comp.flexUnits ?? [])]
    .filter((f) => champById.has(f.champId) && !comp.units.some((u) => u.champId === f.champId))
    .sort((a, b) => b.share - a.share)
    .slice(0, unplayed.length);
  const keep = comp.units.filter((u) => !unplayed.includes(u)).map((u) => u.champId);
  const ids = [...keep, ...spare.map((f) => f.champId)];
  if (ids.length < MIN_BOARD_UNITS) return comp;
  const units = toBoard<BoardUnit>(comp.units, ids, (champId, spot) => ({ champId, ...spot, stars: usualStars(comp, champId), items: [] }));
  return { ...comp, units: keepLoneUnitsApart(units) };
}
const MIN_BOARD_UNITS = 7;

export function alignLineupWithPresence(input: MetaComp): MetaComp {
  // Hand-made comps (owner's curated / bài dị) and PBE guides keep their board as written
  if (input.curated || input.offbeat || input.pbeBlended) return input;
  const real = onRealBoard(input);
  if (real) return dropStaleSeedIdentity(real);
  let comp = input;
  const presence = new Map<string, number>();
  for (const u of [...(comp.coreUnits ?? []), ...(comp.flexUnits ?? []), ...(comp.optionUnits ?? [])]) {
    presence.set(u.champId, u.share);
  }
  if (presence.size === 0) return comp;
  const share = (id: string) => presence.get(id) ?? 0;
  comp = dropUnplayedUnits(comp, share);

  const missing = [...presence.entries()]
    .filter(([id, s]) => s >= MUST_FIELD_SHARE && !comp.units.some((u) => u.champId === id) && champById.has(id))
    .sort((a, b) => b[1] - a[1]);
  if (missing.length === 0) return comp;

  let units: BoardUnit[] = [...comp.units];
  let swapped = false;
  for (const [id, s] of missing) {
    // Least fielded first; among equals a unit without items goes before an item holder
    const victim = units
      .filter((u) => !isNamedUnit(comp, u.champId) && share(u.champId) <= s - SWAP_MARGIN)
      .sort((a, b) => share(a.champId) - share(b.champId) || a.items.length - b.items.length)[0];
    if (!victim) break;
    swapped = true;
    units = units.map((u) =>
      u === victim ? { champId: id, row: victim.row, col: victim.col, stars: usualStars(comp, id), items: [] } : u
    );
  }
  // Nothing to swap (near-ties only): the comp itself, so callers can tell "already aligned" by identity
  if (!swapped) return comp;
  return { ...comp, units: keepLoneUnitsApart(units) };
}
