/**
 * Facts for a comp's guide that come from its ranked boards, not from a template: which star levels
 * matter, which final level places best, which units players add at 9/10, which components to take on
 * carousel, and which augments belong to the comp's traits and units.
 *
 * Pure functions over plain data (no game-data imports) so scripts/test-comp-guide-facts.ts runs them
 * directly. Callers pass the lookups they need.
 */
import type { LevelBoardStat } from './clustering/level-boards';

export interface StarStat {
  stars: 1 | 2 | 3;
  /** % of the comp's boards with the unit at this star level */
  rate: number;
  avgPlace: number;
}

/** A star level that clearly changes how the comp places ("Evelynn 3★: 2.94 vs 5.41 at 2★"). */
export interface StarBreakpoint {
  champId: string;
  stars: 2 | 3;
  rate: number;
  avgPlace: number;
  /** Avg place one star lower */
  belowAvgPlace: number;
  /** How often the unit stays one star lower */
  belowRate: number;
  /** % of the comp's games with the unit at this star level (`rate` is % of the boards that field the unit) */
  gameShare?: number;
}

/**
 * Where the unit is fielded, as % of the comp's boards (presence lists: core / flex / options, ≥ 10%). starRates
 * rates are % of the boards that field the unit, so a sample size needs this too (20/12/2026: Rell on ~3% of
 * Cổ Điển Jhin boards was taken as 44% of all of them and became a "key point"; 14/35 VN2 comps named a unit
 * that is not on the board).
 */
export function unitPresenceMap(comp: {
  coreUnits?: ReadonlyArray<{ champId: string; share: number }>;
  flexUnits?: ReadonlyArray<{ champId: string; share: number }>;
  optionUnits?: ReadonlyArray<{ champId: string; share: number }>;
}): Map<string, number> {
  const m = new Map<string, number>();
  for (const u of [...(comp.coreUnits ?? []), ...(comp.flexUnits ?? []), ...(comp.optionUnits ?? [])]) m.set(u.champId, u.share);
  return m;
}

/** Both star levels need this share of boards before their avg places are compared */
export const STAR_MIN_RATE = 10;
/** The higher star level must place at least this much better to be called a breakpoint */
export const STAR_MIN_GAIN = 0.8;
/** Each of the two star levels needs this many boards behind it (a 2.80 vs 8.00 off six boards is noise) */
export const STAR_MIN_BOARDS = 15;

/**
 * Units whose next star level places clearly better, biggest gain first. A star level reached on almost
 * every board (≥ 90%) is not a breakpoint, it is the comp; one seen on under 10% is too rare to plan for.
 */
export function starBreakpoints(
  starRates: Record<string, StarStat[]> | undefined,
  /** Boards the rates were counted on (the comp's analysed sample); 0/unknown → no breakpoints */
  boards: number,
  limit = 4,
  /**
   * presence: % of the comp's boards fielding each unit (unitPresenceMap); a unit missing from it is too rare to
   * plan around. onBoard: only these units (the comp's main board) — a breakpoint names a unit the reader sees.
   * Both optional so old callers / tests keep the old reading.
   */
  opts: { presence?: ReadonlyMap<string, number>; onBoard?: ReadonlySet<string> } = {}
): StarBreakpoint[] {
  if (!starRates || !(boards > 0)) return [];
  const out: Array<StarBreakpoint & { gain: number }> = [];
  for (const [champId, rows] of Object.entries(starRates)) {
    if (opts.onBoard && !opts.onBoard.has(champId)) continue;
    const present = opts.presence ? opts.presence.get(champId) : 100;
    if (present === undefined) continue;
    const unitBoards = (boards * present) / 100;
    const enough = (rate: number) => (rate / 100) * unitBoards >= STAR_MIN_BOARDS;
    const by = new Map(rows.map((r) => [r.stars, r]));
    for (const stars of [3, 2] as const) {
      const hi = by.get(stars);
      const lo = by.get((stars - 1) as 1 | 2);
      if (!hi || !lo) continue;
      if (hi.rate < STAR_MIN_RATE || lo.rate < STAR_MIN_RATE || hi.rate >= 90) continue;
      if (!enough(hi.rate) || !enough(lo.rate)) continue;
      const gain = lo.avgPlace - hi.avgPlace;
      if (gain < STAR_MIN_GAIN) continue;
      out.push({
        champId,
        stars,
        rate: hi.rate,
        avgPlace: hi.avgPlace,
        belowAvgPlace: lo.avgPlace,
        belowRate: lo.rate,
        ...(opts.presence ? { gameShare: Math.round(((hi.rate * present) / 100) * 10) / 10 } : {}),
        gain,
      });
      break; // one breakpoint per unit: the higher one
    }
  }
  return out
    .sort((a, b) => b.gain - a.gain || a.champId.localeCompare(b.champId))
    .slice(0, limit)
    .map(({ gain: _gain, ...rest }) => rest);
}

