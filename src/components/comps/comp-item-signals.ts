/**
 * Item signals of a comp, read from its ranked boards (`itemDeltas`: boards holding each item and the
 * average placement with it), never from a hand-made list:
 *
 *   - compItemFit: "Chọn bài theo đồ". The player picks the components / items they hold; each comp gets
 *     a fit level (Rất hợp / Hợp / Tạm) from how often its boards use those items, or items built
 *     from those components. Comps with no live boards fall back to their listed build.
 *   - compItemBoosts: "Mạnh lên khi có X". Items whose boards place clearly better than the comp's
 *     average, turned into tier steps (about 0.3 of a placement per tier, see tierFromAvgPlace).
 *
 * Board counts stay internal (hide-sample-size): the UI shows levels, tiers and average placements only.
 */
import { itemById, resolveCanonicalItemId } from '../../data/gameData';
import { isThinComp } from '../../lib/consensus/rare-comp';
import { radiantBaseId, radiantBases } from '../../lib/radiant-base';
import { HOLDER_MAX, HOLDER_MIN_GAMES, HOLDER_MIN_SHARE } from '../../lib/clustering/item-holders';
import type { EmblemUse, MetaComp, TierRank } from '../../types/tft';

export interface ItemUse {
  /** Share of the comp's boards holding the item (0..1) */
  share: number;
  avgPlace: number;
  placeDelta: number;
  games: number;
  /** Units wearing it, most boards first (comp.itemDeltas[].holders; empty for the listed build) */
  holders: string[];
  /**
   * An emblem row `emblemUse` filled in (itemDeltas left the emblem out). It counts for the emblem itself (a pick of
   * the emblem, its tile, its wearer), never as demand for the components it is built from: a component pick ranks
   * as it did before emblemUse (Kiếm B.F., VN2 22/12/2026: Ấn Pentakill and Ấn Hitmaker filled in on Cổ Điển Jhin
   * moved it above Cổ Phong Xayah Yuumi, and Chảo Vàng found 7 comps instead of 2).
   */
  emblemOnly?: true;
  /**
   * An artifact the comp's boards carry clearly more than most (MetaComp.artifactUse): how well it fits, 0..1, on the
   * scale `share` is read on. Its share alone (1–18% of boards) never made a hit: artifacts are handed out, not built.
   */
  artifactFit?: number;
  /**
   * An emblem row with no holder in `holders`: the unit `emblemUse` counts most copies on (one of the lineup first),
   * when it has EMBLEM_COMMON_HOLDER_SHARE of them (emblemCommonHolder). Named for a pick of the emblem itself (namedHolders: the
   * chip's face, Emblem Lab's wearer); a component's builds keep `holders` only, as before emblemUse.
   */
  commonHolder?: string;
  /** The comp is on the tier list's last tier (D): a pick of an emblem lists it after the others (rankCompItemFits) */
  weak?: true;
  /** The comp's own average place, as the tier list shows it (emblemStrength) */
  compPlace?: number;
}

/** Who a pick of the item itself names: its holders, else the emblem's common holder */
export function namedHolders(use: ItemUse | undefined): string[] {
  if (!use) return [];
  return use.holders.length ? use.holders : use.commonHolder ? [use.commonHolder] : [];
}

const canon = (id: string) => resolveCanonicalItemId(id);

/**
 * An artifact at twice the average board's rate reads "Hợp" (0.3), from 2.8 times "Rất hợp" (0.5): LEVEL_MIN_SCORE. Past
 * that it grows slowly: one comp at 6 times must not push a comp at 1.6 times under the levels' relative floor.
 */
const ARTIFACT_CORE_LIFT = 2.8;
const artifactFitOf = (lift: number) =>
  lift < ARTIFACT_CORE_LIFT ? Math.max(0, (lift - 1) / 4 + 0.05) : Math.min(1, 0.5 + (lift - ARTIFACT_CORE_LIFT) * 0.02);

/** A held item's row: its own, or its base item's for a radiant (src/lib/radiant-base.ts) */
function pickedItemUse(usage: ReadonlyMap<string, ItemUse>, id: string): ItemUse | undefined {
  const own = usage.get(id);
  const base = radiantBaseId(id);
  const viaBase = base ? usage.get(base) : undefined;
  return viaBase && viaBase.share > (own?.share ?? 0) ? viaBase : own;
}

