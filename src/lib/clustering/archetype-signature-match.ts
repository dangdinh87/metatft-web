import { calculateSynergies, champById, itemById } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import matchLineups from '../../data/comp-match-lineups-set19.json';
import { ACTIVE_SET_NUMBER } from '../../data/set-registry';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { isDamageItem } from './comp-real-carry';

/**
 * Which archetype (META_COMPS) a ranked board belongs to — decided once, when the match is ingested,
 * and kept in cluster_id (comp_day_stats folds it into the tier list).
 *
 * Score = template units on the board (carries / tanks weigh 3.2–4.2, the rest 1.25) + shared active
 * traits, over the template's maximum. ≥ MATCH_THRESHOLD joins the best template; below that the board
 * gets a "live-{trait}-{carry}" id and rebuilds may discover it as a comp of its own.
 *
 * Carry agreement (09/12/2026, Định "làm luật chung"): units and traits alone can't tell who the board
 * is built around. Riot's set-19 match payload has no augments, so a hero-augment comp is invisible:
 * Renekton holding three items next to Jax (171 boards, avg 4.22 — MetaTFT's S "Renekton hero augment
 * + Jax", 4.25) went to "Beach Pop Ashe" (same frontline) or to "Frontman Renekton", where it was mixed
 * with boards whose Renekton held nothing (5.03) → that comp read 5.39, tier D. A board that clearly
 * carries one unit (3 items, ≥ 2 of them damage items) now scores CARRY_MISMATCH_FACTOR × against a
 * template whose carries are all other units (MAIN_CARRY_MISMATCH_FACTOR × when only its main carry is
 * missing), so it lands on a template built around its carry, or becomes a live comp named after it.
 * Only boards ingested from now on are affected; stored cluster ids are not rewritten.
 */

export const MATCH_THRESHOLD = 0.43;
/**
 * Picking the template is two-sided: rank = similarity × (FLOOR + (1 − FLOOR) × share of the board's units that
 * are the template's). The score above only counts template units found on the board, so a board needed only
 * 3 of them to win: K/DA Ahri boards (Ahri, Alune, Garen, K'Sante, Leona, Malzahar, Viego, Yone) with the items
 * on Malzahar went to "Prodigy Malzahar Braum" (Neeko, Lux, Braum, Ekko, Malzahar, Alune, Leona), half of its
 * boards (VN2 14/12/2026, 6,558 of 13,320; owner: "tên và đội hình ko khớp", MetaTFT keeps the two apart).
 * The threshold still reads the plain similarity, so boards that found a template still do.
 * Replay of 19,193 stored boards (14/12): Ahri+Garen boards in Malzahar Braum 355 → 84, Jhin Lucian rows back
 * to Jhin Vladimir, real Malzahar reroll boards (Malzahar Leona) 37 → 154, unmatched 12.0% → 12.1%, 6.7% of
 * boards change comp, agreement with MetaTFT's unit clusters 53.4% → 55.8%. Only boards ingested from now on.
 */
export const BOARD_SHARE_FLOOR = 0.3;
/**
 * Similarity multipliers: the board's carries are none of the template's / its main carry isn't one of
 * them (a second carry is). Calibrated on 24k stored boards (09/12, npm run replay:carry-clusters):
 * spread of comp mean placements 0.437 → 0.463, within-comp spread 2.236 → 2.227, 11.8% of boards
 * change comp, unmatched (live) boards 7.8% → 11.1%. Stronger main-carry penalties (≤ 0.92) or judging
 * on the main carry alone pulled the spread back to 0.43–0.45.
 */
export const CARRY_MISMATCH_FACTOR = 0.8;
export const MAIN_CARRY_MISMATCH_FACTOR = 0.95;
/** Damage items a held build needs before its holder counts as the board's carry */
const BOARD_CARRY_MIN_DAMAGE = 2;

export interface MatchUnit {
  champId: string;
  stars: number;
  items: string[];
}

