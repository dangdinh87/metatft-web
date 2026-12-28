/**
 * Which comps suit an augment, for every general augment of the set. Riot's match data carries no augments, so this is
 * read from the boards instead: src/data/augment-gives-set19.json says what each augment gives (a component, free
 * rolls, XP, an emblem, a bonus for the back row…) and one rule per kind says which boards can use it. The units and
 * items named as the reason come off the comp's live board, so a comp that changes changes its own reason.
 * Trait and hero augments are not here: the comps running that trait or champion answer for them.
 * scripts/test-augment-fit.ts fails when an augment of the set is in neither group.
 */
import gives from '../data/augment-gives-set19.json';
import { calculateSynergies, champById, itemById } from '../data/gameData';
import type { BoardUnit, MetaComp } from '../types/tft';
import { augmentPickReason, type AugmentPick } from './augment-comps';

interface Gives {
  gives: string;
  /** components, items, champions: what is handed out */
  ids?: string[];
  /** copies: the champion costs they apply to */
  costs?: number[];
}

type Fit = Omit<AugmentPick, 'comp'> & { score: number };

const GIVES = gives as Record<string, Gives>;
const NAMED = 3;
/** Emblems in one board out of six: the comp has a place for one, not a stray copy */
const EMBLEM_SHARE = 1 / 6;

const costOf = (u: BoardUnit) => champById.get(u.champId)?.cost ?? 0;
const roleOf = (u: BoardUnit) => champById.get(u.champId)?.role ?? '';
const kindOf = (u: BoardUnit) => champById.get(u.champId)?.roleLabelEn ?? '';
const isTank = (u: BoardUnit) => roleOf(u) === 'Tank';
const ids = (units: readonly BoardUnit[]) => [...new Set(units.map((u) => u.champId))].slice(0, NAMED);

/** Most items first, then stars, then cost: the units a player builds the comp around */
const byWeight = (units: readonly BoardUnit[]) =>
  [...units].sort((a, b) => b.items.length - a.items.length || b.stars - a.stars || costOf(b) - costOf(a));

/** `units` when at least `min` of them answer the augment */
const group = (why: AugmentPick['why'], units: readonly BoardUnit[], min = 1): Fit | null => {
  const named = [...new Set(units.map((u) => u.champId))];
  return named.length >= min ? { why, units: ids(byWeight(units)), score: named.length } : null;
};

const activeTraits = (comp: MetaComp) => calculateSynergies(comp.units).filter((s) => s.style > 0 && !s.trait.apiName.endsWith('_UniqueTrait'));