/** How much the comp uses a full item, 0..1: its share of the boards, or an artifact's fit */
export const strengthOf = (use: ItemUse) => Math.max(use.share, use.artifactFit ?? 0);

/**
 * An emblem's share tilted by how the comp places on its own, 30% at most each way: the question is which comp to play,
 * so of two comps that use the emblem about as often the stronger one leads (Ấn Pentakill, VN2 31/12/2026: 42% of the
 * S comp's boards, 4.26, over 46% of the C comp's, 4.64). The shares people see and the levels stay untilted.
 */
export const emblemStrength = (use: ItemUse) =>
  use.share * (1 + Math.max(-0.3, Math.min(0.3, 0.8 * (4.5 - (use.compPlace ?? use.avgPlace - use.placeDelta)))));

/** The comp counts as using the item: on ITEM_HIT_SHARE of its boards, or an artifact it carries more than most */
export const isHit = (use: ItemUse) => use.share >= ITEM_HIT_SHARE || use.artifactFit !== undefined;

/**
 * Share given to an item of the listed build when the comp has no observed boards (bundled guide, owner
 * pick before any ranked board). Below what a real core item scores (an S comp's main item sits on
 * 0.64–0.93 of its analysed boards, GLOBAL 10/12/2026), so a guess never outranks observed boards.
 */
export const LISTED_BUILD_SHARE = 0.35;

/**
 * Boards behind `itemDeltas`: the analysed sample (newest ~2,000 boards), not `gamesSampled`, which the
 * engine replaces with the recency-weighted season total (src/types/tft.ts `analysedBoards`). Dividing by
 * the season total made every share ~0.01 and emptied the "Đồ đang có" filter (audit 10/12/2026 P0-3).
 */
export function itemShareBase(comp: Pick<MetaComp, 'analysedBoards' | 'gamesSampled'>): number {
  return comp.analysedBoards ?? comp.gamesSampled ?? 0;
}

/**
 * Fewest boards holding an item before its "Tốt lên / Tệ đi" row shows (comp-items-panel): one or two
 * boards made "6.00 (−1.00)" rows (audit 10/12/2026 P2-1, VN2 Ionic Spark Shyvana had 3 analysed boards).
 */
export const ITEM_DELTA_MIN_GAMES = 20;

/**
 * Share of a comp's boards from which an item counts as used by the comp (a "Đồ đang có" hit, a picker tile
 * count, an Emblem Lab row): under 8% it is an occasional extra.
 */
export const ITEM_HIT_SHARE = 0.08;

/**
 * Item → how the comp's boards use it. With observed boards only observed items count (a listed item
 * missing from `itemDeltas` is rarer than all of them); without, the listed build counts at
 * LISTED_BUILD_SHARE. A thin sample divides by ITEM_DELTA_MIN_GAMES instead of its own size: 4 of 4
 * boards is not "every board" (a D comp with 4 analysed boards ranked "Cốt lõi" above the S comp
 * built on the item, VN2 10/12/2026).
 *
 * `itemDeltas` keeps only the comp's top items, so an emblem on a tenth of the boards often misses it:
 * `emblemUse` (every emblem with enough copies) fills those in, the same way, so the tier list's "Đồ đang
 * có" and Emblem Lab read one usage. An itemDeltas row always wins over the emblemUse row of its item; an emblem
 * row with no holder gets emblemUse's common holder (`commonHolder`).
 */
