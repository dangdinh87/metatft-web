/**
 * Who an emblem belongs on, 0..1, for every place of Emblem Lab that has to choose a holder itself (owner 31/12/2026:
 * "tank mà đeo ấn dame": Ấn Hitmaker went to Lillia, the cheapest unit with a free slot).
 *
 * Read from the boards players finish with (`emblemUse` of the pool's comps), not from a hand-made list: the share of an
 * emblem's copies each role wears, and each unit. Four servers, 31/12/2026: tanks wear 6% of Ấn Hitmaker and Ấn Đồ Tể,
 * 4% of Ấn True Damage; carries 2% of Ấn Hát Chính. One unit counts for at most UNIT_CAP of an emblem's copies in its
 * role (Seraphine alone wears a quarter of Ấn Vệ Sĩ: that speaks for her, not for every caster). An emblem with few
 * copies leans on the roles of its trait's own units.
 */
import { champById } from '../../data/gameData';
import type { MetaComp } from '../../types/tft';
import { canonicalEmblemId, suitsEmblemDamage, type EmblemRules } from './emblem-rules';

export const HOLDER_FIT = {
  /** Below this the unit is the wrong holder: no suggestion puts the emblem there */
  wrong: 0.25,
  /** From this on the emblem's own bonus is well spent on the unit */
  good: 0.5,
  /** Copies the prior (roles of the trait's own units) weighs */
  priorCopies: 30,
  /** Largest part of an emblem's copies one unit counts for in its role's share */
  unitCap: 0.1,
  /** A unit with this share of the copies (and minUnitCopies) is a holder players chose, whatever its role */
  unitShare: 0.1,
  minUnitCopies: 8,
} as const;

/** 0 = tank, 1 = fighter, 2 = carry/caster (the set's champion roles) */
export function roleRankOf(champId: string): 0 | 1 | 2 {
  const role = champById.get(champId)?.role;
  if (role === 'ADCarry' || role === 'APCaster') return 2;
  if (role === 'ADFighter' || role === 'APFighter') return 1;
  return 0;
}

const damageCache = new WeakMap<EmblemRules, Map<string, boolean>>();

/** A damage dealer's emblem: none of its trait's own units is a tank (Ngoại Đạo, Đồ Tể, Tốc Kích, Hitmaker) */
export function isDamageEmblem(rules: EmblemRules, emblemId: string): boolean {
  let memo = damageCache.get(rules);
  if (!memo) damageCache.set(rules, (memo = new Map()));
  let damage = memo.get(emblemId);
  if (damage === undefined) {
    const traitId = rules.emblemById.get(emblemId)?.traitId;
    const natives = [...rules.units.values()].filter((unit) => traitId && unit.traitIds.includes(traitId));
    memo.set(emblemId, (damage = natives.length > 0 && natives.every((unit) => roleRankOf(unit.id) > 0)));
  }
  return damage;
}

export type HolderFit = (emblemId: string, champId: string) => number;

const NO_POOL: readonly MetaComp[] = [];
const cache = new WeakMap<EmblemRules, WeakMap<readonly MetaComp[], HolderFit>>();

/** The fit table of a pool, built once per payload; without a pool, the prior alone */
export function holderFitOf(rules: EmblemRules, pool: readonly MetaComp[] = NO_POOL): HolderFit {
  let byPool = cache.get(rules);
  if (!byPool) cache.set(rules, (byPool = new WeakMap()));
  const hit = byPool.get(pool);
  if (hit) return hit;

  const copies = new Map<string, Map<string, number>>();
  for (const comp of pool) {
    for (const use of comp.emblemUse ?? []) {
      const emblemId = typeof use?.itemId === 'string' ? canonicalEmblemId(rules, use.itemId) : undefined;
      if (!emblemId) continue;
      const units = copies.get(emblemId) ?? new Map<string, number>();
      copies.set(emblemId, units);
      for (const holder of use.holders ?? []) {
        if (!holder || !rules.units.has(holder.unitId) || !(holder.copies > 0)) continue;
        units.set(holder.unitId, (units.get(holder.unitId) ?? 0) + holder.copies);
      }
    }
  }

  const tables = new Map<string, { role: number[]; units: Map<string, number>; total: number }>();
  for (const emblem of rules.emblems) {
    const units = copies.get(emblem.id) ?? new Map<string, number>();
    const total = [...units.values()].reduce((sum, n) => sum + n, 0);
    const natives = [...rules.units.values()].filter((unit) => unit.traitIds.includes(emblem.traitId));
    const role = [0, 1, 2].map((r) => (HOLDER_FIT.priorCopies * (natives.filter((unit) => roleRankOf(unit.id) === r).length + 0.25)) / (natives.length + 0.75));
    for (const [unitId, n] of units) role[roleRankOf(unitId)] += Math.min(n, total * HOLDER_FIT.unitCap);
    const top = Math.max(...role);
    tables.set(emblem.id, { role: role.map((n) => n / top), units, total });
  }

  const memo = new Map<string, Map<string, number>>();
  const fit: HolderFit = (emblemId, champId) => {
    let byUnit = memo.get(emblemId);
    if (!byUnit) memo.set(emblemId, (byUnit = new Map()));
    const known = byUnit.get(champId);
    if (known !== undefined) return known;
    const table = tables.get(emblemId);
    let value = 0;
    if (table) {
      // An AP-only / AD-only bonus is wasted on the other damage type, whatever its role wears
      // ...and a damage dealer's on a tank, unless players do give it to that very tank (Ekko, Ấn Ngoại Đạo)
      const tankWithDamage = roleRankOf(champId) === 0 && isDamageEmblem(rules, emblemId);
      const byRole = suitsEmblemDamage(rules, champId, emblemId) && !tankWithDamage ? table.role[roleRankOf(champId)] : 0;
      const worn = table.units.get(champId) ?? 0;
      const byPlayers = worn >= HOLDER_FIT.minUnitCopies ? Math.min(1, worn / table.total / HOLDER_FIT.unitShare) : 0;
      // The tank is the holder of last resort: it opens the tier, a damage dealer on the board uses the bonus too
      value = Math.max(byRole, tankWithDamage ? byPlayers * HOLDER_FIT.good : byPlayers);
    }
    byUnit.set(champId, value);
    return value;
  };
  byPool.set(pool, fit);
  return fit;
}