function readFit(g: Gives, comp: MetaComp): Fit | null {
  const units = byWeight(comp.units);
  const holders = units.filter((u) => u.items.length > 0);
  const threeStars = holders.filter((u) => u.stars === 3);
  const lastLevel = /^Fast (\d+)$/.exec(comp.playstyle)?.[1];

  switch (g.gives) {
    case 'components': {
      const made = (u: BoardUnit) => [...new Set(u.items)].filter((i) => itemById.get(i)?.category !== 'emblem' && itemById.get(i)?.composition?.some((c) => g.ids!.includes(c)));
      const total = holders.reduce((n, u) => n + u.items.filter((i) => made(u).includes(i)).length, 0);
      const best = [...holders].sort((a, b) => made(b).length - made(a).length)[0];
      // Nearly every board holds one or two: it suits the comps built on the component
      if (!best || made(best).length < 2 || total < (g.ids!.length > 1 ? 6 : 3)) return null;
      const items = made(best);
      const from = g.ids!.filter((c) => items.some((i) => itemById.get(i)?.composition?.includes(c)));
      return { why: 'builds', units: [best.champId], items, from, score: total };
    }
    case 'items': {
      const held = g.ids!.filter((i) => holders.some((u) => u.items.includes(i)));
      if (held.length) return { why: 'holds', units: ids(holders.filter((u) => u.items.includes(held[0]))), items: [held[0]], score: 1 + held.length };
      const use = (comp.artifactUse ?? []).find((a) => g.ids!.includes(a.itemId) && a.holders?.length);
      return use ? { why: 'withArtifact', units: [use.holders[0].champId], items: [use.itemId], score: use.share } : null;
    }
    case 'emblems': {
      const use = (comp.emblemUse ?? []).filter((e) => e.holders?.length).sort((a, b) => b.share - a.share);
      const share = use.reduce((n, e) => n + e.share, 0);
      return share >= EMBLEM_SHARE ? { why: 'withEmblem', units: [use[0].holders[0].unitId], items: [use[0].itemId], score: share } : null;
    }
    case 'artifacts': {
      const use = (comp.artifactUse ?? []).filter((a) => a.itemId.startsWith('DA_Artifact_') && a.holders?.length).sort((a, b) => b.share - a.share);
      return use.length ? { why: 'withArtifact', units: [use[0].holders[0].champId], items: [use[0].itemId], score: use.reduce((n, a) => n + a.share, 0) } : null;
    }
    case 'rolls':
      return group('rolls', threeStars, 2);
    case 'copies':
      return group('copies', threeStars.filter((u) => g.costs!.includes(costOf(u))));
    case 'rolls8':
      return lastLevel === '8' ? group('roll8', holders.filter((u) => costOf(u) === 4)) : null;
    case 'gold':
      return lastLevel === '8' ? group('level8', holders.filter((u) => costOf(u) === 4)) : null;
    case 'xp': {
      const fit = lastLevel ? group('levels', holders.filter((u) => costOf(u) >= (lastLevel === '9' ? 5 : 4))) : null;
      return fit && { ...fit, n: Number(lastLevel), score: 1 };
    }
    case 'threeCosts':
      return group('threeCosts', units.filter((u) => costOf(u) === 3), 4);
    case 'fourCosts':
      return group('fourCosts', units.filter((u) => costOf(u) === 4), 4);
    case 'fiveCosts':
      return group('fiveCosts', units.filter((u) => costOf(u) === 5), 2);
    case 'unlocks':
      return group('unlocks', units.filter((u) => champById.get(u.champId)?.unlockCondition), 4);
    case 'frontline': {
      const carry = holders.find((u) => !isTank(u));
      const fit = group('front', units.filter((u) => isTank(u) && u.row <= 1), 4);
      return fit && carry ? { ...fit, carry: carry.champId } : null;
    }
    case 'firstRow':
      return group('firstRow', units.filter((u) => u.row === 0), 4);
    case 'frontRows':
      return group('frontRows', units.filter((u) => u.row <= 1), 5);
    case 'backRow':
      return group('back', holders.filter((u) => u.row === 3 && !isTank(u)), 3);
    case 'attack':
      return group('attack', holders.filter((u) => !isTank(u) && kindOf(u).startsWith('Attack')), 3);
    case 'magic':
      return group('magic', holders.filter((u) => !isTank(u) && kindOf(u).startsWith('Magic')), 3);
    case 'marksmen':
      return group('marksmen', holders.filter((u) => /Marksman$/.test(kindOf(u))));
    case 'fighters':
      return group('fighters', units.filter((u) => /(Fighter|Assassin)$/.test(kindOf(u))), 3);
    case 'longFight': {
      // Items that keep growing through the fight
      const growing = ['TFT_Item_GuinsoosRageblade', 'TFT_Item_ArchangelsStaff', 'TFT_Item_TitansResolve'];
      const unit = holders.find((u) => u.items.some((i) => growing.includes(i)));
      return unit ? { why: 'long', units: [unit.champId], items: [unit.items.find((i) => growing.includes(i))!], score: 1 } : null;
    }
    case 'traits': {
      const n = activeTraits(comp).length;
      return n >= 8 ? { why: 'traits', units: [], n, score: n } : null;
    }
    case 'bronze': {
      const n = activeTraits(comp).filter((s) => s.style === 1).length;
      return n >= 6 ? { why: 'bronze', units: [], n, score: n } : null;
    }
    case 'oneTrait': {
      // Champions, not the trait's own count: K/DA counts star levels
      const [top] = activeTraits(comp)
        .map(({ trait }) => ({ trait, n: new Set(units.filter((u) => champById.get(u.champId)?.traits.includes(trait.name)).map((u) => u.champId)).size }))
        .sort((a, b) => b.n - a.n);
      return top && top.n >= 5 ? { why: 'oneTrait', units: [], n: top.n, trait: top.trait.apiName, score: top.n } : null;
    }
    case 'champions':
      return group('fits', units.filter((u) => g.ids!.includes(u.champId)));
    default:
      return null;
  }
}