export function compItemUsage(comp: MetaComp): Map<string, ItemUse> {
  const out = new Map<string, ItemUse>();
  const total = itemShareBase(comp);
  const observed = Boolean(comp.itemDeltas?.length) && total > 0;
  const ofComp = { compPlace: comp.avgPlace, ...(comp.tier === 'D' ? { weak: true as const } : {}) };
  if (observed) {
    const base = Math.max(total, ITEM_DELTA_MIN_GAMES);
    for (const d of comp.itemDeltas!) {
      out.set(canon(d.itemId), {
        ...ofComp,
        share: Math.min(1, d.games / base),
        avgPlace: d.avgPlace,
        placeDelta: d.placeDelta,
        games: d.games,
        holders: (d.holders ?? []).map((h) => h.champId),
      });
    }
    const lineup = new Set(comp.units.map((u) => u.champId));
    for (const use of comp.emblemUse ?? []) {
      // A malformed entry (a future server shape, a hand-edited fixture) must not take the home tier list down
      if (!use || typeof use.itemId !== 'string' || !Number.isFinite(use.boards) || use.boards <= 0) continue;
      const id = canon(use.itemId);
      const row: ItemUse = out.get(id) ?? {
        share: Math.min(1, use.boards / base),
        avgPlace: comp.avgPlace,
        placeDelta: 0,
        games: use.boards,
        holders: emblemHolders(use),
        emblemOnly: true,
        ...ofComp,
      };
      if (!row.holders.length) {
        const common = emblemCommonHolder(use, lineup);
        if (common) row.commonHolder = common;
      }
      out.set(id, row);
    }
    for (const use of comp.artifactUse ?? []) {
      if (!use || typeof use.itemId !== 'string' || !Number.isFinite(use.lift)) continue;
      const id = canon(use.itemId);
      const row = out.get(id);
      const holders = (use.holders ?? []).map((h) => h.champId);
      out.set(id, {
        ...(row ?? { share: use.share, avgPlace: comp.avgPlace, placeDelta: 0, games: use.boards, holders }),
        ...(row && !row.holders.length ? { holders } : {}),
        artifactFit: artifactFitOf(use.lift),
      });
    }
    return out;
  }
  for (const u of comp.units) {
    for (const raw of u.items) {
      const id = canon(raw);
      if (!out.has(id)) out.set(id, { share: LISTED_BUILD_SHARE, avgPlace: comp.avgPlace, placeDelta: 0, games: 0, holders: [] });
    }
  }
  return out;
}

/**
 * Share of an emblem's copies from which a unit of the comp's lineup is a common holder of it: named when no unit
 * clears the quarter itemDeltas holders need (the emblem is spread over several units), and the holders Emblem Lab
 * gives a second copy to. VN2 22/12/2026, Ấn Ngoại Đạo on Ngoại Đạo Qiyana: Ekko 24%, Gragas 21%, K'Sante 10% of 127
 * copies, so neither the tier list's chip nor Emblem Lab named a wearer for the owner's own example.
 */
export const EMBLEM_COMMON_HOLDER_SHARE = 0.15;

/** Fewest copies of an emblem (`emblemUse` holders) a unit needs to be named holding it at `share` of them */
export function emblemHolderFloor(use: Pick<EmblemUse, 'copies'>, share: number): number {
  return Math.max(HOLDER_MIN_GAMES, (Number.isFinite(use.copies) ? use.copies : 0) * share);
}

/** emblemUse holders, most copies first (ties by id), malformed entries left out */
export function sortedEmblemHolders(use: EmblemUse): EmblemUse['holders'] {
  return (use.holders ?? [])
    .filter((holder) => holder && typeof holder.unitId === 'string' && Number.isFinite(holder.copies))
    .sort((a, b) => b.copies - a.copies || a.unitId.localeCompare(b.unitId));
}

/**
 * An emblem's holders as `itemDeltas` lists an item's (item-holders.ts): at least a quarter of its copies and
 * HOLDER_MIN_GAMES of them, at most HOLDER_MAX, most first. emblemUse keeps its top 4 with no floor.
 */
function emblemHolders(use: EmblemUse): string[] {
  const floor = emblemHolderFloor(use, HOLDER_MIN_SHARE);
  return sortedEmblemHolders(use)
    .filter((holder) => holder.copies >= floor)
    .slice(0, HOLDER_MAX)
    .map((holder) => holder.unitId);
}

/**
 * No unit holds a quarter of the emblem: the lineup unit with the most copies, when it has EMBLEM_COMMON_HOLDER_SHARE
 * of them; else the unit off the lineup with that many. Ấn Pentakill sits on 46% of Pentakill Mordekaiser Kayle's
 * boards, most often on Locke (21%), whom the shown lineup leaves out: nobody was named (VN2 31/12/2026).
 */
