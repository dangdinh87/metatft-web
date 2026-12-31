/**
 * The search behind Emblem Lab's suggested comps: from one real lineup (a frame), the best board that makes every picked
 * emblem do something, a few swaps away (emblem-autobuild.ts says how it is scored and why).
 *
 * It scores a few thousand boards per pick on a phone, so a board is a bitmask over the frame's local units: 0–7 the
 * lineup's, then the units tried in.
 */
import { compItemUsage, ITEM_HIT_SHARE, namedHolders } from '../../components/comps/comp-item-signals';
import { compNamedUnits } from '../../components/comps/comp-lineup';
import { rankCarries } from '../clustering/comp-real-carry';
import type { MetaComp } from '../../types/tft';
import { AUTOBUILD, AUTOBUILD_WEIGHTS as W } from './emblem-autobuild-config';
import { fastRules, MAX_COUNT, presenceOf, shrunkAvgPlace, tierOf, type AutoBuildEvidence, type FastRules } from './emblem-autobuild-evidence';
import { itemWeight, starsOnArrival, unitOfComp, type Slot } from './emblem-autobuild-frames';
import { HOLDER_FIT, isDamageEmblem, roleRankOf, type HolderFit } from './emblem-holder-fit';
import { canonicalEmblemId, itemSlotsOf, ITEM_SLOTS, unitDamage, type EmblemRules } from './emblem-rules';
import { unlockNeedOf, type UnlockNeed } from './emblem-unlock';
import type { EmblemDefinition } from './types';

/** What a picked copy does on the level-8 board */
export type AutoCopyEffect = 'breakpoint' | 'own' | 'none';

export interface AutoSwap {
  outId: string;
  inId: string;
}

/** The search's answer for one frame */
export interface FoundBoard {
  units: Array<Pick<Slot, 'champId' | 'stars' | 'items'>>;
  swaps: AutoSwap[];
  /** Per picked copy: who wears it and what it does */
  copies: Array<{ emblemId: string; holderId: string; effect: AutoCopyEffect }>;
  /** Every copy lifts a tier (some at level 9, with the comp's next unit) or sits where players put it */
  lifts: boolean;
  /** Units that close a waiting copy's tier at level 9: one of them has to join */
  needsAt9: string[];
  score: number;
}

/** What the search reads of the comp, whatever the lineup it starts from */
export interface CompContext {
  rules: EmblemRules;
  fast: FastRules;
  evidence: AutoBuildEvidence;
  fit: HolderFit;
  comp: MetaComp;
  picked: string[];
  base: number;
  emblemTraits: Set<number>;
  presence: Map<string, number>;
  carries: string[];
  /** Units on any real board of the comp: players do unlock them there */
  fielded: Set<string>;
  /** Unit → part of the comp's real level-9 boards it is on */
  atNine: Map<string, number>;
  usedShare: Map<string, number>;
  /** Emblem → who players give it to on this comp, most first */
  wearers: Map<string, string[]>;
  /** The comp's own traits, in the order of its tags */
  named: number[];
  /** Units in the comp's name */
  titleUnits: Set<string>;
}