/** Final levels played often enough to compare (share ≥ 10% and this many boards) */
export const END_LEVEL_MIN_SHARE = 10;
export const END_LEVEL_MIN_BOARDS = 15;

export interface EndLevelAdvice {
  /** Level most boards end on. (A "best level by avg place" went on 15/12/2026: reaching level 10 is what healthy
   *  players do, so its avg place read as advice to go there.) */
  common: LevelBoardStat;
}

export function endLevelAdvice(levelBoards: LevelBoardStat[] | undefined): EndLevelAdvice | null {
  const usable = (levelBoards ?? []).filter((l) => l.share >= END_LEVEL_MIN_SHARE && l.games >= END_LEVEL_MIN_BOARDS);
  if (usable.length === 0) return null;
  const common = [...usable].sort((a, b) => b.share - a.share || a.level - b.level)[0];
  return { common };
}

export interface CapAddition {
  champId: string;
  level: number;
}

/**
 * Units players add when they level past the comp's lineup: taken from the lineups they really end on at
 * the higher levels. One lineup per level, the first the page shows (`sameCompVariants`, `named` = the comp's title
 * units) that keeps the comp's lineup and everyone added before it: a level up is one more unit, and "Cấp 9 thêm Pyke,
 * Samira" had put two boards together, one of them never shown (31 lines of 98 comps, 01/01/2027).
 */
export function capAdditionsFromLevelBoards(
  lineup: readonly string[],
  levelBoards: LevelBoardStat[] | undefined,
  named: Iterable<string> = [],
  limit = 3
): CapAddition[] {
  if (!levelBoards?.length || lineup.length === 0) return [];
  const board = new Set(lineup);
  const title = [...named];
  const out: CapAddition[] = [];
  for (const lv of [...levelBoards].sort((a, b) => a.level - b.level)) {
    if (lv.level <= lineup.length) continue;
    const next = sameCompVariants(lv.variants, title).find((v) => [...board].every((id) => v.units.includes(id)));
    for (const id of next?.units ?? []) {
      if (board.has(id)) continue;
      board.add(id);
      out.push({ champId: id, level: lv.level });
    }
  }
  return out.slice(0, limit);
}

export interface HolderItems {
  /** Holder weight: the main carry counts more than a utility holder */
  weight: number;
  items: string[];
}

/**
 * Carousel order from the items the comp's holders really build: each finished item's components,
 * weighted by holder, most needed first. `compositionOf` returns [] for a component or unknown id.
 */
export function carouselFromHolders(
  holders: HolderItems[],
  compositionOf: (itemId: string) => string[],
  limit = 4
): string[] {
  const score = new Map<string, number>();
  for (const h of holders) {
    for (const it of h.items) {
      for (const comp of compositionOf(it)) score.set(comp, (score.get(comp) ?? 0) + h.weight);
    }
  }
  return [...score.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id]) => id);
}