function emblemCommonHolder(use: EmblemUse, lineup: ReadonlySet<string>): string | undefined {
  const floor = emblemHolderFloor(use, EMBLEM_COMMON_HOLDER_SHARE);
  const common = sortedEmblemHolders(use).filter((holder) => holder.copies >= floor);
  return (common.find((holder) => lineup.has(holder.unitId)) ?? common[0])?.unitId;
}

/* ---------------- Đồ giúp đội về hạng cao hơn / thấp hơn ---------------- */

/** An item also needs this share of the comp's boards: a rarer one is a story about that game, not advice */
const ITEM_SWING_MIN_SHARE = 0.03;

/**
 * The item-delta rows worth showing: enough boards, |change| ≥ 0.05 places, the biggest each way (6 up, 4 down).
 * Ranked by the change shrunk toward 0 on few boards (SHRINK_GAMES), so 25 lucky boards do not lead the list.
 */
export function splitItemDeltas<T extends { games: number; placeDelta: number }>(rows: readonly T[], boards = 0): { lift: T[]; drag: T[] } {
  const floor = Math.max(ITEM_DELTA_MIN_GAMES, boards * ITEM_SWING_MIN_SHARE);
  const size = (r: T) => (Math.abs(r.placeDelta) * r.games) / (r.games + SHRINK_GAMES);
  const sized = rows.filter((r) => r.games >= floor).sort((a, b) => size(b) - size(a));
  return {
    lift: sized.filter((r) => r.placeDelta <= -0.05).slice(0, 6),
    drag: sized.filter((r) => r.placeDelta >= 0.05).slice(0, 4),
  };
}

/* ---------------- Chọn bài theo đồ ---------------- */

export type ItemFitLevel = 'core' | 'good' | 'ok';

export interface CompItemFit {
  level: ItemFitLevel;
  score: number;
  /** Picked ids (items or components) this comp uses, in pick order, no repeats */
  hits: string[];
  /** How many of the picked emblems this comp uses: the first sort key (itemFitRank) */
  emblemHits: number;
  /** It uses a picked emblem but is a D comp: after the comps using as many (itemFitRank) */
  weak?: true;
  /**
   * Picked component → the finished items this comp builds from it, most used first (at most 2).
   * The chip shows "Chảo → Ấn Đồ Tể" instead of a bare Frying Pan (owner 11/12/2026: "chảo vàng liên quan gì?").
   */
  builds: Record<string, string[]>;
  /** Item shown on the chip (a picked full item or one built from a picked component) → units wearing it */
  wearers: Record<string, string[]>;
}

/** A component counts at 60% of a full item: it is half an item and could go elsewhere. */
const COMPONENT_WEIGHT = 0.6;
/** Ranking levels: at most this many comps per level, and a floor relative to the best comp's score. */
const LEVELS: Array<[ItemFitLevel, number, number]> = [
  ['core', 5, 0.75],
  ['good', 8, 0.5],
  ['ok', 8, 0.3],
];
/**
 * Absolute floors on top of the ranking: the best match is not "Rất hợp" when the pick sits on a third
 * of its boards. VN2 11/12/2026, 3 Frying Pans: Jhin (pan emblems on 38% of boards) scored 0.23 and still
 * read "Cốt lõi". Checked against the usage alone (share of boards using the pick or what it builds), not
 * the ranking score: its "lifts the comp" bonus is mostly survivorship (an emblem finished late sits on
 * boards that lasted), and Ấn Đồ Tể on 19% of Jhin boards (TB 2.27) scored 0.71 → "Rất hợp" (owner "????").
 */
export const LEVEL_MIN_SCORE: Record<ItemFitLevel, number> = { core: 0.5, good: 0.3, ok: 0 };
/**
 * The same floors for an emblem, which nobody builds every game: only 3–5 comps of a server carry one on 40% of their
 * boards, and the S+ comp's own emblem sits on 18% (VN2 31/12/2026: Ấn Ngoại Đạo on Ngoại Đạo Qiyana read "Tạm" while
 * a D comp read "Rất hợp"). Ấn Đồ Tể on 19% of Jhin's boards stays under "Rất hợp", as the owner asked.
 */
const EMBLEM_MIN_SCORE: Record<ItemFitLevel, number> = { core: 0.3, good: 0.15, ok: 0 };
const LEVEL_ORDER: ItemFitLevel[] = ['core', 'good', 'ok'];