export function compContext(rules: EmblemRules, evidence: AutoBuildEvidence, fit: HolderFit, comp: MetaComp, picked: string[]): CompContext {
  const fast = fastRules(rules);
  const usedShare = new Map<string, number>();
  const wearers = new Map<string, string[]>();
  for (const [itemId, use] of compItemUsage(comp)) {
    const emblemId = canonicalEmblemId(rules, itemId);
    if (!emblemId || !picked.includes(emblemId)) continue;
    usedShare.set(emblemId, Math.max(usedShare.get(emblemId) ?? 0, use.share));
    if (use.share >= ITEM_HIT_SHARE) wearers.set(emblemId, [...namedHolders(use)]);
  }
  // Then every measured holder, on a comp that rarely uses the emblem too: reading them raised the agreement with OTHER
  // servers' holders from 62% to 75% (54% to 70% on pairs)
  for (const use of comp.emblemUse ?? []) {
    const emblemId = typeof use?.itemId === 'string' ? canonicalEmblemId(rules, use.itemId) : undefined;
    if (!emblemId || !picked.includes(emblemId)) continue;
    const list = wearers.get(emblemId) ?? [];
    const floor = Math.max(AUTOBUILD.wearerCopies, use.copies * AUTOBUILD.wearerShare);
    for (const holder of [...(use.holders ?? [])].sort((a, b) => b.copies - a.copies || a.unitId.localeCompare(b.unitId))) {
      if (holder.copies < floor || list.includes(holder.unitId)) continue;
      // On a comp that rarely uses the emblem, a handful of copies on a unit it is wasted on is no advice (Ấn Dũng Sĩ,
      // a frontliner's, on Ziggs: 6 copies)
      if ((usedShare.get(emblemId) ?? 0) < ITEM_HIT_SHARE && fit(emblemId, holder.unitId) < HOLDER_FIT.wrong) continue;
      list.push(holder.unitId);
    }
    if (list.length) wearers.set(emblemId, list);
  }
  const lineups = (comp.levelBoards ?? []).flatMap((level) => (level.variants ?? []).map((variant) => ({ level: level.level, ...variant })));
  const presence = presenceOf(comp);
  const nines = lineups.filter((lineup) => lineup.level === AUTOBUILD.level + 1);
  const nineGames = nines.reduce((sum, lineup) => sum + lineup.games, 0);
  const atNine = new Map<string, number>();
  for (const lineup of nines) for (const id of lineup.units) if (rules.units.has(id)) atNine.set(id, (atNine.get(id) ?? 0) + lineup.games / nineGames);
  const avgPlace = Number.isFinite(comp.avgPlace) ? comp.avgPlace : 4.5;
  return {
    rules,
    fast,
    evidence,
    fit,
    comp,
    picked,
    base: W.base * (4.5 - shrunkAvgPlace(comp)) - W.weakFrame * Math.max(0, avgPlace - AUTOBUILD.weakFrom),
    emblemTraits: new Set(picked.map((id) => fast.emblemTrait.get(id)!)),
    presence,
    carries: rankCarries({ units: comp.units, bisDeltas: comp.bisDeltas }).map((unit) => unit.champId),
    fielded: new Set([...presence.keys(), ...lineups.flatMap((lineup) => lineup.units)]),
    atNine,
    usedShare,
    wearers,
    named: comp.tags.flatMap((tag) => fast.traitIndex.get(rules.traitByName.get(tag)?.apiName ?? '') ?? []),
    titleUnits: new Set(compNamedUnits(comp)),
  };
}

/** A unit's strength, cost × 3 per star above 1 (AUTOBUILD_WEIGHTS.powerEdge) */
const unitPower = (rules: EmblemRules, champId: string, stars: number) => Math.max(1, rules.units.get(champId)?.cost ?? 1) * 3 ** (stars - 1);

/** Whether the emblem's own bonus is well spent on the unit: one built with items, of the kind that wears it */
export function suitsOwnBonus(rules: EmblemRules, unit: Pick<Slot, 'champId' | 'items'>, emblemId: string, fit: HolderFit): boolean {
  return Boolean(rules.emblemById.get(emblemId)?.ownEffect) && itemWeight(rules, unit.items) >= 2 && fit(emblemId, unit.champId) >= HOLDER_FIT.good;
}

/**
 * Units worth trying in: the emblems' trait units first, then the comp's own flex/option units, then units sharing a
 * multi-unit trait the lineup has on; never one on the lineup or a level-9+ unit
 */
