import openers from '../../data/openers-set19.json';
import { calculateSynergies, champById, itemById, resolveCanonicalItemId } from '../../data/gameData';
import { sameCompVariants } from '../../lib/comp-guide-facts';
import { rollLevelOfPlaystyle } from '../../lib/comp-level-plan';
import { keepLoneUnitsApart } from '../../lib/lone-unit-positioning';
import type { BoardUnit, Champion, MetaComp } from '../../types/tft';
import { defaultBoardUnits, defaultLevelOf } from './comp-default-board';
import { compNamedUnits, placeExtraUnit, placeVariant } from './comp-lineup';
import { compCoreRoles } from './ItemBagOptimizer';
import { observedLevels } from './level-tab-stats';

/**
 * Suggested boards of a comp from level 4 to 7 ("Gợi ý": built from the comp's units and traits, not observed in
 * games — Riot's match data only holds end-of-game boards). One source for the tier-list drawer ("Đầu game" tab), its
 * positioning tab and the comp page ("Đầu game / Giữa game"), so they always show the same boards.
 *
 * Laid out like MetaTFT's "Early" tab, one board per level (owner 23/12/2026: "early rất tốt").
 */

export const STAGE_LEVELS = [4, 5, 6, 7] as const;
export interface StageBoard {
  level: number;
  units: BoardUnit[];
}

const costOf = (champId: string): number => champById.get(champId)?.cost ?? 5;
/** Highest cost on a board of this level: 4-costs on a level-4/5 board were the reason the guessed early rows went
 *  (13/12/2026), and the shop hardly has one before level 7 */
const maxCostAt = (level: number): number => (level >= 7 ? 4 : 3);
/** How many units of the dearest cost fit: the shop rarely has a 3-cost at level 4–5 or a 4-cost at 7 */
const maxDearAt = (level: number): number => (level === 4 ? 1 : level === 6 ? Infinity : 2);
/** Units from outside the comp (fillers) stay cheap: they are sold for the comp's own units */
const FILLER_MAX_COST = 2;
/** An emblem changes the holder's traits, so it never goes on a stand-in (13/12/2026: Xayah wore Ngộ Không's) */
const notEmblem = (itemId: string) => !/_Emblem/i.test(itemId);

/** Level a champion's unlock quest needs ("Req. Lvl 7 - …"), 0 when it has no level gate, -1 when it is not locked. */
function unlockLevelOf(champId: string): number {
  const c = champById.get(champId);
  if (!c?.unlockCondition) return -1;
  const m = /Lvl\s*(\d+)/i.exec(c.unlockConditionEn || '') || /Cấp\s*(\d+)/i.exec(c.unlockCondition);
  return m ? Number(m[1]) : 0;
}

const hasTraitEn = (c: Champion, names: readonly string[]) => (c.traitsEn ?? []).some((t) => names.includes(t));

/** "3 unique K/DA or Renegade champions" → { count: 3, traits: ['K/DA', 'Renegade'] } */
function traitCountUnlock(champId: string): { count: number; traits: string[] } | null {
  const m = /^(?:Req\. Lvl \d+ - )?(\d+) unique (.+) champions$/i.exec(champById.get(champId)?.unlockConditionEn ?? '');
  return m ? { count: Number(m[1]), traits: m[2].split(/\s+or\s+|,\s*/) } : null;
}

/** Units `champId` needs beside it that `board` does not have yet; 0 = the board itself unlocks it */
function missingEnablers(champId: string, board: readonly string[]): number {
  const need = traitCountUnlock(champId);
  if (!need) return Infinity;
  const have = new Set(board.filter((id) => id !== champId && hasTraitEn(champById.get(id)!, need.traits))).size;
  return Math.max(0, need.count - have);
}

/**
 * Level by which a quest without a level gate is usually done. Holding items or rolling early on: from the first boards
 * (Kobuko, Ashe, Seraphine: on 82–100% of real level-4 boards of their comps). Other quests of a 1–2 cost: level 5
 * (Lulu 83%, Tristana 82%, Samira 40%). Dearer ones: level 6 (Tibbers 50%). Measured 26/12/2026.
 */
function questLevel(champId: string): number {
  const c = champById.get(champId);
  if (/before Stage 2|with \d+ items?$/i.test(c?.unlockConditionEn ?? '')) return 4;
  return (c?.cost ?? 5) <= 2 ? 5 : 6;
}