/**
 * What an augment is tied to, read from its id. Set 19 has two shapes:
 * - `DA_<Trait>19_<Name>` / `DA_<Champ>19_<Name>`: trait `DA_<Trait>19`, hero augment of `DA_<Champ>19`;
 * - `DA_19_<Trait>Circlet|Crown|PrismaticTour[Plus]`: the trait's emblem augments (`DA_19_IllBeatsCrown`
 *   belongs to `DA_Illbeats19`, so ids are matched without case).
 * The resolvers return the canonical id of a known trait / unit, or undefined.
 */
export function augmentOwnerId(
  augmentId: string,
  traitOf: (id: string) => string | undefined,
  unitOf: (id: string) => string | undefined
): { kind: 'trait' | 'unit'; id: string } | null {
  // DA_Augment19_Heartsteel_BigSolo names its trait second
  const second = /^DA_Augment(\d{2})_([A-Za-z]+)_/.exec(augmentId);
  if (second) {
    const trait = traitOf(`DA_${second[2]}${second[1]}`);
    return trait ? { kind: 'trait', id: trait } : null;
  }
  // The game files keep Classical's working name for its augment only
  const named = /^(DA_[A-Za-z]+\d{2})_/.exec(augmentId.replace(/^DA_Classical19_/, 'DA_Virtuosos19_'));
  if (named) {
    const trait = traitOf(named[1]);
    if (trait) return { kind: 'trait', id: trait };
    const unit = unitOf(named[1]);
    if (unit) return { kind: 'unit', id: unit };
    return null;
  }
  const emblem = /^DA_(\d{2})_([A-Za-z]+?)(?:Circlet|Crown|PrismaticTour(?:Plus)?)$/.exec(augmentId);
  if (emblem) {
    const trait = traitOf(`DA_${emblem[2]}${emblem[1]}`);
    if (trait) return { kind: 'trait', id: trait };
  }
  return null;
}

/**
 * Guide lines no one wrote for the comp: the leveling timeline and the carousel row (shown as their own sections), and
 * the sentences filled in from its playstyle (meta-engine.ts, MetaCompsPage.tsx's English fallback). Those said
 * "Slow Roll 6 … Renekton 2★" next to the stage plan's "Renekton 3★" (01/01/2027).
 */
export function isGeneratedGuideLine(line: string): boolean {
  return (
    /^(Lên cấp|Ưu tiên đồ|Leveling|Item priority)\s*:/i.test(line.trim()) ||
    /^(Giữ máu giai đoạn Stage|Đẩy nhịp kinh tế theo hướng|Preserve HP in Stage|Execute your .+ power spike|Scout opponent corners)/.test(line.trim()) ||
    line.includes(' @ ')
  );
}

/** One step of a playstyle's leveling template; `levels` lists every level it covers ("Lv 6–7" = [6, 7]) */
export interface LevelStepTemplate {
  stage: string;
  levels: number[];
  gold: string;
  hp: string;
  action: string;
  /** `action` in a few words, for the quick start's strip: the level and the gold already stand above it */
  note?: string;
}

export interface LevelStep extends LevelStepTemplate {
  /** Added because most ranked games end at this level, past where the comp's own plan stops */
  fromData?: boolean;
}

/** "5-1" → "5-2", "3-7" → "4-1" (a stage has 7 rounds) */
export function nextStage(stage: string): string {
  const m = /^(\d)-(\d)$/.exec(stage);
  if (!m) return stage;
  const [s, r] = [Number(m[1]), Number(m[2])];
  return r < 7 ? `${s}-${r + 1}` : `${s + 1}-1`;
}

const stageKey = (stage: string) => {
  const m = /^(\d)-(\d)/.exec(stage);
  return m ? Number(m[1]) * 10 + Number(m[2]) : 0;
};

/**
 * Leveling steps for a comp: its own plan when it has one (each step borrows gold, HP and the tip from the
 * template step that covers its level), else the template. When most ranked games end above the plan's last
 * level, that level is added after it (the K/DA Neeko plan stopped at Lv 7 @ 5-1 while 41% of its games
 * ended at Lv 8).
 */