export function candidatesIn(ctx: CompContext, lineup: ReadonlyArray<Pick<Slot, 'champId' | 'stars'>>): string[] {
  const { rules, fast, comp } = ctx;
  const onBoard = new Set(lineup.map((unit) => rules.units.get(unit.champId)?.rosterKey));
  const counts = new Int16Array(fast.traitIds.length);
  for (const unit of lineup) for (const t of fast.unitTraits.get(unit.champId) ?? []) counts[t] += fast.starCounted[t] ? unit.stars : 1;
  const flex = new Set([...(comp.flexUnits ?? []), ...(comp.optionUnits ?? [])].map((unit) => unit.champId));
  const scored: Array<{ id: string; rank: number }> = [];
  for (const unit of rules.units.values()) {
    if (onBoard.has(unit.rosterKey) || unit.lateGame) continue;
    const traits = fast.unitTraits.get(unit.id) ?? [];
    const emblem = traits.filter((t) => ctx.emblemTraits.has(t)).length;
    const shared = traits.filter((t) => tierOf(fast, t, counts[t]) > 0 && rules.traits.get(fast.traitIds[t])!.breakpoints.length > 1).length;
    if (!emblem && !flex.has(unit.id) && !shared) continue;
    scored.push({ id: unit.id, rank: 4 * emblem + 2 * Number(flex.has(unit.id)) + shared + ctx.evidence.unitEdge(unit.id) });
  }
  return scored.sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id)).slice(0, AUTOBUILD.maxCandidates).map((entry) => entry.id);
}

/** The picked copies and the units that may wear them, as tables over local units (copy i, unit l → i × size + l) */
export interface HolderTables {
  size: number;
  copies: number;
  trait: number[];
  stars: number[];
  /** Item slots each unit's own build fills */
  weight: number[];
  legal: Uint8Array;
  /** Place among players' own holders on this comp, −1: not one */
  wish: Int16Array;
  /** The emblem's own bonus is well spent there */
  ownUse: Uint8Array;
  /** 0..1, 1 for players' own holder */
  suits: Float64Array;
  carryRank: number[];
  power: number[];
}

export function holderTables(
  rules: EmblemRules,
  units: ReadonlyArray<Pick<Slot, 'champId' | 'stars' | 'items'>>,
  picked: readonly string[],
  carries: readonly string[],
  wearers: ReadonlyMap<string, readonly string[]>,
  fit: HolderFit,
): HolderTables {
  const fast = fastRules(rules);
  const size = units.length;
  const tables: HolderTables = {
    size,
    copies: picked.length,
    trait: picked.map((id) => fast.emblemTrait.get(id)!),
    stars: units.map((unit) => unit.stars),
    weight: units.map((unit) => itemWeight(rules, unit.items)),
    legal: new Uint8Array(picked.length * size),
    wish: new Int16Array(picked.length * size),
    ownUse: new Uint8Array(picked.length * size),
    suits: new Float64Array(picked.length * size),
    carryRank: units.map((unit) => (carries.includes(unit.champId) ? carries.indexOf(unit.champId) : 10)),
    power: units.map((unit) => 8 * Math.log(unitPower(rules, unit.champId, unit.stars))),
  };
  picked.forEach((emblemId, i) => {
    const trait = tables.trait[i];
    const wants = wearers.get(emblemId) ?? [];
    units.forEach((unit, l) => {
      const at = i * size + l;
      // Thief's Gloves fill every slot, unless players do give this unit the emblem in their place (Locke, Ấn Ngoại Đạo)
      const gloves = unit.items.some((id) => itemSlotsOf(rules, id) >= ITEM_SLOTS) && !wants.includes(unit.champId);
      tables.legal[at] = Number(!gloves && !(fast.unitTraits.get(unit.champId) ?? []).includes(trait));
      // Players' tank for a damage emblem waits: a damage dealer on this board comes first (Senna before Ekko, Ngoại Đạo)
      const lastResort = roleRankOf(unit.champId) === 0 && isDamageEmblem(rules, emblemId);
      tables.wish[at] = lastResort ? -1 : wants.indexOf(unit.champId);
      tables.ownUse[at] = Number(suitsOwnBonus(rules, unit, emblemId, fit));
      tables.suits[at] = tables.wish[at] >= 0 ? 1 : fit(emblemId, unit.champId);
    });
  });
  return tables;
}

