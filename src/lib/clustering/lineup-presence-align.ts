/**
 * The comp's main board (Xếp bài, positions, "Chép mã") must field who players really field (owner 17/12/2026,
 * True Damage Senna Xayah: "đội hình ở dưới có Amumu mà xếp bài lại ko có ???"). The lineup is built from an old
 * template plus fillers, while "Tướng cốt lõi / linh hoạt" and the level boards count real finished boards: Amumu sat
 * on 72% of them but not on the board, because template units seen far less (Wukong 31%, Janna, Lee Sin) held the
 * nine slots. This pass runs last on every comp: a unit on at least MUST_FIELD_SHARE % of the boards takes the slot
 * (same hex) of the board's least fielded unit, never a unit the comp is named after.
 */
import { champById } from '../../data/gameData';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { keepLoneUnitsApart } from '../lone-unit-positioning';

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

export function alignLineupWithPresence(comp: MetaComp): MetaComp {
  // Hand-made comps (owner's curated / bài dị) and PBE guides keep their board as written
  if (comp.curated || comp.offbeat || comp.pbeBlended) return comp;
  const presence = new Map<string, number>();
  for (const u of [...(comp.coreUnits ?? []), ...(comp.flexUnits ?? []), ...(comp.optionUnits ?? [])]) {
    presence.set(u.champId, u.share);
  }
  if (presence.size === 0) return comp;
  const share = (id: string) => presence.get(id) ?? 0;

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
