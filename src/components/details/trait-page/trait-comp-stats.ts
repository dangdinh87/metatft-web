/**
 * Trait numbers derived from the live comp list (each comp carries its observed avg place, top 4 and
 * games): how comps that reach each breakpoint finish, which comps run the trait, and which other traits
 * they activate alongside it. Weighted by observed games; comps without games are listed but not counted.
 * The per-trait conditional stats endpoint returns nothing in production, so this is the real source.
 */
import { champById, resolveCanonicalItemId, itemById, traitByName } from '../../../data/gameData';
import type { MetaComp, Trait } from '../../../types/tft';

export interface BreakpointPerf {
  avgPlace: number;
  top4Rate: number;
}

export interface TraitComp {
  comp: MetaComp;
  /** Units counting toward the trait (natives + emblem holders). */
  count: number;
  /** Style of the breakpoint reached (for the tier hex). */
  style: number;
}

export interface TraitMate {
  trait: Trait;
  /** Most common active count of the mate in those comps. */
  count: number;
  style: number;
  avgPlace: number;
}

export interface TraitCompStats {
  byBreakpoint: Map<number, BreakpointPerf>;
  comps: TraitComp[];
  mates: TraitMate[];
}

/** Below this many observed games a companion trait is noise. */
const MATE_MIN_GAMES = 100;
const MATES_SHOWN = 8;

/** Unit count per trait on one board: native traits plus emblems held by units lacking the trait. */
function traitCounts(comp: MetaComp): Map<string, number> {
  const counts = new Map<string, number>();
  for (const u of comp.units) {
    const champ = champById.get(u.champId);
    if (!champ) continue;
    const own = new Set(champ.traits);
    for (const t of own) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const raw of u.items) {
      const emblemTrait = itemById.get(resolveCanonicalItemId(raw))?.emblemTraitName;
      if (emblemTrait && !own.has(emblemTrait)) {
        own.add(emblemTrait);
        counts.set(emblemTrait, (counts.get(emblemTrait) ?? 0) + 1);
      }
    }
  }
  return counts;
}

/** The highest breakpoint reached with `count` units, or null when the trait is inactive. */
export function activeBreakpoint(trait: Trait, count: number): Trait['effects'][number] | null {
  let hit: Trait['effects'][number] | null = null;
  for (const e of trait.effects) if (count >= e.minUnits) hit = e;
  return hit;
}

export function traitCompStats(trait: Trait, comps: readonly MetaComp[]): TraitCompStats {
  const bp = new Map<number, { g: number; place: number; top4: number }>();
  const mates = new Map<string, { g: number; place: number; counts: Map<number, number>; style: number }>();
  const list: TraitComp[] = [];

  for (const comp of comps) {
    const counts = traitCounts(comp);
    const count = counts.get(trait.name) ?? 0;
    const active = activeBreakpoint(trait, count);
    if (!active) continue;
    list.push({ comp, count, style: active.style });
    const games = comp.gamesSampled ?? 0;
    if (!(games > 0)) continue;

    const b = bp.get(active.minUnits) ?? { g: 0, place: 0, top4: 0 };
    b.g += games;
    b.place += games * comp.avgPlace;
    b.top4 += games * comp.top4Rate;
    bp.set(active.minUnits, b);

    for (const [name, n] of counts) {
      if (name === trait.name) continue;
      const other = traitByName.get(name);
      const otherActive = other ? activeBreakpoint(other, n) : null;
      if (!other || !otherActive) continue;
      const m = mates.get(name) ?? { g: 0, place: 0, counts: new Map<number, number>(), style: otherActive.style };
      m.g += games;
      m.place += games * comp.avgPlace;
      m.counts.set(otherActive.minUnits, (m.counts.get(otherActive.minUnits) ?? 0) + games);
      mates.set(name, m);
    }
  }

  const round = (n: number, d: number) => Number(n.toFixed(d));
  return {
    byBreakpoint: new Map(
      [...bp.entries()].map(([k, v]) => [k, { avgPlace: round(v.place / v.g, 2), top4Rate: round(v.top4 / v.g, 1) }])
    ),
    comps: list.sort(
      (a, b) =>
        Number((b.comp.gamesSampled ?? 0) > 0) - Number((a.comp.gamesSampled ?? 0) > 0) || a.comp.avgPlace - b.comp.avgPlace
    ),
    mates: [...mates.entries()]
      .filter(([, m]) => m.g >= MATE_MIN_GAMES)
      .map(([name, m]) => {
        const count = [...m.counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
        const t = traitByName.get(name) as Trait;
        const style = t.effects.find((e) => e.minUnits === count)?.style ?? m.style;
        return { trait: t, count, style, avgPlace: round(m.place / m.g, 2) };
      })
      .sort((a, b) => a.avgPlace - b.avgPlace)
      .slice(0, MATES_SHOWN),
  };
}