/** The usage a level asks of these picks: the picks' own floors, averaged with the weights compItemFitScore uses */
function levelFloor(level: ItemFitLevel, picks: readonly string[]): number {
  let floor = 0;
  let weight = 0;
  for (const id of picks) {
    const w = isComponent(id) ? COMPONENT_WEIGHT : 1;
    floor += w * (isEmblem(id) ? EMBLEM_MIN_SCORE : LEVEL_MIN_SCORE)[level];
    weight += w;
  }
  return weight > 0 ? floor / weight : 0;
}

export function isComponent(id: string): boolean {
  return itemById.get(canon(id))?.category === 'component';
}

function isEmblem(id: string): boolean {
  return itemById.get(canon(id))?.category === 'emblem';
}

/** How much the comp wants one component: the shares of the items built from it (a 2-of item counts twice). */
function componentDemand(usage: Map<string, ItemUse>, componentId: string): number {
  let demand = 0;
  for (const [itemId, use] of usage) {
    if (use.emblemOnly) continue;
    const recipe = itemById.get(itemId)?.composition ?? [];
    const n = recipe.filter((c) => canon(c) === componentId).length;
    if (n) demand += use.share * n;
  }
  return demand;
}

/** Finished items the comp builds from a component, by board share (ITEM_HIT_SHARE like a hit), most used first. */
function componentBuilds(usage: Map<string, ItemUse>, componentId: string, max = 2): string[] {
  return [...usage]
    .filter(([itemId, use]) => !use.emblemOnly && use.share >= ITEM_HIT_SHARE && (itemById.get(itemId)?.composition ?? []).some((c) => canon(c) === componentId))
    .sort((a, b) => b[1].share - a[1].share)
    .slice(0, max)
    .map(([itemId]) => itemId);
}

/**
 * Raw fit of one comp to what the player holds: a full item scores its board share plus a little for
 * lifting the comp; each copy of a component scores the comp's demand for it divided by the copy number
 * (a 3rd sword is worth less than the 1st). Averaged over the picks. Levels come from rankCompItemFits.
 */
export function compItemFitScore(
  usage: Map<string, ItemUse>,
  picks: readonly string[]
): { score: number; usage: number; hits: string[]; builds: Record<string, string[]>; wearers: Record<string, string[]> } {
  let score = 0;
  // Same average without the "lifts the comp" bonus: how often the boards actually use the picks
  let usageScore = 0;
  let weight = 0;
  const hits: string[] = [];
  const copies = new Map<string, number>();
  for (const raw of picks) {
    const id = canon(raw);
    if (isComponent(id)) {
      const k = (copies.get(id) ?? 0) + 1;
      copies.set(id, k);
      const s = Math.min(3, componentDemand(usage, id) / k);
      score += s * COMPONENT_WEIGHT;
      usageScore += s * COMPONENT_WEIGHT;
      weight += COMPONENT_WEIGHT;
      if (s >= 0.2 && !hits.includes(id)) hits.push(id);
    } else {
      const use = pickedItemUse(usage, id);
      // The "lifts the comp" bonus needs as many boards as a shown "Tốt lên" row (splitItemDeltas). None for an
      // artifact or an emblem: they arrive late, so the boards holding one placed better before it did anything (VN2
      // 31/12/2026: with it, Ấn Đồ Tể put EDM Vladimir, 23% of boards, above Đồ Tể Viego, 30%)
      const lift = use && use.artifactFit === undefined && use.games >= ITEM_DELTA_MIN_GAMES ? Math.max(0, -use.placeDelta) * 0.3 : 0;
      score += use ? (isEmblem(id) ? emblemStrength(use) : strengthOf(use) + lift) : 0;
      usageScore += use ? strengthOf(use) : 0;
      weight += 1;
      if (use && isHit(use) && !hits.includes(id)) hits.push(id);
    }
  }
  const builds: Record<string, string[]> = {};
  for (const id of hits) {
    if (!isComponent(id)) continue;
    const made = componentBuilds(usage, id);
    if (made.length) builds[id] = made;
  }
  const wearers: Record<string, string[]> = {};
  for (const id of hits) {
    // A picked item names its holders, an emblem's common holder too; what a component builds names `holders` only
    const worn = isComponent(id) ? (builds[id] ?? []).map((itemId) => [itemId, usage.get(itemId)?.holders ?? []] as const) : [[id, namedHolders(pickedItemUse(usage, id))] as const];
    for (const [itemId, holders] of worn) if (holders.length && !wearers[itemId]?.length) wearers[itemId] = [...holders];
  }
  return { score: weight > 0 ? score / weight : 0, usage: weight > 0 ? usageScore / weight : 0, hits, builds, wearers };
}

