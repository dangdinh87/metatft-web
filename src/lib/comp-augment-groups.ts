/**
 * Which augments a comp wants, by KIND and with the reason read off its board ("7 món trong đội ghép từ Kiếm B.F."),
 * for every comp (owner 01/01/2027: "nghiên cứu lõi"). A player is offered 3 of 361 augments, so a kind with examples
 * says more than a short list of names.
 *
 * Riot's match data carries no augments: which kinds fit is a rule over the board (augment-fit.ts), and which of the
 * fitting ones come first is src/data/augment-weights-set19.json, learned over all published guides by
 * scripts/build-augment-weights.ts. No weight belongs to one comp, so a comp no guide covers is ranked the same way.
 */
import gives from '../data/augment-gives-set19.json';
import weights from '../data/augment-weights-set19.json';
import { compCarouselPriority } from '../components/comps/ItemBagOptimizer';
import { augmentById, calculateSynergies, champById, itemById, tftData } from '../data/gameData';
import type { BoardUnit, MetaComp } from '../types/tft';
import { augmentFit } from './augment-fit';
import { augmentOwner } from './augment-owner';

export type CompAugmentKind =
  | 'component' | 'items' | 'artifacts' | 'emblems' | 'stars' | 'level' | 'fiveCosts' | 'fourCosts' | 'threeCosts'
  | 'front' | 'back' | 'attack' | 'magic' | 'trait';

export interface CompAugmentGroup {
  kind: CompAugmentKind;
  /** Best first, one per family (I / II / + are one family) */
  augmentIds: string[];
  /** Units the reason names */
  units: string[];
  /** component: items made from it · level: the level · costs, trait: how many champions */
  n?: number;
  component?: string;
  trait?: string;
  /** items, artifacts, emblems: what goes to whom */
  handed?: Array<{ itemId: string; champId: string }>;
}

interface Gives {
  gives: string;
  ids?: string[];
}
export interface AugmentCandidate extends Omit<CompAugmentGroup, 'augmentIds'> {
  id: string;
  /** Rows of the block: candidates with the same key share a reason */
  key: string;
  /** trait: 1 for the comp's biggest trait, less for smaller ones */
  share: number;
}

const GIVES = gives as Record<string, Gives>;
const WEIGHTS = weights as Record<string, number>;
const NAMED = 3;
/** A component in fewer items than this is on every board: no reason to pick an augment for it */
const MIN_COMPONENT = 3;
/** A trait on half as many champions as the comp's main one still counts as what the comp is built on, never under 3 */
const MIN_TRAIT_SHARE = 0.5;
const MIN_TRAIT_UNITS = 3;

/** Which row a rule of augment-fit.ts belongs to. Left out: rules no board reason can be said for in one line */
const KIND_OF: Record<string, CompAugmentKind> = {
  items: 'items', artifacts: 'artifacts', emblems: 'emblems', rolls: 'stars', copies: 'stars', gold: 'level', xp: 'level', rolls8: 'level',
  fiveCosts: 'fiveCosts', fourCosts: 'fourCosts', threeCosts: 'threeCosts', frontline: 'front', firstRow: 'front', frontRows: 'front',
  backRow: 'back', attack: 'attack', magic: 'magic',
};

/** "Thợ Rèn Kiếm", "Thợ Rèn Kiếm II": the same augment in another amount */
export const augmentFamily = (id: string): string => id.replace(/(_Gold|_Silver|_Prismatic|PlusPlus|Plus|\+|I{1,3}|\d)+$/, '').toLowerCase();

/** The component to take first in "Đi chợ nên lấy" that is in enough of the comp's items, and in how many of them: the
 *  two sit on one screen, and the one in most items is not always the one the carry waits for (14 of 98 comps) */
function mainComponent(comp: MetaComp): { id: string; n: number } | null {
  const count = new Map<string, number>();
  for (const itemId of comp.units.flatMap((u) => u.items)) {
    const item = itemById.get(itemId);
    if (!item || item.category === 'emblem') continue;
    for (const c of new Set(item.composition ?? [])) count.set(c, (count.get(c) ?? 0) + 1);
  }
  const id = compCarouselPriority(comp).find((c) => (count.get(c) ?? 0) >= MIN_COMPONENT);
  return id ? { id, n: count.get(id)! } : null;
}

const unique = (ids: readonly string[]) => [...new Set(ids)];

/** Champions of the comp with this trait */
function traitUnits(comp: MetaComp, traitId?: string): number {
  const name = tftData.traits.find((t) => t.apiName === traitId)?.name;
  return name ? unique(comp.units.filter((u) => champById.get(u.champId)?.traits.includes(name)).map((u) => u.champId)).length : 0;
}