/**
 * Can this unit be on a board of `level`? Never locked: yes. "Req. Lvl 7 - …": from that level, the comp's own units do
 * the rest of the quest on the way (Yasuo, Alune, Kayle: on 99–100% of real level-7 boards of their comps). Locked
 * behind "N unique X or Y champions" (Evelynn: 3 K/DA or Renegade): once this board or an earlier one had them. Any
 * other quest: questLevel.
 */
function isUnlocked(champId: string, level: number, board: readonly string[], unlocked: ReadonlySet<string>): boolean {
  const lock = unlockLevelOf(champId);
  if (lock === -1 || unlocked.has(champId)) return true;
  if (lock > 0) return level >= lock;
  if (traitCountUnlock(champId)) return missingEnablers(champId, board) === 0;
  return level >= questLevel(champId);
}

const compItems = (comp: MetaComp, champId: string): string[] =>
  (comp.units.find((u) => u.champId === champId)?.items ?? []).map(resolveCanonicalItemId).filter((i) => itemById.has(i));

/**
 * The comp's own units a board of `level` can field, the ones to build around first; `previous` = one level below.
 * From level 6 the units most of the comp's games field come before the cheap ones already on the board: checked on
 * 26/12/2026 against real level 4–7 boards, that and the unlock levels above took the reroll tab from 80% to 88% of
 * the units players have there (94% on the comps with ≥ 0.5% pick rate).
 */
function ownCandidates(comp: MetaComp, level: number, previous: readonly string[]): string[] {
  const usable = comp.units.filter((u) => {
    const c = champById.get(u.champId);
    return !!c && c.slots !== 2 && c.cost <= maxCostAt(level);
  });
  const share = new Map([...(comp.coreUnits ?? []), ...(comp.flexUnits ?? [])].map((u) => [u.champId, u.share] as const));
  // Reroll (3★) units first, then (levels 4–5) what is already on the board
  const rank = (u: BoardUnit) => (u.stars === 3 ? 0 : level < 6 && previous.includes(u.champId) ? 1 : 2);
  // Item holders first among 3★ units and from level 6 on; before that the cheapest (they are in the shop)
  const holds = (u: BoardUnit) => (level >= 6 || u.stars === 3 ? -u.items.length : 0);
  const played = (u: BoardUnit) => (level >= 6 ? -(share.get(u.champId) ?? 50) : 0);
  const sorted = [...usable].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      holds(a) - holds(b) ||
      played(a) - played(b) ||
      costOf(a.champId) - costOf(b.champId) ||
      a.champId.localeCompare(b.champId)
  );
  return [...new Set(sorted.map((u) => u.champId))];
}

/** How much a board's traits are worth: every active tier, by its colour */
function traitScore(ids: readonly string[]): number {
  const units = ids.map((champId, i) => ({ champId, row: Math.floor(i / 7), col: i % 7, stars: 1 as const, items: [] }));
  return calculateSynergies(units)
    .filter((s) => s.style > 0 && s.count > 1)
    .reduce((n, s) => n + s.style, 0);
}

/** Cheap unlocked units from outside the comp that light the most traits next to `board` */
function bestFiller(comp: MetaComp, board: readonly string[], previous: readonly string[], only?: readonly string[]): string | null {
  const compTraits = new Set(comp.units.flatMap((u) => champById.get(u.champId)?.traits ?? []));
  const own = new Set(comp.units.map((u) => u.champId));
  let best: { id: string; score: number; cost: number } | null = null;
  for (const c of champById.values()) {
    if (c.cost > FILLER_MAX_COST || c.isSummon || c.slots === 2 || unlockLevelOf(c.apiName) !== -1) continue;
    if (own.has(c.apiName) || board.includes(c.apiName)) continue;
    if (only && !hasTraitEn(c, only)) continue;
    const shared = c.traits.filter((t) => compTraits.has(t)).length;
    if (shared === 0) continue;
    const score = traitScore([...board, c.apiName]) + shared * 0.5 + (previous.includes(c.apiName) ? 0.4 : 0);
    if (!best || score > best.score || (score === best.score && (c.cost < best.cost || (c.cost === best.cost && c.apiName < best.id)))) {
      best = { id: c.apiName, score, cost: c.cost };
    }
  }
  return best?.id ?? null;
}