/** Every comp can use it (random rewards, flat stats): nothing on a board sets one apart */
export const suitsAnyComp = (augmentId: string): boolean => GIVES[augmentId]?.gives === 'anything';

/** A general augment, sorted into this file; trait and hero augments are not */
export const isGeneralAugment = (augmentId: string): boolean => Boolean(GIVES[augmentId]);

// Many augments share a rule: each is read once per comp
const cache = new WeakMap<MetaComp, Map<string, Fit | null>>();

/** Why the comp suits this augment, or null when its board gives no reason */
export function augmentFit(augmentId: string, comp: MetaComp): Fit | null {
  const g = GIVES[augmentId];
  if (!g || g.gives === 'anything') return null;
  let byRule = cache.get(comp);
  if (!byRule) cache.set(comp, (byRule = new Map()));
  const key = JSON.stringify(g);
  if (!byRule.has(key)) byRule.set(key, readFit(g, comp));
  return byRule.get(key)!;
}

/** Comps shown for one augment */
const GENERAL_COMPS = 4;
/** What the closest match is worth against a comp that finishes higher, in places: a comp averaging 5th is no advice */
const CLOSENESS_PLACES = 0.4;

/** The comps that suit it: strong comps first, moved up by how closely they match; for an any-comp augment, the strongest */
export function compsForAugment(augmentId: string, comps: readonly MetaComp[], limit: number): Array<{ comp: MetaComp; fit: Fit | null }> {
  const pool = comps.filter((c) => !c.lowSample && !c.offbeat && c.avgPlace > 0);
  if (suitsAnyComp(augmentId)) return [...pool].sort((a, b) => a.avgPlace - b.avgPlace).slice(0, limit).map((comp) => ({ comp, fit: null }));
  const found = pool.map((comp) => ({ comp, fit: augmentFit(augmentId, comp) })).filter((x): x is { comp: MetaComp; fit: Fit } => Boolean(x.fit));
  const closest = Math.max(...found.map((x) => x.fit.score));
  const rank = (x: { comp: MetaComp; fit: Fit }) => x.comp.avgPlace - (CLOSENESS_PLACES * x.fit.score) / closest;
  return found.sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}

/**
 * The comps shown for a general augment, one list for its page, the server render and Choncc: the hand-kept ones, then
 * those whose board can use what it gives. A guide's own picks are left behind: they kept naming comps that have since
 * dropped to B and C.
 */
export function generalAugmentComps(augmentId: string, comps: readonly MetaComp[], limit = GENERAL_COMPS): MetaComp[] {
  const kept = comps.filter((c) => augmentPickReason(augmentId, c)).sort((a, b) => a.avgPlace - b.avgPlace);
  const fitting = compsForAugment(augmentId, comps, limit).map((x) => x.comp);
  return [...new Set([...kept, ...fitting])].slice(0, limit);
}

/** Every general augment the comp suits (the comp search) */
export const augmentsSuiting = (comp: MetaComp): string[] => Object.keys(GIVES).filter((id) => augmentFit(id, comp));