export interface ArchetypeSignature {
  comp: MetaComp;
  unitWeights: Map<string, number>;
  unitCoords: Map<string, { row: number; col: number }>;
  activeTraits: Map<string, number>;
  /** Template units built as damage dealers (≥ 2 damage items); empty = no carry rule for this template */
  carries: Set<string>;
  requiresEmblem: boolean;
  /** Units a board must field to join this comp (`requires` in comp-match-lineups-set19.json) */
  requiredUnits: readonly string[];
  maxScore: number;
}

const damageItemCount = (items: readonly string[]) => items.filter((it) => isDamageItem(it)).length;

export function buildArchetypeSignatures(
  comps: readonly MetaComp[],
  requires: Readonly<Record<string, readonly string[]>> = SET_MATCH_LINEUPS.requires ?? {}
): ArchetypeSignature[] {
  return comps.map((comp) => {
    const unitWeights = new Map<string, number>();
    const unitCoords = new Map<string, { row: number; col: number }>();
    let maxScore = 0;

    for (const u of comp.units) {
      const ch = champById.get(u.champId);
      const cost = ch?.cost ?? 2;
      const isCarryOrTank = u.items.length >= 2 || cost >= 4 || u.stars === 3;
      const weight = isCarryOrTank ? 3.2 + (u.items.length >= 2 ? 1.0 : 0) : 1.25;
      unitWeights.set(u.champId, weight);
      unitCoords.set(u.champId, { row: u.row, col: u.col });
      maxScore += weight;
    }

    const synergies = calculateSynergies(comp.units).filter((s) => s.style > 0);
    const activeTraits = new Map<string, number>();
    for (const syn of synergies) {
      activeTraits.set(syn.trait.apiName, syn.count);
      maxScore += syn.count >= 6 ? 2.2 : 1.0;
    }

    const requiresEmblem =
      comp.id.includes('emblem') ||
      comp.tags.some((t) => t.toLowerCase().includes('ấn')) ||
      comp.units.some((u) => u.items.some((it) => itemById.get(it)?.category === 'emblem'));

    const carries = new Set(
      comp.units.filter((u) => damageItemCount(u.items) >= BOARD_CARRY_MIN_DAMAGE).map((u) => u.champId)
    );

    return { comp, unitWeights, unitCoords, activeTraits, carries, requiresEmblem, requiredUnits: requires[comp.id] ?? [], maxScore: Math.max(1, maxScore) };
  });
}