/** Every augment with a reason on this board (also what scripts/build-augment-weights.ts learns from) */
export function augmentCandidates(comp: MetaComp): AugmentCandidate[] {
  const out: AugmentCandidate[] = [];
  const component = mainComponent(comp);
  for (const [id, g] of Object.entries(GIVES)) {
    if (g.gives === 'components') {
      if (component && g.ids?.includes(component.id)) out.push({ id, key: 'component', kind: 'component', units: [], component: component.id, n: component.n, share: 1 });
      continue;
    }
    const kind = KIND_OF[g.gives];
    const fit = kind && augmentFit(id, comp);
    if (!fit) continue;
    const handed = fit.items?.[0] ? { handed: [{ itemId: fit.items[0], champId: fit.units[0] }] } : {};
    out.push({ id, key: kind, kind, units: fit.units, share: 1, ...(fit.n ? { n: fit.n } : {}), ...(kind === 'items' || kind === 'artifacts' || kind === 'emblems' ? handed : {}) });
  }

  // Past its first breakpoint only: bronze K/DA 3 is a splash, not the comp. Champions, not the trait's own count: K/DA
  // counts star levels
  const depth = new Map(
    calculateSynergies(comp.units)
      .filter((s) => s.style > 1 && !s.trait.apiName.endsWith('_UniqueTrait'))
      .map((s) => [s.trait.apiName, traitUnits(comp, s.trait.apiName)] as const)
      .filter(([, n]) => n >= MIN_TRAIT_UNITS)
  );
  const deepest = Math.max(1, ...depth.values());
  for (const a of tftData.augments) {
    const owner = augmentOwner(a.apiName);
    const share = owner?.kind === 'trait' ? (depth.get(owner.id) ?? 0) / deepest : 0;
    if (!owner || share < MIN_TRAIT_SHARE) continue;
    out.push({ id: a.apiName, key: `trait:${owner.id}`, kind: 'trait', units: [], trait: owner.id, share });
  }
  return out;
}

const costOf = (u: BoardUnit) => champById.get(u.champId)?.cost ?? 0;
const COSTS: Partial<Record<CompAugmentKind, number>> = { fiveCosts: 5, fourCosts: 4, threeCosts: 3 };

/** What the row says, the same for every augment on it */
function reasonOf(comp: MetaComp, first: AugmentCandidate, shown: readonly AugmentCandidate[]): Omit<CompAugmentGroup, 'augmentIds'> {
  const { kind } = first;
  if (kind === 'stars') {
    const three = comp.units.filter((u) => u.stars === 3 && u.items.length > 0).sort((a, b) => b.items.length - a.items.length || costOf(b) - costOf(a));
    return { kind, units: unique(three.map((u) => u.champId)).slice(0, NAMED) };
  }
  const cost = COSTS[kind];
  if (cost) return { kind, units: first.units, n: unique(comp.units.filter((u) => costOf(u) === cost).map((u) => u.champId)).length };
  if (kind === 'level') return { kind, units: first.units, n: Number(/\d+$/.exec(comp.playstyle)?.[0]) };
  if (kind === 'trait') return { kind, units: [], trait: first.trait, n: traitUnits(comp, first.trait) };
  if (first.handed) {
    const handed = shown.flatMap((c) => c.handed ?? []);
    return { kind, units: [], handed: handed.filter((h, i) => handed.findIndex((x) => x.itemId === h.itemId) === i) };
  }
  return { kind, units: first.units, ...(first.n ? { n: first.n } : {}), ...(first.component ? { component: first.component } : {}) };
}

const weightOf = (c: AugmentCandidate) => (WEIGHTS[augmentFamily(c.id)] ?? 0) * c.share;

/** The kinds of augment this comp wants, most useful first; `off`: augments Riot switched off this patch */
export function compAugmentGroups(comp: MetaComp, { kinds = 3, perKind = 3, off }: { kinds?: number; perKind?: number; off?: ReadonlySet<string> } = {}): CompAugmentGroup[] {
  const byKey = new Map<string, AugmentCandidate[]>();
  for (const c of augmentCandidates(comp)) {
    if (off?.has(c.id) || !augmentById.has(c.id)) continue;
    byKey.set(c.key, [...(byKey.get(c.key) ?? []), c]);
  }
  const nameLength = (id: string) => augmentById.get(id)!.name.length;
  return [...byKey.values()]
    .map((list) => {
      // Same family, same weight: the plain version (shortest name) stands for it
      const sorted = [...list].sort((a, b) => weightOf(b) - weightOf(a) || nameLength(a.id) - nameLength(b.id));
      const seen = new Set<string>();
      const shown = sorted.filter((c) => !seen.has(augmentFamily(c.id)) && seen.add(augmentFamily(c.id))).slice(0, perKind);
      // How likely at least one of the row is a good pick
      return { shown, score: 1 - shown.reduce((miss, c) => miss * (1 - weightOf(c)), 1) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, kinds)
    .map(({ shown }) => ({ ...reasonOf(comp, shown[0], shown), augmentIds: shown.map((c) => c.id) }));
}