/** Unit ids of the board at `level`, given the board one level below */
function pickUnits(comp: MetaComp, level: number, previous: readonly string[], unlocked: Set<string>): string[] {
  const candidates = ownCandidates(comp, level, previous);
  const isDear = (id: string) => costOf(id) === maxCostAt(level);
  const board: string[] = [];
  const add = (id: string) => {
    if (board.includes(id) || board.length >= level) return;
    if (isDear(id) && board.filter(isDear).length >= maxDearAt(level)) return;
    board.push(id);
  };

  // A reroll unit locked behind its own traits goes in with the units that unlock it, as soon as they all fit
  // (Evelynn at level 4 beside Qiyana, Gragas and Lillia)
  for (const id of candidates) {
    const need = unlocked.has(id) ? null : traitCountUnlock(id);
    if (!need || unlockLevelOf(id) > level || comp.units.find((u) => u.champId === id)?.stars !== 3) continue;
    const trial = candidates
      .filter((x) => x !== id && !isDear(x) && isUnlocked(x, level, [], unlocked) && hasTraitEn(champById.get(x)!, need.traits))
      .slice(0, need.count);
    while (trial.length < need.count) {
      const filler = bestFiller(comp, trial, previous, need.traits);
      if (!filler) break;
      trial.push(filler);
    }
    if (trial.length < need.count || new Set([...board, ...trial, id]).size > level) continue;
    trial.forEach(add);
    add(id);
    unlocked.add(id);
  }

  // Twice: a unit skipped as locked may be unlocked by one added after it
  for (let pass = 0; pass < 2; pass++) {
    for (const id of candidates) if (isUnlocked(id, level, board, unlocked)) add(id);
  }
  while (board.length < level) {
    const filler = bestFiller(comp, board, previous);
    if (!filler) break;
    add(filler);
  }
  for (const id of board) unlocked.add(id);
  return board;
}

/** Levels a comp that does not reroll plays on strong cheap units it sells later */
const OPENER_TOP_LEVEL = 6;

/**
 * What a unit is worth on a level 4–6 board of a comp that does not reroll. Its own units and outsiders are on ONE
 * scale: players open on cheap units whose traits the final board also has, and most of the comp's own cheap units are
 * not among them. Until 26/12/2026 own units always went first (Lucian, Galio, K'Sante) and obscure fillers after
 * them (Neeko, Lillia): of the units players have there most, the boards had 42% at level 4, 48% at 5, 47% at 6, and
 * a quarter of the units shown were on almost nobody's board. On this scale: 78%, 70%, 65%, and one unit in fourteen.
 * Weights are rounded from a fit on the real boards of 31 comps; nearby values change those numbers by 1–2 points.
 */
const OPENER = {
  /** Per unit of the final board sharing a trait, and again for the trait most of them share */
  link: 0.6,
  bestTraitLink: 0.8,
  own: 2,
  /** 1-costs are the ones upgraded by then; the shop hardly has a 3-cost at level 4 */
  cost1: { 4: 1, 5: 1, 6: 0 } as Record<number, number>,
  cost3: { 4: -4, 5: -2.5, 6: -1 } as Record<number, number>,
  /** A unit behind a quest is on fewer boards than one the shop just sells */
  quest: -1.5,
  /** Per tier of an active trait on the board itself; 1–2 do equally well */
  trait: 1.5,
  /** The same for a comp without an opener of its own: players take whole packages (Annie, Olaf, Karthus, Gnar), not
   *  the popular units one by one */
  sharedTrait: 4,
  /** Per doubling of a unit's share of early boards, for a comp without an opener of its own (hasOwnOpener) */
  popular: 6,
};
const OPENER_SHARE: Readonly<Record<string, number>> = openers.share;
/** What a unit left out of openers-set19.json counts as: the file stops at 3% */
const MIN_OPENER_SHARE = 3;

const isOpener = (c: Champion, maxCost: number) => c.cost <= maxCost && !c.isSummon && c.slots !== 2;

/** For a champion: how many other units of the comp share each of its traits */
function traitLinksOf(comp: MetaComp): (champ: Champion) => number[] {
  const own = new Set(comp.units.map((u) => u.champId));
  const count = new Map<string, number>();
  for (const id of own) for (const t of champById.get(id)?.traits ?? []) count.set(t, (count.get(t) ?? 0) + 1);
  return (champ) => champ.traits.map((t) => (count.get(t) ?? 0) - (own.has(champ.apiName) ? 1 : 0));
}