export function planLevelSteps(
  plan: ReadonlyArray<{ lv: number; stage: string }>,
  template: ReadonlyArray<LevelStepTemplate>,
  endLevel: number | null,
  fallbackAction: (level: number) => string
): LevelStep[] {
  const covering = (lv: number) => template.find((t) => t.levels.includes(lv));
  const steps: LevelStep[] =
    plan.length === 0
      ? template.map((t) => ({ ...t, levels: [...t.levels] }))
      : plan.map(({ lv, stage }) => {
          const t = covering(lv);
          return { stage, levels: [lv], gold: t?.gold ?? '', hp: t?.hp ?? '', action: t?.action ?? fallbackAction(lv), ...(t?.note ? { note: t.note } : {}) };
        });
  if (endLevel === null || steps.length === 0) return steps;
  const top = Math.max(...steps.flatMap((s) => s.levels));
  if (endLevel <= top) return steps;
  // Every level up to it, not just the end one: a "Fast 8" plan stopping at 7 with most games ending at 9 showed
  // 7 → 9 with no level 8 step (Phi Thường Malzahar Garen 18/12/2026, owner: "sao phát sinh nhiều lỗi")
  for (let lv = top + 1; lv <= endLevel; lv++) {
    const last = steps[steps.length - 1].stage;
    const t = covering(lv);
    const stage = t && stageKey(t.stage) > stageKey(last) ? t.stage : nextStage(last);
    steps.push({
      stage,
      levels: [lv],
      gold: t?.gold ?? '',
      hp: t?.hp ?? '',
      action: t?.action ?? fallbackAction(lv),
      ...(t?.note ? { note: t.note } : {}),
      ...(lv === endLevel ? { fromData: true } : {}),
    });
  }
  return steps;
}

/** A level lineup this many units away from the level's most played one is another comp, not a variant */
export const MAX_VARIANT_SWAPS = 3;
/** A lineup only one unit away is the same board (owner 16/12/2026, Beach Pop Taliyah Lv 9 "+ Syndra": "cấp 9 là đủ
 *  rồi mà sao 2 đội hình giống nhau"): that swap already shows under "Có thể thay", so it gets no row of its own. */
export const MIN_VARIANT_SWAPS = 2;

/**
 * Lineups at one level worth showing as this comp, most played first. The reference is the most played
 * lineup (with `named`, the comp's title units: the most played one that has them all); a lineup more than
 * MAX_VARIANT_SWAPS units away from it is another comp, and one fewer than MIN_VARIANT_SWAPS away is the same board. With `named` and a reference that has them, a
 * lineup without them is not shown either.
 *
 * The reference used to be whatever came first, and payloads stored before 10/12 are ordered by avg
 * place: a rarer, luckier board became the reference and the most played one was hidden as "another
 * comp" (Pentakill Rock Kayle Lv 9: 55 games without Kayle shown, 180 with Kayle hidden; audit P2-5).
 */
/** Units of a lineup that the reference lineup does not have */
const swapsFrom = (units: readonly string[], ref: ReadonlySet<string>) => units.filter((id) => !ref.has(id)).length;

export function sameCompVariants<T extends { units: string[]; games?: number }>(
  variants: readonly T[],
  named: Iterable<string> = []
): T[] {
  if (variants.length === 0) return [];
  // Stable: without games (older callers / tests) the given order is kept
  const byGames = [...variants].sort((a, b) => (b.games ?? 0) - (a.games ?? 0));
  const need = [...named];
  const hasNamed = (v: T) => need.every((id) => v.units.includes(id));
  const namedRef = need.length > 0 ? byGames.find(hasNamed) : undefined;
  const ref = namedRef ?? byGames[0];
  const refUnits = new Set(ref.units);
  return byGames.filter(
    (v) =>
      v === ref ||
      (swapsFrom(v.units, refUnits) >= MIN_VARIANT_SWAPS &&
        swapsFrom(v.units, refUnits) <= MAX_VARIANT_SWAPS &&
        (!namedRef || hasNamed(v)))
  );
}