/**
 * Ranks every comp against the picks and labels the best ones like a coach would: a handful "Rất hợp", then "Hợp",
 * then "Tạm" (each also capped by the picks' floor, levelFloor); the rest get no level (hidden while picking).
 *
 * Emblems come first, as nobody holds two by accident: a comp using more of the picked emblems is listed above one
 * using fewer and never reads a better level than it, and a comp that uses a picked emblem at all (ITEM_HIT_SHARE) is
 * never hidden. Before that, Ấn K/DA + Ấn Ngoại Đạo hid the S+ comp using both and said no comp does (VN2 31/12/2026).
 * A D comp goes after the others using as many: Ấn K/DA opened on K/DA Neeko (5.19) instead of Ngoại Đạo Qiyana (3.99).
 */
export function rankCompItemFits(
  usageById: ReadonlyMap<string, Map<string, ItemUse>>,
  picks: readonly string[]
): Map<string, CompItemFit> {
  const out = new Map<string, CompItemFit>();
  if (picks.length === 0) return out;
  const scored = [...usageById]
    .map(([id, usage]) => {
      const fit = compItemFitScore(usage, picks);
      const emblems = fit.hits.filter(isEmblem);
      return { id, ...fit, emblemHits: emblems.length, weak: emblems.some((item) => usage.get(item)?.weak) };
    })
    .filter((x) => x.hits.length > 0 && x.score > 0)
    .sort((a, b) => b.emblemHits - a.emblemHits || Number(a.weak) - Number(b.weak) || b.score - a.score);
  const best = Math.max(0, ...scored.map((x) => x.score));
  const floors = LEVEL_ORDER.map((level) => levelFloor(level, picks));
  // One group per number of picked emblems used (its D comps apart), each ranked down the levels on its own; a group's
  // levels start no higher than where the group above it ended
  let group = { emblemHits: -1, weak: false, floor: 0, ranked: 0, taken: LEVELS.map(() => 0) };
  let lowest = 0;
  for (const { id, score, usage, hits, emblemHits, weak, builds, wearers } of scored) {
    if (emblemHits !== group.emblemHits || weak !== group.weak) group = { emblemHits, weak, floor: lowest, ranked: 0, taken: LEVELS.map(() => 0) };
    while (group.ranked < LEVELS.length && (group.taken[group.ranked] >= LEVELS[group.ranked][1] || score < best * LEVELS[group.ranked][2])) group.ranked++;
    if (group.ranked === LEVELS.length && !emblemHits) break;
    const seat = Math.min(group.ranked, LEVELS.length - 1);
    group.taken[seat]++;
    let shown = Math.max(seat, group.floor);
    while (shown < LEVEL_ORDER.length - 1 && usage < floors[shown]) shown++;
    lowest = Math.max(lowest, shown);
    out.set(id, { level: LEVEL_ORDER[shown], score: Math.round(score * 1000) / 1000, hits, emblemHits, ...(weak ? { weak } : {}), builds, wearers });
  }
  return out;
}

export const ITEM_FIT_ORDER: Record<ItemFitLevel, number> = { core: 0, good: 1, ok: 2 };

/**
 * Sort key of a fit, best first: more of the picked emblems used (D comps last among them), then Rất hợp, Hợp, Tạm, each
 * by score; no fit last.
 * The tier list's "Đồ đang có" order and Emblem Lab's rows both sort by it.
 */
export function itemFitRank(fit: CompItemFit | undefined): number {
  return fit ? fit.emblemHits * 100 - (fit.weak ? 50 : 0) + 60 - ITEM_FIT_ORDER[fit.level] * 3 + fit.score : -1;
}

/* ---------------- Mạnh lên khi có X ---------------- */