/**
 * Does the comp open on units of its own? Yes when a cheap one shares a trait with four of its final units, or with
 * three when it is a trait of the main carry with enough cheap units for an opener (the Heartsteel units of Aphelios).
 * Encore Ahri, Country Aurora and the Gu Feng Xayah comps have none: players open those on whatever is strong in the
 * patch and sell all of it. Country Aurora has three Rock units, but Aurora is not one, and nobody opens her on Varus
 * and Camille; Heartsteel Ahri's three Choreographers have two cheap ones, Lulu and Renata Glasc.
 */
function hasOwnOpener(comp: MetaComp, linksOf: (champ: Champion) => number[]): boolean {
  const cheap = [...champById.values()].filter((c) => isOpener(c, FILLER_MAX_COST));
  const carryTraits = (champById.get(compCoreRoles(comp).primaryCarry?.champId ?? '')?.traits ?? []).filter(
    (t) => cheap.filter((c) => c.traits.includes(t)).length >= 3
  );
  return cheap.some((c) => linksOf(c).some((n, i) => n >= 4 || (n === 3 && carryTraits.includes(c.traits[i]))));
}

/** What each unit is worth at `level` for this comp; without an opener of its own, its share of early boards leads */
function openerWorth(comp: MetaComp, linksOf: (champ: Champion) => number[], ownOpener: boolean): (champ: Champion, level: number) => number {
  const own = new Set(comp.units.map((u) => u.champId));
  return (champ, level) => {
    const links = linksOf(champ);
    const share = Math.max(MIN_OPENER_SHARE, OPENER_SHARE[champ.apiName] ?? 0);
    return (
      OPENER.link * links.reduce((n, x) => n + x, 0) +
      OPENER.bestTraitLink * Math.max(0, ...links) +
      (own.has(champ.apiName) ? OPENER.own : 0) +
      (champ.cost === 1 ? OPENER.cost1[level] : champ.cost === 3 ? OPENER.cost3[level] : 0) +
      (champ.unlockCondition ? OPENER.quest : 0) +
      (ownOpener ? 0 : OPENER.popular * Math.log2(share / MIN_OPENER_SHARE))
    );
  };
}

/** Unit ids of a level 4–6 board of a comp that does not reroll: the board one level below plus the best unit(s) */
function pickOpeners(comp: MetaComp, level: number, previous: readonly string[], unlocked: Set<string>): string[] {
  const linksOf = traitLinksOf(comp);
  const ownOpener = hasOwnOpener(comp, linksOf);
  const worthOf = openerWorth(comp, linksOf, ownOpener);
  const perTrait = ownOpener ? OPENER.trait : OPENER.sharedTrait;
  const pool = [...champById.values()]
    .filter((c) => isOpener(c, maxCostAt(level)))
    .map((c) => ({ id: c.apiName, cost: c.cost, worth: worthOf(c, level) }))
    .sort((a, b) => b.worth - a.worth || a.cost - b.cost || a.id.localeCompare(b.id));
  const board = [...previous];
  while (board.length < level) {
    const dearFull = board.filter((id) => costOf(id) === maxCostAt(level)).length >= maxDearAt(level);
    let best: { id: string; score: number } | null = null;
    for (const { id, cost, worth } of pool) {
      if (board.includes(id) || (dearFull && cost === maxCostAt(level)) || !isUnlocked(id, level, board, unlocked)) continue;
      const score = worth + perTrait * traitScore([...board, id]);
      if (!best || score > best.score) best = { id, score };
    }
    if (!best) break;
    board.push(best.id);
  }
  for (const id of board) unlocked.add(id);
  return board;
}