/**
 * Puts each copy on a legal holder among `board` (not in the trait, never two of one trait, ≤ 3 emblems, a Thief's
 * Gloves wearer only when players do so) and writes its local unit to `holders` (−1: nobody can). Lower key first: players' own holder on this
 * comp; an own-bonus emblem on an item holder that uses it (carry order, one bonus per unit first); then the unit the
 * emblem fits best, one with a free slot before one that gives an item up, the stronger one on a tie. A unit that would
 * give up a second finished item comes after all of them.
 */
export function placeCopiesOn(rules: EmblemRules, picked: readonly string[], t: HolderTables, board: readonly number[], starCounted: readonly boolean[], holders: number[]): void {
  const { size, copies } = t;
  holders.fill(-1);
  const rankOf = (i: number) => (board.some((l) => t.wish[i * size + l] >= 0) ? 0 : rules.emblemById.get(picked[i])!.ownEffect ? 1 : 2);
  const ranks = copies > 1 ? picked.map((_, i) => rankOf(i)) : [0];
  for (let rank = 0; rank < 3; rank++) {
    for (let i = 0; i < copies; i++) {
      if (ranks[i] !== rank) continue;
      let best = -1;
      let bestKey = Infinity;
      for (const l of board) {
        const at = i * size + l;
        if (!t.legal[at]) continue;
        let held = 0;
        let twice = false;
        for (let j = 0; j < copies; j++) {
          if (holders[j] !== l) continue;
          held += 1;
          if (t.trait[j] === t.trait[i]) twice = true;
        }
        if (twice || held >= ITEM_SLOTS) continue;
        const full = t.weight[l] + held >= ITEM_SLOTS;
        let key = held && full ? 3000 : 0;
        if (t.wish[at] >= 0) key += t.wish[at];
        else if (t.ownUse[at]) key += 100 + held * 20 + (1 - t.suits[at]) * 60 + t.carryRank[l];
        else {
          key += 1000 + (t.suits[at] < HOLDER_FIT.wrong ? 5000 : 0) + (1 - t.suits[at]) * 150 + (starCounted[t.trait[i]] ? (3 - t.stars[l]) * 100 : 0)
            + Number(full) * 40 + Number(t.weight[l] >= 2) * 20 - t.power[l];
        }
        if (key < bestKey) {
          bestKey = key;
          best = l;
        }
      }
      holders[i] = best;
    }
  }
}

/** What a copy does where it sits: its trait at `count` with the copy, which adds `adds` to it */
export function copyEffect(fast: FastRules, rule: EmblemDefinition, t: number, count: number, adds: number, ownUse: boolean): AutoCopyEffect {
  const now = tierOf(fast, t, count);
  if (now > tierOf(fast, t, count - adds)) return 'breakpoint';
  // Hitmaker's Big Shot, Quản Lý's Spotlight: a bonus made of the trait does nothing while the trait is off
  return ownUse && !(rule.ownNeedsTrait && now === 0) ? 'own' : 'none';
}

interface Node {
  mask: number;
  board: number[];
  /** Pairs of local units: out, in */
  swaps: number[];
  /** Trait counts without the emblems */
  counts: Int16Array;
  score: number;
  valid: boolean;
  lifts: boolean;
  /** FoundBoard.needsAt9 */
  joining: string[];
}

const capped = (n: number) => (n > MAX_COUNT ? MAX_COUNT : n);