/**
 * The templates boards are matched against: META_COMPS, with the lineups of comp-match-lineups-set19.json in place of
 * the seeds players moved away from. Only the matching uses them; the comp's name, guide and page stay the seed's.
 *
 * Why (26/12/2026, 28,800 stored boards of VN / KR / EUW / NA): the "Encore Ahri" seed was still the Ezreal reroll,
 * 4 of its 8 units, so the best Ahri boards (326, avg place 2.37, items on Smeech) joined "Ionic Spark Jazz Jinx":
 * Ahri read 4.95 and Jinx 4.06 where the same units place 4.50 and 4.44 elsewhere at the same ranks. 38% of
 * "Heartsteel Alune" were Aphelios boards. Aurora had no template at all: her winning boards went to Kayle, Qiyana and
 * Vayne, and the comp showed 5.27 instead of 4.53. Ids that are not a seed ("live-…") are such added templates: the id
 * the comp already has on the list, so its page keeps its address.
 * `dropped` seeds take no boards: "Quản Lý Xayah" was a losing Cổ Phong Xayah board (68 of its boards sat in that
 * lineup, avg place 6.09), so the comp read 4.17 / tier S on one rebuild and 4.34 / A on another, whenever the two
 * rows' last shown unit stopped the merge. Its boards now join the Xayah comp they look like: 4.32.
 * 30/12/2026 (27,400 boards of VN / KR / EUW / NA): the Jhin row was 40% Thresh + Vladimir boards without a Jhin, now
 * "live-edm-vladimir" (boards of the row holding Jhin 60% → 94%, avg place 4.53 → 4.41, the new row 4.83); Pentakill
 * Mordekaiser mixed the Nidalee board (4.19) with the Kayle one (4.73), now "live-pentakill-kayle"; 45% of "Cổ Phong
 * Xayah Yuumi" held Yuumi, now 83% (its seed is the Yuumi lineup). MetaTFT the same day: 4.49, 4.84, 4.27, 4.78, 4.72.
 * Same day, second pass (57,600 boards): the Aphelios board stacked with 5-costs (Nidalee, Twisted Fate, Dr. Mundo, Rell)
 * sat in Heartsteel Aphelios, now "live-manager-aphelios" (4.27 VN2 / 4.49 GLOBAL; op.gg 4.31, tftdesk 4.43); the Twisted
 * Fate + Vladimir one was spread over a dozen "live-" ids and EDM Vladimir, now "live-rnb-twistedfate"; "K/DA Neeko"
 * counted the reroll (Seraphine, Ekko) and the Ahri + Kai'Sa board as one, 5.16 under the units of the second: now 5.04
 * and "live-kda-ahri" 5.13 (MetaTFT 4.90 and 5.21). No `requires` for Ahri: the 52 boards it drops placed 6.08.
 * Pairs the merges would fold back are in `apart` (comps-kept-apart.ts).
 * Gap of a comp's shown average to those figures 0.174 → 0.073 (weighted by boards; VN2 0.187 → 0.092, the other
 * servers 0.186 → 0.091). Refresh per patch: scripts/build-comp-match-lineups.mjs. Only boards ingested from now on.
 */
export interface MatchLineups {
  comps: Readonly<Record<string, readonly BoardUnit[]>>;
  dropped: readonly string[];
  /**
   * Comp id → units a board must field to join it. Only for a comp whose name champion is missing on many boards that
   * WIN: 25% of the "Tốc Kích Zeri" boards had no Zeri and placed 3.75, so the row read 4.78 where Zeri's own boards
   * place 4.97 (MetaTFT 5.39; 27,400 boards, 30/12/2026). Never for a carry missing on losing boards: those games died
   * before finding it (Heartsteel Aphelios without Aphelios: 7.23), and leaving them out flatters the comp.
   */
  requires?: Readonly<Record<string, readonly string[]>>;
  /**
   * Added comp id → the champion its name leads with, when several units of the row hold three items (compLead). Without
   * it the dearest holder won: "R&B Rell" after the tank of the Twisted Fate board, "K/DA Akali" for the Ahri one.
   */
  leads?: Readonly<Record<string, string>>;
}

const SET_MATCH_LINEUPS: MatchLineups =
  ACTIVE_SET_NUMBER === matchLineups.set
    ? { comps: matchLineups.comps as unknown as Record<string, BoardUnit[]>, dropped: matchLineups.dropped, requires: matchLineups.requires, leads: matchLineups.leads }
    : { comps: {}, dropped: [] };

/** The champion an added comp is named after (`leads`), if it has one */
export const compLead = (id: string): string | undefined => SET_MATCH_LINEUPS.leads?.[id];

export function matchTemplates(comps: readonly MetaComp[], { comps: lineups, dropped }: MatchLineups = SET_MATCH_LINEUPS): MetaComp[] {
  const known = new Set(comps.map((c) => c.id));
  const added = Object.keys(lineups).filter((id) => !known.has(id));
  return [
    ...comps
      .filter((c) => !dropped.includes(c.id))
      .map((c) => (lineups[c.id] ? { ...c, tags: [], units: [...lineups[c.id]] } : c)),
    ...added.map((id) => ({ id, name: id, tags: [] as string[], units: [...lineups[id]] }) as unknown as MetaComp),
  ];
}

let cachedSignatures: ArchetypeSignature[] | null = null;