/** The board on hexes: the comp's units on their own, the others on a free one in their row */
function placeBoard(comp: MetaComp, ids: readonly string[], level: number): BoardUnit[] {
  const rollLevel = rerollLevelOf(comp);
  const roles = compCoreRoles(comp);
  const { primaryTank } = roles;
  // A bài dị names its item holders itself
  const named = comp.offbeat?.opening;
  const primaryCarry = comp.units.find((u) => u.champId === named?.carryOf) ?? roles.primaryCarry;
  const own = new Map(comp.units.map((u) => [u.champId, u] as const));
  const isTank = (id: string) => champById.get(id)?.role === 'Tank' || (champById.get(id)?.stats.range ?? 1) === 1;
  // Until the main carry / tank is on the board, a cheap unit of the same kind holds their first item: a real tank
  // before a melee fighter, a unit of the carry's damage type before the other one
  const standIn = new Map<string, string>();
  const kindOf = (id: string) => champById.get(id)?.role?.slice(0, 2);
  for (const [main, match] of [[primaryCarry, (id: string) => !isTank(id)], [primaryTank, isTank]] as const) {
    if (!main || ids.includes(main.champId)) continue;
    const item = compItems(comp, main.champId).find(notEmblem);
    const free = ids.filter((id) => match(id) && compItems(comp, id).length === 0 && !standIn.has(id));
    const kind = main === primaryTank ? 'Ta' : kindOf(main.champId);
    const asked = (main === primaryTank ? named?.tank : named?.carry)?.find((id) => ids.includes(id) && !standIn.has(id));
    const holder = asked ?? free.find((id) => kindOf(id) === kind) ?? free[0];
    if (item && holder) standIn.set(holder, item);
  }

  const itemsOf = (id: string): string[] => {
    const items = compItems(comp, id);
    // Full builds once the comp is on its roll level or at 7; before that, the first item only
    const full = level >= (rollLevel ?? 7);
    if (items.length > 0) return full ? items : items.slice(0, 1);
    return standIn.has(id) ? [standIn.get(id)!] : [];
  };
  const starsOf = (id: string): 1 | 2 | 3 => {
    if (own.get(id)?.stars === 3 && rollLevel !== null && level >= rollLevel) return 3;
    const cost = costOf(id);
    return cost <= 2 || (cost === 3 && level >= 6) ? 2 : 1;
  };

  const board: BoardUnit[] = [];
  for (const id of ids) {
    const u = own.get(id);
    if (u) board.push({ ...u, items: itemsOf(id), stars: starsOf(id) });
  }
  for (const id of ids) {
    const champ = own.has(id) ? undefined : champById.get(id);
    const placed = champ ? placeExtraUnit(board, champ) : null;
    if (placed) board.push({ ...placed, items: itemsOf(id), stars: starsOf(id) });
  }
  return keepLoneUnitsApart(board);
}

/**
 * Boards at level 4, 5, 6 and 7, each growing out of the one before. A reroll comp: its 3★ units, then its cheap units
 * (item holders first from level 6), then cheap units sharing its traits until every slot is filled. Any other comp:
 * the opener it plays up to level 6 (pickOpeners), then its own units from level 7. A bài dị: the boards written with
 * its guide, never guessed ones (13/12/2026: Ngộ Không stood on a guessed level-4 board, before his unlock).
 */
export function buildStageBoards(full: MetaComp): StageBoard[] {
  if (full.offbeat) {
    return (full.offbeat.opening?.boards ?? []).map((b) => ({ level: b.level, units: placeBoard(full, b.units, b.level) }));
  }
  // Grown towards the board the comp opens on (level 7–8 for a reroll), not its level-9 one
  const comp = { ...full, units: defaultBoardUnits(full) };
  const opens = rerollLevelOf(comp) === null;
  const unlocked = new Set<string>();
  let previous: string[] = [];
  return STAGE_LEVELS.map((level) => {
    const pick = opens && level <= OPENER_TOP_LEVEL ? pickOpeners : pickUnits;
    previous = pick(comp, level, previous, unlocked);
    return { level, units: placeBoard(comp, previous, level) };
  });
}

const MIN_REROLL_BOARD_GAMES = 10;

/**
 * Real boards at the reroll level are players who went out there. Too few games on the shown lineup (or none that is
 * this comp) say less than the suggested board: True Damage Senna on 26/12/2026 had 5 games and 5 of the 7 units
 * players field, the suggested board 6. Never on the level the comp opens on: that board is the comp's row in the list.
 */
export function hasThinRerollBoards(comp: MetaComp): boolean {
  const reroll = rerollLevelOf(comp);
  const real = observedLevels(comp.levelBoards).find((l) => l.level === reroll);
  if (!real || comp.offbeat || defaultLevelOf(comp) === reroll) return false;
  return (sameCompVariants(real.variants, compNamedUnits(comp))[0]?.games ?? 0) < MIN_REROLL_BOARD_GAMES;
}

/** Lowest level with a tab of its own unless the comp rolls lower; the ones below are rows of "Đầu game" */
const FIRST_LEVEL_TAB = 7;

export interface LevelTab {
  level: number;
  /** Share of the comp's games that end here; unset without real boards at this level */
  share?: number;
  /** The level a reroll comp stops at to roll */
  reroll?: boolean;
  /** The suggested board, when no real ones exist at this level or too few (hasThinRerollBoards) */
  suggested?: BoardUnit[];
}