/** Best board one frame reaches; undefined when no copy placement there does something */
export function searchFrame(ctx: CompContext, lineup: readonly Slot[], allowEven: boolean): FoundBoard | undefined {
  const { rules, fast, evidence, picked, fit } = ctx;
  const size = lineup.length;
  const units = [
    ...lineup.map(({ champId, stars, items }) => ({ champId, stars, items })),
    ...candidatesIn(ctx, lineup).map((champId) => ({ champId, ...arriving(ctx, champId) })),
  ];
  const total = units.length;
  const tables = holderTables(rules, units, picked, ctx.carries, ctx.wearers, fit);
  const traits = units.map((unit) => fast.unitTraits.get(unit.champId) ?? []);
  const role = units.map((unit) => roleRankOf(unit.champId));
  const dealer = units.map((unit) => unitDamage(unit.champId));
  const five = units.map((unit) => (rules.units.get(unit.champId)?.cost ?? 0) >= 5);
  const presence = units.map((unit) => ctx.presence.get(unit.champId) ?? 0);
  const conflict = units.map((unit) => {
    const key = rules.units.get(unit.champId)?.rosterKey;
    return units.reduce((mask, other, m) => (rules.units.get(other.champId)?.rosterKey === key ? mask | (1 << m) : mask), 0);
  });
  // The lineup's item holders (the comp's carries and main tank) never leave, a Thief's Gloves wearer among them, nor a
  // unit the comp is named after: the row carries the comp's name
  const locked = units.map((unit, l) => l < size && (tables.weight[l] >= 2 || ctx.titleUnits.has(unit.champId)));
  const forEmblems = traits.map((list) => list.some((t) => ctx.emblemTraits.has(t)));
  const add = (l: number, t: number) => (fast.starCounted[t] ? units[l].stars : 1);
  const baseline = new Int16Array(fast.traitIds.length);
  for (let l = 0; l < size; l++) for (const t of traits[l]) baseline[t] += add(l, t);
  // The trait the comp is named after first: no swap lowers its tier
  const main = ctx.named.find((t) => fast.isTeam[t] && tierOf(fast, t, baseline[t]) > 0);
  const core = new Set([...ctx.named, ...(fast.unitTraits.get(ctx.carries[0]) ?? [])]);
  const identity = new Set(ctx.named);
  const rule = picked.map((id) => rules.emblemById.get(id)!);
  const damage = picked.map((id) => isDamageEmblem(rules, id));
  const used = picked.map((id) => (ctx.usedShare.get(id) ?? 0) >= ITEM_HIT_SHARE);
  const wearsIt = picked.map((id) => {
    const wants = ctx.wearers.get(id) ?? [];
    return units.reduce((mask, unit, l) => (wants.includes(unit.champId) ? mask | (1 << l) : mask), 0);
  });
  const topWearer = picked.map((id) => (ctx.wearers.get(id) ?? []).map((unitId) => units.findIndex((unit, l) => l < size && unit.champId === unitId)).find((l) => l >= 0) ?? -1);
  const next = [...ctx.atNine].filter(([, share]) => share >= AUTOBUILD.nineShare).map(([id]) => ({
    id,
    rosterKey: rules.units.get(id)!.rosterKey,
    traits: fast.unitTraits.get(id) ?? [],
    stars: unitOfComp(rules, ctx.comp, id).stars,
  }));
  const unlock = unlockCheck(ctx, units, traits);

  const holders = picked.map(() => -1);
  const heldBy = new Uint8Array(total);
  const counts = new Int16Array(fast.traitIds.length);
  const effects = new Array<AutoCopyEffect>(picked.length).fill('none');

  /** Somebody on the board the tier of trait t is for (EmblemTraitRule.use) */
  const hasUser = (t: number, board: readonly number[]): boolean => {
    const { use, damage: kind } = rules.traits.get(fast.traitIds[t])!;
    if (use === 'team' && !kind) return true;
    return board.some((l) => {
      if (tables.weight[l] < 2 || (kind && (dealer[l] !== kind || role[l] === 0))) return false;
      if (use === 'team') return true;
      const member = traits[l].includes(t) || holders.some((h, i) => h === l && tables.trait[i] === t);
      return member && (use === 'holders' || role[l] > 0);
    });
  };

  /**
   * Units of `among` (default: those on most of the comp's real level-9 boards) that lift copy i's trait past the tier
   * the comp had there, without making another copy's tier come by itself
   */
  const closing = (i: number, node: Node, among: readonly string[] | undefined): string[] => {
    const adds = (unit: (typeof next)[number], t: number) => (unit.traits.includes(t) ? (fast.starCounted[t] ? unit.stars : 1) : 0);
    return next.filter((unit) => {
      const t = tables.trait[i];
      const more = adds(unit, t);
      if (!more || (among && !among.includes(unit.id)) || node.board.some((l) => rules.units.get(units[l].champId)?.rosterKey === unit.rosterKey)) return false;
      if (tierOf(fast, t, counts[t] + more) <= tierOf(fast, t, baseline[t] + more)) return false;
      return holders.every((l, j) => {
        const other = tables.trait[j];
        if (l < 0 || j === i || !adds(unit, other)) return true;
        const n = counts[other] + adds(unit, other);
        return tierOf(fast, other, n) > tierOf(fast, other, n - add(l, other));
      });
    }).map((unit) => unit.id);
  };

  const evaluate = (node: Node): void => {
    const { board, swaps } = node;
    placeCopiesOn(rules, picked, tables, board, fast.starCounted, holders);
    counts.set(node.counts);
    heldBy.fill(0);
    holders.forEach((l, i) => {
      if (l < 0) return;
      heldBy[l] += 1;
      counts[tables.trait[i]] += add(l, tables.trait[i]);
    });
    let score = ctx.base;
    let valid = true;
    let lifts = true;

    // The emblems' traits count in full. Another trait counts what the swaps lose, and what they open when a unit that
    // brings it is there for the emblems (one of their traits): Mel's R&B next to her Pháp Sư. A swap made only to open
    // other traits stays unrewarded: a swap is there to make the copies work, never to "improve" a real comp on paper
    let opened = 0n;
    for (let s = 1; s < swaps.length; s += 2) if (forEmblems[swaps[s]]) for (const t of traits[swaps[s]]) opened |= 1n << BigInt(t);
    for (let t = 0; t < counts.length; t++) {
      if (counts[t] === baseline[t]) continue;
      const delta = evidence.valueAt[t][capped(counts[t])] - evidence.valueAt[t][capped(baseline[t])];
      if (delta <= 0) score += delta;
      else if ((ctx.emblemTraits.has(t) || (opened >> BigInt(t)) & 1n) && hasUser(t, board)) score += delta;
      if (counts[t] < baseline[t] && fast.isTeam[t]) {
        const lost = fast.tierRank[t][capped(baseline[t])] - fast.tierRank[t][capped(counts[t])];
        score -= lost * (core.has(t) ? W.lostCore : W.lostSide);
        if (lost && t === main) valid = false;
      }
    }

    // Units that may close a waiting copy's tier at level 9: one seat, so the same one for every copy that waits
    let joining: string[] | undefined;
    for (let i = 0; i < picked.length; i++) {
      const l = holders[i];
      const t = tables.trait[i];
      const at = i * total + l;
      const now = tierOf(fast, t, counts[t]);
      const before = tierOf(fast, t, baseline[t]);
      const first = picked.indexOf(picked[i]) === i;
      // Players do it: this comp often has the emblem, on this very unit
      const played = l >= 0 && used[i] && Boolean(wearsIt[i] & (1 << l));
      effects[i] = l < 0 ? 'none' : copyEffect(fast, rule[i], t, counts[t], add(l, t), Boolean(tables.ownUse[at]));
      const waits = l >= 0 && effects[i] !== 'breakpoint' ? closing(i, node, joining) : [];
      if (waits.length) joining = waits;
      // A native of the trait swapped out for the copy: the comp stands on the tier it already had (Ngoại Đạo Qiyana
      // −Aurora +Kai'Sa wearing Ấn Ngoại Đạo: 4 before, 4 after). A wasted emblem, unless players do just that here:
      // the emblem stands in for a weak native of True Damage 5, the trait's last tier
      if ((effects[i] === 'none' && !waits.length) || (effects[i] === 'breakpoint' && now <= before && !allowEven && !played)) {
        valid = false;
        score -= W.deadFlat + W.deadPerMissing * (l >= 0 ? missingForNextTier(rules, fast, t, counts[t]) : 3);
        continue;
      }
      // Players' own holder costs nothing; a damage emblem on a tank opens the tier and wastes the rest
      if (tables.suits[at] < HOLDER_FIT.wrong) {
        valid = false;
        score -= W.wrongHolder;
      }
      score -= W.misfit * (1 - tables.suits[at]);
      if (damage[i] && role[l] === 0) score -= W.damageOnTank;
      // A tier the holder carries alone (Heartsteel 1 from the emblem on Jinx) is a stat stick too
      if (effects[i] === 'breakpoint' && counts[t] !== add(l, t)) {
        if (!hasUser(t, board)) score += W.noUser;
        else if (now > before) {
          score += W.liftBonus;
          if (first && before === 0) score += W.newTrait;
          if (first && identity.has(t)) score += W.identityBonus;
        }
      } else if (waits.length) {
        // The page draws the level-9 board: the comp's next unit closes the tier there (Smeech, Ấn Đồ Tể on Jhin)
        score += W.liftBonus / 2;
        if (first && before === 0) score += W.newTrait;
        if (first && identity.has(t)) score += W.identityBonus / 2;
        if (effects[i] === 'none') score += W.idleAtEight;
      } else if (!played) {
        score += W.ownBonus;
        lifts = false;
      }
      if (first && used[i] && (wearsIt[i] & node.mask || waits.length || !ctx.wearers.has(picked[i]))) score += W.usedBonus;
    }
    node.joining = joining ?? [];
    for (const l of board) {
      if (!heldBy[l]) continue;
      const lost = tables.weight[l] + heldBy[l] - ITEM_SLOTS;
      if (lost >= 2) score -= lost >= 3 ? W.threeItemsLost : W.twoItemsLost;
    }
    for (let s = 0; s < swaps.length; s += 2) {
      const [gone, into] = [swaps[s], swaps[s + 1]];
      score -= W.swapBase + W.swapPresence * presence[gone] + (topWearer.includes(gone) ? W.wearerOut : 0);
      // Stronger unit in: credited for a unit there for the emblems; a weaker one always costs (never a reason to swap)
      const power = (tables.power[into] - tables.power[gone]) / 8;
      score += W.powerEdge * (forEmblems[into] ? power : Math.min(0, power));
    }
    let fives = 0;
    let tanks = 0;
    for (const l of board) {
      if (five[l]) fives += 1;
      if (role[l] === 0) tanks += 1;
    }
    score -= W.extraFiveCost * Math.max(0, fives - AUTOBUILD.maxFiveCosts) + W.missingTank * Math.max(0, W.minTanks - tanks);
    node.score = score;
    node.lifts = lifts;
    node.valid = valid && unlock(node, holders, tables.trait);
  };

  const root: Node = { mask: (1 << size) - 1, board: lineup.map((_, l) => l), swaps: [], counts: baseline, score: 0, valid: false, lifts: false, joining: [] };
  const better = (node: Node, than: Node | undefined) => node.valid && (!than || Number(node.lifts) > Number(than.lifts) || (node.lifts === than.lifts && node.score > than.score));
  evaluate(root);
  let best = root.valid ? root : undefined;
  let beam = [root];
  const seen = new Set([root.mask]);
  const maxSwaps = AUTOBUILD.maxSwaps + Number(new Set(picked).size >= 3);
  for (let step = 0; step < maxSwaps && beam.length; step++) {
    const found: Node[] = [];
    for (const from of beam) {
      for (const gone of from.board) {
        if (locked[gone]) continue;
        const rest = from.mask & ~(1 << gone);
        for (let into = size; into < total; into++) {
          const mask = rest | (1 << into);
          if (rest & conflict[into] || seen.has(mask)) continue;
          seen.add(mask);
          const node: Node = {
            mask,
            board: [...from.board.filter((l) => l !== gone), into],
            swaps: [...from.swaps, gone, into],
            counts: Int16Array.from(from.counts),
            score: 0,
            valid: false,
            lifts: false,
            joining: [],
          };
          for (const t of traits[gone]) node.counts[t] -= add(gone, t);
          for (const t of traits[into]) node.counts[t] += add(into, t);
          evaluate(node);
          if (better(node, best)) best = node;
          found.push(node);
        }
      }
    }
    beam = found.sort((a, b) => b.score - a.score).slice(0, AUTOBUILD.beam);
  }
  if (!best) return undefined;
  evaluate(best);
  return {
    units: best.board.map((l) => units[l]),
    swaps: Array.from({ length: best.swaps.length / 2 }, (_, s) => ({ outId: units[best.swaps[2 * s]].champId, inId: units[best.swaps[2 * s + 1]].champId })),
    copies: picked.map((emblemId, i) => ({ emblemId, holderId: units[holders[i]].champId, effect: effects[i] })),
    lifts: best.lifts,
    needsAt9: best.joining,
    score: best.score,
  };
}

