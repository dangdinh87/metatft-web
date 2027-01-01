/**
 * Opening Smeech: the game asks for level 9 and 9 active traits, unique ones (a trait a single champion turns on
 * alone and that has no further tier) not counted. `smeechOpener` answers for any lineup: it is there already, or
 * the fewest units to swap and add.
 *
 * The condition's numbers, breakpoints and K/DA star levels all come from the set data, so a retune by Riot moves
 * the answers with it. Every board returned is counted again by `calculateSynergies`, the site's own counter.
 */
import { STAR_LEVEL_COUNTED_TRAITS, calculateSynergies, champById, countBoardSlots, itemById, playableChampions, traitByName } from '../../data/gameData';
import { englishUnlock } from '../../data/english-text';
import type { ActiveTrait, BoardUnit, Trait } from '../../types/tft';
import { SMEECH_ID } from './smeech-id';

export { SMEECH_ID };

/** Level and trait count, read from the set's own condition; null in a set without Smeech */
export function smeechRule(): { level: number; traits: number } | null {
  const m = /Lvl (\d+) - Activate (\d+) or more non-unique traits/i.exec(englishUnlock(champById.get(SMEECH_ID)));
  return m ? { level: Number(m[1]), traits: Number(m[2]) } : null;
}

/** Heartsteel and R&B also start at one unit but have further tiers: those count */
export const isUniqueTrait = (t: Trait): boolean => t.effects.length === 1 && t.effects[0].minUnits === 1;

/** Traits that count for Smeech on this board */
export const smeechActive = (units: readonly BoardUnit[]): ActiveTrait[] =>
  calculateSynergies([...units]).filter((s) => s.style > 0 && !isUniqueTrait(s.trait));
export const smeechTraits = (units: readonly BoardUnit[]): Trait[] => smeechActive(units).map((s) => s.trait);

export interface SmeechOpener {
  /** The board that opens him */
  units: BoardUnit[];
  added: string[];
  removed: string[];
  traits: Trait[];
}

const isEmblem = (id: string) => Boolean(itemById.get(id)?.emblemTraitName);
const slotsOf = (id: string) => champById.get(id)?.slots ?? 1;

/** Fewest units that turn a trait on */
const firstTier = (name: string): number | null => {
  const t = traitByName.get(name);
  return t && !isUniqueTrait(t) ? (t.effects.find((e) => !e.questOnly)?.minUnits ?? null) : null;
};

type Counts = Map<string, number>;
const activeOf = (counts: Counts): number => {
  let n = 0;
  for (const [name, count] of counts) {
    const min = firstTier(name);
    if (min !== null && count >= min) n++;
  }
  return n;
};
/** Traits already half way: tells apart two partial boards that turn on the same number */
const progressOf = (counts: Counts): number => {
  let n = 0;
  for (const [name, count] of counts) {
    const min = firstTier(name);
    if (min !== null) n += Math.min(1, count / min);
  }
  return n;
};
const contribution = (name: string, stars: number) => (STAR_LEVEL_COUNTED_TRAITS.has(traitByName.get(name)?.apiName ?? '') ? stars : 1);

/** Partial boards kept per step: 60 found every board an exhaustive search did on the live lists (test-smeech-unlock) */
const BEAM = 60;

/**
 * The closest board to `lineup` that opens Smeech at his level, or null when more than `maxSwaps` units would go.
 * Units holding items stay. Units bought for it need no unlocking. Order: fewest swaps, fewest units bought, cheapest.
 * `keepEmblems`: the player's own board counts its emblems; a listed comp's do not, not everyone gets them.
 * `owned`: units the comp plays before its final board. The player already has them, so they cost nothing to keep.
 */