export interface CompItemBoost {
  itemId: string;
  /** Average placement of the comp's boards holding the item */
  avgPlace: number;
  /** Shrunk gain in placements (positive = better) */
  gain: number;
  /** Tier steps the item is worth (1 or 2) */
  steps: number;
}

/** Placements per tier step (tierFromAvgPlace bands are ~0.3 wide). */
const TIER_STEP = 0.3;
/** Pull small samples toward "no effect" so a lucky handful of boards can't claim a tier. */
const SHRINK_GAMES = 40;
/** Fewest boards with the item before it is listed at all. */
const BOOST_MIN_GAMES = 10;

const TIER_LADDER: TierRank[] = ['D', 'C', 'B', 'A', 'S'];

/** The comp's tier raised by `steps`, capped at S: S+ is the owner's / daily consensus pick, never earned by an item. */
export function tierAfter(tier: TierRank, steps: number): TierRank {
  if (tier === 'S+') return tier;
  const i = TIER_LADDER.indexOf(tier);
  return i < 0 ? tier : TIER_LADDER[Math.min(TIER_LADDER.length - 1, i + steps)];
}

/** Items that lift the comp by at least one tier step, biggest lift first (components excluded). */
export function compItemBoosts(comp: MetaComp, max = 4): CompItemBoost[] {
  if (!comp.itemDeltas?.length || !comp.isLiveClustered || comp.lowSample) return [];
  const out: CompItemBoost[] = [];
  for (const d of comp.itemDeltas) {
    const id = canon(d.itemId);
    const item = itemById.get(id);
    if (!item || item.category === 'component' || d.games < BOOST_MIN_GAMES) continue;
    const gain = (-d.placeDelta * d.games) / (d.games + SHRINK_GAMES);
    // Two steps only with enough boards behind them
    const steps = Math.min(d.games >= 25 ? 2 : 1, Math.floor(gain / TIER_STEP + 1e-9));
    // Already at the top (S / S+): nothing to climb, so no "+N bậc" claim
    const shown = Math.min(steps, TIER_LADDER.length - 1 - Math.max(0, TIER_LADDER.indexOf(comp.tier === 'S+' ? 'S' : comp.tier)));
    if (shown >= 1) out.push({ itemId: id, avgPlace: d.avgPlace, gain: Math.round(gain * 100) / 100, steps: shown });
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, max);
}

export interface ItemCompFit {
  comp: MetaComp;
  /** Units to put the item on, best first; empty when no unit stands out */
  holders: string[];
}

/** Comps for an artifact or a radiant in hand, best fit first: the "Đồ đang có" answer, for the item page, its
 *  server-rendered text and Choncc. Other items keep the comps whose board holds them. */
export function compsForHandedItem(comps: readonly MetaComp[], itemId: string, max = 8): ItemCompFit[] {
  const id = canon(itemId);
  const category = itemById.get(id)?.category;
  if (category !== 'artifact' && category !== 'radiant') return [];
  const pool = comps.filter((c) => c.isLiveClustered && !isThinComp(c));
  const fits = rankCompItemFits(new Map(pool.map((c) => [c.id, compItemUsage(c)])), [id]);
  return pool
    .filter((c) => fits.has(c.id))
    .sort((a, b) => itemFitRank(fits.get(b.id)) - itemFitRank(fits.get(a.id)) || a.avgPlace - b.avgPlace)
    .slice(0, max)
    .map((comp) => ({ comp, holders: fits.get(comp.id)?.wearers[id] ?? [] }));
}

/** For the picker tiles: how many comps use each item (isHit; a radiant counts its base item's comps) or want each component. */
export function itemPoolCounts(usages: Iterable<Map<string, ItemUse>>): Map<string, number> {
  const counts = new Map<string, number>();
  const bump = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const usage of usages) {
    const wanted = new Set<string>();
    for (const [itemId, use] of usage) {
      if (isHit(use)) wanted.add(itemId);
      if (use.share >= 0.1 && !use.emblemOnly) for (const c of itemById.get(itemId)?.composition ?? []) wanted.add(canon(c));
    }
    for (const [radiantId, baseId] of radiantBases()) if (wanted.has(baseId)) wanted.add(radiantId);
    wanted.forEach(bump);
  }
  return counts;
}