/** A unit from the comp's own listed board comes with its items and stars, any other bare at the stars it is bought at */
function arriving(ctx: CompContext, champId: string): Pick<Slot, 'stars' | 'items'> {
  const own = unitOfComp(ctx.rules, ctx.comp, champId);
  return own.items.length ? own : { stars: starsOnArrival(ctx.rules, champId), items: [] };
}

/** Units still missing for trait t to reach its next tier at `count` */
function missingForNextTier(rules: EmblemRules, fast: FastRules, t: number, count: number): number {
  const next = rules.traits.get(fast.traitIds[t])?.breakpoints.find((bp) => bp > count);
  return next === undefined ? 3 : next - count;
}

/**
 * Whether the swaps leave every locked unit a way to be unlocked: a unit swapped in, unless the comp's own boards field
 * it, meets its condition on the board (emblem holders count); no unit there loses its condition to a unit swapped out
 * (Akali in for Kennen, the third True Damage unit Akali waits for).
 */
function unlockCheck(ctx: CompContext, units: ReadonlyArray<Pick<Slot, 'champId' | 'stars'>>, traits: readonly number[][]) {
  const { rules, fast } = ctx;
  interface Local {
    need: UnlockNeed;
    traits: number[];
    units: number[];
  }
  const needs = units.map(({ champId }): Local | undefined => {
    const need = unlockNeedOf(rules, champId);
    return need && {
      need,
      traits: 'traitIds' in need ? need.traitIds.flatMap((id) => fast.traitIndex.get(id) ?? []) : [],
      units: 'ids' in need ? units.flatMap((unit, l) => (need.ids.includes(unit.champId) ? [l] : [])) : [],
    };
  });
  return (node: Node, holders: readonly number[], emblemTrait: readonly number[]): boolean => {
    if (!node.swaps.length) return true;
    const outs = node.swaps.filter((_, s) => s % 2 === 0);
    const met = (self: number, board: readonly number[]): boolean => {
      const { need, traits: wanted, units: friends } = needs[self]!;
      if (need.kind === 'never') return false;
      if (need.kind === 'units') return friends.some((l) => board.includes(l));
      const among = (t: number) => board.filter((l) => l !== self && (traits[l].includes(t) || holders.some((h, i) => h === l && emblemTrait[i] === t)));
      if (need.kind === 'active') return wanted.some((t) => tierOf(fast, t, among(t).length) > 0);
      const members = [...new Set(wanted.flatMap(among))];
      return (need.kind === 'stars' ? members.reduce((sum, l) => sum + units[l].stars, 0) : members.length) >= need.n;
    };
    for (const l of node.board) {
      if (!needs[l] || met(l, node.board)) continue;
      const cameIn = node.swaps.some((unit, s) => s % 2 === 1 && unit === l);
      if ((cameIn && !ctx.fielded.has(units[l].champId)) || met(l, [...node.board, ...outs])) return false;
    }
    return true;
  };
}