export function getArchetypeSignatures(): ArchetypeSignature[] {
  cachedSignatures ??= buildArchetypeSignatures(matchTemplates(META_COMPS));
  return cachedSignatures;
}

/**
 * Units the board is clearly built around (three items held, at least two of them damage items), main
 * carry first: most damage items, then stars, then cost.
 */
export function boardCarryIds(coreUnits: readonly MatchUnit[]): string[] {
  return coreUnits
    .filter((u) => u.items.length >= 3 && damageItemCount(u.items) >= BOARD_CARRY_MIN_DAMAGE)
    .map((u) => ({ id: u.champId, dmg: damageItemCount(u.items), stars: u.stars, cost: champById.get(u.champId)?.cost ?? 0 }))
    .sort((a, b) => b.dmg - a.dmg || b.stars - a.stars || b.cost - a.cost)
    .map((u) => u.id);
}

/**
 * Best template for a board (summons already removed from coreUnits) and its similarity 0..1.
 * `carryRule: false` scores as before the carry agreement and the factor options override the penalties —
 * both only for measuring the rule on stored boards (scripts/replay-carry-clusters.ts).
 */
export function matchArchetype(
  coreUnits: readonly MatchUnit[],
  activeTraitMap: ReadonlyMap<string, number>,
  signatures: readonly ArchetypeSignature[],
  opts: { carryRule?: boolean; mismatchFactor?: number; mainMismatchFactor?: number; boardShareFloor?: number } = {}
): { sig: ArchetypeSignature | null; sim: number } {
  const hasAnyEmblem = coreUnits.some((u) => u.items.some((it) => itemById.get(it)?.category === 'emblem'));
  const boardCarries = opts.carryRule === false ? [] : boardCarryIds(coreUnits);
  let bestSig: ArchetypeSignature | null = null;
  let bestSim = 0;
  let bestRank = 0;

  for (const sig of signatures) {
    if (!sig.requiredUnits.every((id) => coreUnits.some((u) => u.champId === id))) continue;
    if (sig.requiresEmblem && !hasAnyEmblem) {
      // Allow only if high vertical trait count >= 8 is met anyway
      const hasVertical8 = Array.from(sig.activeTraits.keys()).some((tid) => (activeTraitMap.get(tid) ?? 0) >= 8);
      if (!hasVertical8) continue;
    }

    let score = 0;
    let matchedUnits = 0;
    for (const u of coreUnits) {
      const w = sig.unitWeights.get(u.champId);
      if (w) {
        matchedUnits += 1;
        score += w;
        if (w >= 3 && (u.items.length >= 2 || u.stars === 3)) {
          score += 0.9;
        }
      }
    }
    if (matchedUnits < 3) continue;

    for (const [tid, archCount] of sig.activeTraits.entries()) {
      const boardCount = activeTraitMap.get(tid) ?? 0;
      if (boardCount > 0) {
        score += archCount >= 6 && boardCount >= 6 ? 2.2 : 0.95;
      }
    }

    let sim = score / sig.maxScore;

    if (boardCarries.length > 0 && sig.carries.size > 0) {
      if (!boardCarries.some((id) => sig.carries.has(id))) sim *= opts.mismatchFactor ?? CARRY_MISMATCH_FACTOR;
      else if (!sig.carries.has(boardCarries[0])) sim *= opts.mainMismatchFactor ?? MAIN_CARRY_MISMATCH_FACTOR;
    }
    // Which template wins is two-sided: the board must also be mostly that template's units (BOARD_SHARE_FLOOR).
    // The threshold still reads the plain similarity, so as many boards as before find a template.
    const floor = opts.boardShareFloor ?? BOARD_SHARE_FLOOR;
    const rank = floor < 1 && coreUnits.length > 0 ? sim * (floor + (1 - floor) * (matchedUnits / coreUnits.length)) : sim;
    if (rank > bestRank) {
      bestRank = rank;
      bestSim = sim;
      bestSig = sig;
    }
  }
  return { sig: bestSig, sim: bestSim };
}