export function smeechOpener(lineup: readonly BoardUnit[], { maxSwaps = 2, keepEmblems = false, owned = [] as readonly string[] } = {}): SmeechOpener | null {
  const rule = smeechRule();
  if (!rule) return null;
  const seen = new Set<string>();
  const base = lineup
    .filter((u) => u.champId !== SMEECH_ID && champById.has(u.champId) && !seen.has(u.champId) && Boolean(seen.add(u.champId)))
    .map((u) => (keepEmblems ? u : { ...u, items: u.items.filter((id) => !isEmblem(id)) }));
  const room = rule.level - countBoardSlots(base);
  const answer = (units: BoardUnit[], added: string[], removed: string[]): SmeechOpener | null => {
    const traits = smeechTraits(units);
    return traits.length >= rule.traits ? { units, added, removed, traits } : null;
  };
  if (room >= 0) {
    const ready = answer(base, [], []);
    if (ready) return ready;
  }

  const pool = playableChampions
    .filter((c) => !seen.has(c.apiName) && !c.isSummon && !c.unlockCondition && slotsOf(c.apiName) === 1)
    .sort((a, b) => a.cost - b.cost);
  const spare = base.filter((u) => u.items.length === 0 && slotsOf(u.champId) === 1);

  for (let swaps = 0; swaps <= maxSwaps; swaps++) {
    const buy = room + swaps;
    if (buy < 1) continue;
    let best: { cost: number; bought: number; picks: string[]; out: BoardUnit[] } | null = null;
    for (const out of combos(spare, swaps)) {
      const counts: Counts = new Map();
      for (const s of calculateSynergies(base.filter((u) => !out.includes(u)))) counts.set(s.trait.name, s.count);
      let beam: { counts: Counts; picks: string[]; cost: number; last: number; score: number }[] = [{ counts, picks: [], cost: 0, last: -1, score: 0 }];
      for (let n = 1; n <= buy && beam.length > 0; n++) {
        const next: typeof beam = [];
        for (const state of beam) {
          for (let i = state.last + 1; i < pool.length; i++) {
            const c = pool[i];
            const after = new Map(state.counts);
            for (const t of c.traits) after.set(t, (after.get(t) ?? 0) + contribution(t, 1));
            const cost = state.cost + (owned.includes(c.apiName) ? 0 : c.cost);
            const active = activeOf(after);
            if (active >= rule.traits) {
              if (!best || n < best.bought || (n === best.bought && cost < best.cost)) best = { cost, bought: n, picks: [...state.picks, c.apiName], out };
            } else {
              next.push({ counts: after, picks: [...state.picks, c.apiName], cost, last: i, score: active + progressOf(after) / 4 });
            }
          }
        }
        beam = next.sort((a, b) => b.score - a.score || a.cost - b.cost).slice(0, BEAM);
      }
    }
    if (best) {
      const { picks, out } = best;
      const bought: BoardUnit[] = picks.map((champId) => ({ champId, row: 0, col: 0, stars: 1, items: [] }));
      const hit = answer([...base.filter((u) => !out.includes(u)), ...bought], picks, out.map((u) => u.champId));
      if (hit) return hit;
    }
  }
  return null;
}

function* combos<T>(list: readonly T[], n: number, from = 0): Generator<T[]> {
  if (n === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= list.length - n; i++) for (const rest of combos(list, n - 1, i + 1)) yield [list[i], ...rest];
}

export interface StarNeed {
  trait: Trait;
  /** Star levels the trait's first tier asks for, over all its units together */
  stars: number;
  units: string[];
}

/** K/DA counts star levels, not units: said only when its units at 1 star each would not turn it on */
export function starsNeeded(units: readonly BoardUnit[]): StarNeed | null {
  const atOne = new Set(smeechTraits(units.map((u) => ({ ...u, stars: 1 as const }))).map((t) => t.apiName));
  const trait = smeechTraits(units).find((t) => !atOne.has(t.apiName));
  const stars = trait && firstTier(trait.name);
  if (!trait || !stars) return null;
  return { trait, stars, units: units.filter((u) => champById.get(u.champId)?.traits.includes(trait.name)).map((u) => u.champId) };
}

/** Gives every unit a hex: seated ones keep theirs, the rest take the front (melee) or back row, middle first */
export function seatUnits(units: readonly BoardUnit[]): BoardUnit[] {
  const taken = new Set<string>();
  const MIDDLE_FIRST = [3, 2, 4, 1, 5, 0, 6];
  const isNew = (u: BoardUnit) => u.row === 0 && u.col === 0;
  const place = (u: BoardUnit, row: number, col: number): BoardUnit => {
    taken.add(`${row},${col}`);
    return { ...u, row, col };
  };
  const seated = units.map((u) => (isNew(u) || taken.has(`${u.row},${u.col}`) ? null : place(u, u.row, u.col)));
  return units.map((u, i) => {
    const done = seated[i];
    if (done) return done;
    const melee = (champById.get(u.champId)?.stats.range ?? 1) <= 2;
    for (const row of melee ? [0, 1, 2, 3] : [3, 2, 1, 0])
      for (const col of MIDDLE_FIRST) if (!taken.has(`${row},${col}`)) return place(u, row, col);
    return u;
  });
}