/**
 * The drawer's tabs: "Đầu game" (one row per level) then one tab per level. Every level sits in ONE place: until
 * 26/12/2026 a "Cấp 6" tab repeated the level-6 row (owner: "đầu trận tới cấp 7 mà cấp 6 lại tách ra 1 ô riêng ???").
 *
 * A reroll comp's rows stop before the level it rolls at, its key stage (owner, same day: "bài roll cấp 6 thì đúng để
 * 1 tab cấp 6 chứ, vì đó là data quan trọng nhất"); from there up each level has a tab, a suggested board where no
 * games end. Any other comp: rows up to the first level players end on, from 7. Real boards below that (players out
 * that early) fill their row. Without level data the comp's own board is the last tab. Bài dị show the boards
 * written with their guide: rows up to 7 (or their roll level), a tab above that.
 */
export function buildLevelTabs(comp: MetaComp): { early: StageBoard[]; levels: LevelTab[] } {
  const observed = observedLevels(comp.levelBoards);
  const rows = buildStageBoards(comp);
  const hasRows = rows.some((b) => b.units.length >= 3);
  const reroll = comp.offbeat && !hasRows ? null : rerollLevelOf(comp);
  const tabFrom = reroll ?? (comp.offbeat ? FIRST_LEVEL_TAB + 1 : null);
  const firstTab = hasRows ? Math.min(FIRST_LEVEL_TAB, reroll ?? FIRST_LEVEL_TAB) : 0;

  const levels: LevelTab[] = observed.filter((l) => l.level >= firstTab).map((l) => ({ level: l.level, share: l.share }));
  if (!levels.some((l) => l.level >= FIRST_LEVEL_TAB)) {
    const own = Math.min(10, Math.max(4, defaultBoardUnits(comp).length));
    if (!levels.some((l) => l.level === own)) levels.push({ level: own });
  }
  if (!hasRows) return { early: [], levels };

  const firstReal = Math.min(...levels.filter((l) => l.level >= FIRST_LEVEL_TAB || l.share === undefined).map((l) => l.level));
  if (tabFrom !== null) {
    for (const b of rows) {
      if (b.level >= tabFrom && b.level < firstReal && !levels.some((l) => l.level === b.level)) {
        levels.push({ level: b.level, suggested: b.units });
      }
    }
    levels.sort((a, b) => a.level - b.level);
    const roll = levels.find((l) => l.level === reroll);
    if (roll) roll.reroll = true;
    if (roll && hasThinRerollBoards(comp)) roll.suggested = rows.find((b) => b.level === reroll)?.units;
  }

  const early = rows
    .filter((b) => b.level < levels[0].level)
    .map((b) => {
      const real = observed.find((l) => l.level === b.level);
      const lineup = real ? sameCompVariants(real.variants, compNamedUnits(comp))[0] : undefined;
      return lineup ? { ...b, units: placeVariant(comp, lineup) } : b;
    });
  return { early, levels };
}

/** The level-5 board: what the comp page calls "Đầu game" */
export function buildOpenerBoard(comp: MetaComp): BoardUnit[] {
  return buildStageBoards(comp).find((b) => b.level === 5)?.units ?? [];
}

/** "Đầu game" (level 5) and "Giữa game" (level 7) of the comp page */
export function buildThreeStageBoards(comp: MetaComp): { stage2: BoardUnit[]; stage3: BoardUnit[] } {
  const boards = buildStageBoards(comp);
  // A bài dị of seven units has no board of its own below the final one at 7: its highest one before that
  const at = (level: number) => boards.filter((b) => b.level <= level).pop()?.units ?? [];
  return { stage2: at(5), stage3: at(7) };
}

/** The level a reroll comp rolls at ("Slow Roll 6" → 6), or null for other playstyles. */
export function rerollLevelOf(comp: MetaComp): number | null {
  return rollLevelOfPlaystyle(comp.playstyle);
}

/**
 * Board while a reroll comp rolls at its level (owner 16/12/2026, Ngoại Đạo Qiyana "Cấp 6 → 9": "reroll cấp 6 mà
 * ko biết cấp 6 chơi gì ???"), for when too few ranked games end at that level to show real boards: the same board
 * as the drawer's tab of that level.
 */
export function buildRerollBoard(comp: MetaComp, level: number): BoardUnit[] {
  return buildStageBoards(comp).find((b) => b.level === level)?.units ?? [];
}
