import { champById } from '../../data/gameData';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { tidyCompNames } from './comp-name-tidy';
import { heroFoldKey } from '../hero-comp-id';

/**
 * Tier-list comps must not share a display name: two "Đồ Tể Viego" rows read as one comp listed twice.
 *
 * 1. Same name and nearly the same lineup (≥ 75% of units shared) is the same comp counted twice (a live
 *    cluster split by which unit held the items): only one stays, the owner-picked one, else the one
 *    with the most games, else the most picked.
 * 2. Remaining name collisions are different comps: each of the group gets the champion that sets it apart
 * appended ("Đồ Tể Viego Yasuo" / "Đồ Tể Viego Olaf"): a unit none of the same-named comps field,
 * preferring the one carrying the most items, then the highest cost. Comps whose name is already
 * unique are returned untouched, so running this twice changes nothing.
 * A Hero Augment comp ("Lõi Anh Hùng") named like the trait comp it is built on says so instead: the two field the
 * same units and carries, so only a bare unit set them apart, and which one changed with every rebuild (26/12/2026:
 * "Hát Chính Renekton Sett" / "… Thresh", both itemless). The trait comp keeps the plain name.
 * Vietnamese (`name`) and English (`nameEn`, used by every other language) get the same champion.
 */

const normalizeName = (name: string) => name.trim().toLocaleLowerCase('vi');
const SAME_COMP_OVERLAP = 0.75;

function lineupOverlap(a: MetaComp, b: MetaComp): number {
  const ua = new Set(a.units.map((u) => u.champId));
  const ub = new Set(b.units.map((u) => u.champId));
  let shared = 0;
  for (const id of ua) if (ub.has(id)) shared += 1;
  return shared / Math.max(1, ua.size, ub.size);
}

/** Which of two copies of one comp to keep: owner-picked, then more games, then more picked. */
function keepScore(c: MetaComp): number[] {
  return [c.curated ? 1 : 0, c.gamesSampled ?? 0, c.pickRate ?? 0];
}
function keepFirst(a: MetaComp, b: MetaComp): boolean {
  const sa = keepScore(a);
  const sb = keepScore(b);
  for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sa[i] > sb[i];
  return true;
}

function dropRepeatedComps<T extends MetaComp>(comps: T[]): T[] {
  const dropped = new Set<number>();
  for (let i = 0; i < comps.length; i++) {
    if (dropped.has(i)) continue;
    for (let j = i + 1; j < comps.length; j++) {
      if (dropped.has(j)) continue;
      if (normalizeName(comps[i].name) !== normalizeName(comps[j].name)) continue;
      if (lineupOverlap(comps[i], comps[j]) < SAME_COMP_OVERLAP) continue;
      // The Hero Augment comp and the trait comp it shares units with are two comps (hero-comp-id.ts)
      if (heroFoldKey(comps[i]) !== heroFoldKey(comps[j])) continue;
      if (keepFirst(comps[i], comps[j])) dropped.add(j);
      else {
        dropped.add(i);
        break;
      }
    }
  }
  return dropped.size ? comps.filter((_, i) => !dropped.has(i)) : comps;
}

/** Marks the Hero Augment comp of two same-named comps; short, the row also shows the augment's icon */
const HERO_SUFFIX = { vi: ' (Lõi)', en: ' (Hero)' } as const;

/** A unit the comp is built around: two items or more, or 3 stars */
const builtUp = (u: BoardUnit): boolean => u.items.length >= 2 || u.stars === 3;

function distinctiveUnit(
  units: BoardUnit[],
  othersUnitIds: Set<string>,
  othersBuiltUp: Set<string>,
  name: string
): BoardUnit | undefined {
  const lower = normalizeName(name);
  // A champion already in the name would not tell the two apart
  const notNamed = (u: BoardUnit) => {
    const ch = champById.get(u.champId);
    return ch ? !lower.includes(normalizeName(ch.name)) : false;
  };
  // Items, then stars, then cost: a unit the comp builds around tells it apart. Cost first picked a
  // 1-star, itemless 5-cost added at the end ("True Damage Senna Miss Fortune", 12/12/2026: Miss
  // Fortune 1-star on 60% of the boards, no items, in a level-7 reroll comp)
  const best = (list: BoardUnit[]) =>
    list.sort(
      (a, b) =>
        b.items.length - a.items.length ||
        b.stars - a.stars ||
        (champById.get(b.champId)?.cost ?? 0) - (champById.get(a.champId)?.cost ?? 0)
    )[0];
  // First a carry of this comp that the other one only fields bare: Cổ Phong Xayah Janna (3 items) vs
  // Yuumi, not "Xayah Alune" for an itemless 2-star just because Janna also sits unbuilt on the other board (15/12)
  return (
    best(units.filter((u) => builtUp(u) && !othersBuiltUp.has(u.champId) && notNamed(u))) ??
    best(units.filter((u) => !othersUnitIds.has(u.champId) && notNamed(u)))
  );
}

export function disambiguateCompNames<T extends MetaComp>(input: T[]): T[] {
  // One name shape first ("trait + champions", comp-name-tidy), then collisions
  // Duplicates are judged on the original names, so a rename never merges two real comps
  const comps = tidyCompNames(dropRepeatedComps(input));
  const groups = new Map<string, number[]>();
  comps.forEach((c, i) => {
    const key = normalizeName(c.name);
    groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  if ([...groups.values()].every((g) => g.length < 2)) return comps;

  const out = [...comps];
  const tellApart = (idxs: number[]) => {
    if (idxs.length < 2) return;
    idxs.forEach((i) => {
      const others = new Set(
        idxs.filter((j) => j !== i).flatMap((j) => comps[j].units.map((u) => u.champId))
      );
      const othersBuiltUp = new Set(
        idxs.filter((j) => j !== i).flatMap((j) => comps[j].units.filter(builtUp).map((u) => u.champId))
      );
      const unit = distinctiveUnit(comps[i].units, others, othersBuiltUp, comps[i].name);
      const ch = unit ? champById.get(unit.champId) : undefined;
      if (!ch) return;
      out[i] = {
        ...comps[i],
        name: `${comps[i].name} ${ch.name}`,
        ...(comps[i].nameEn ? { nameEn: `${comps[i].nameEn} ${ch.nameEn || ch.name}` } : {}),
      };
    });
  };
  for (const idxs of groups.values()) {
    const heroes = idxs.filter((i) => heroFoldKey(comps[i]));
    const others = idxs.filter((i) => !heroFoldKey(comps[i]));
    tellApart(others);
    tellApart(heroes);
    if (!heroes.length || !others.length) continue;
    for (const i of heroes) {
      const { name, nameEn } = out[i];
      out[i] = { ...out[i], name: name + HERO_SUFFIX.vi, ...(nameEn ? { nameEn: nameEn + HERO_SUFFIX.en } : {}) };
    }
  }
  return out;
}
