/**
 * Shared by the Emblem Lab tests: the frozen comps payloads (scripts/fixtures/, built by
 * scripts/build-emblem-fixture.ts), a seeded PRNG, and an independent legality check of a finder row.
 *
 * The check re-derives every game rule from the raw set data instead of calling emblem-rules.ts, so a bug in
 * the rules cannot certify itself (the old planner's validateEmblemPlan did the same job).
 */
import { compItemUsage, ITEM_HIT_SHARE } from '../src/components/comps/comp-item-signals';
import { STAR_LEVEL_COUNTED_TRAITS } from '../src/data/gameData';
import { loadedSetBundle } from '../src/data/set-datasets';
import { isThinComp } from '../src/lib/consensus/rare-comp';
import type { EmblemCompRow } from '../src/lib/emblem-lab/types';
import type { MetaComp } from '../src/types/tft';
import vn2 from './fixtures/emblem-comps-VN2.json';
import global from './fixtures/emblem-comps-GLOBAL.json';

export interface EmblemFixture {
  region: string;
  setNumber: number;
  /** The comps the page lists (the tier list's: no comp it hides, `isThinComp`), as EmblemLabPage passes them */
  comps: MetaComp[];
  /** Every comp of the payload, hidden ones included */
  allComps: MetaComp[];
}

export const FIXTURES: readonly EmblemFixture[] = [vn2, global].map((file) => {
  // Trimmed to the fields the finder and the page's filter read (see the builder)
  const allComps = file.comps as unknown as MetaComp[];
  return { region: file.source.region, setNumber: file.source.setNumber, comps: allComps.filter((comp) => !isThinComp(comp)), allComps };
});

/** Set 19 emblem ids the golden tests name */
export const EMBLEM = {
  arcanist: 'DA_Arcanist19_Emblem',
  beachPop: 'DA_Oceansong19_Emblem',
  hitmaker: 'DA_Hitmaker19_Emblem',
  hyperpop: 'DA_GlitterBomb19_Emblem',
  illbeats: 'DA_IllBeats19_Emblem',
  ionicSpark: 'DA_IonicSpark19_Emblem',
  jazz: 'DA_Jazz19_Emblem',
  juggernaut: 'DA_Juggernaut19_Emblem',
  kda: 'DA_KDA19_Emblem',
  mosher: 'DA_Mosher19_Emblem',
  pentakill: 'DA_Pentakill19_Emblem',
  prodigy: 'DA_Prodigy19_Emblem',
  rock: 'DA_DemonVision19_Emblem',
  trueDamage: 'DA_TrueDamage19_Emblem',
} as const;

/** mulberry32: a fuzz run is reproducible from its seed */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Raw-data view of one set for the independent check */
function setFacts(setNumber: number) {
  const data = loadedSetBundle(setNumber)!.data;
  const traitId = new Map(data.traits.flatMap((t) => [[t.name, t.apiName], [t.nameEn ?? t.name, t.apiName]]));
  const champs = new Map(data.champions.map((c) => [c.apiName, c]));
  const emblemTrait = new Map(data.items.filter((i) => i.category === 'emblem')
    .map((i) => [i.apiName, traitId.get(i.emblemTraitName ?? '')!]));
  /** A board item's emblem id (aliases resolved: Riot's placeholder Prodigy id), undefined for other items */
  const emblemOf = (itemId: string) => {
    const id = data.itemAliases?.[itemId] ?? itemId;
    return emblemTrait.has(id) ? id : undefined;
  };
  const traitsOf = (unitId: string) => (champs.get(unitId)?.traits ?? []).map((name) => traitId.get(name)!);
  const unlockLevel = (unitId: string) => Number(/(?:Req\.?\s*Lvl|Level)\s*(\d+)/i.exec(champs.get(unitId)?.unlockConditionEn ?? '')?.[1] ?? 0);
  const lateGame = (unitId: string) => (champs.get(unitId)?.cost ?? 0) >= 7 || unlockLevel(unitId) >= 9;
  const fullSlotItem = (id: string) => /consumes 3 item slots/i.test(data.items.find((i) => i.apiName === id)?.descEn ?? '');
  // An emblem with a bonus of its own: some paragraph of its text is more than the trait grant and the Elusive line
  const ownBonus = new Set(data.items.filter((i) => i.category === 'emblem' && (i.descEn ?? '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').split(/\n+/).map((p) => p.trim())
    .some((p) => p && !/^The holder gains the [^.]+ trait\.$/i.test(p) && !/^Elusive\b/i.test(p))).map((i) => i.apiName));
  // Tiers a board can reach: quest-only (and Prismatic-quest style 6) tiers are not
  const reachable = new Map(data.traits.map((t) => [t.apiName,
    t.effects.filter((e) => !e.questOnly && !(t.prismaticQuest && e.style === 6)).map((e) => e.minUnits)]));
  const questOnly = new Map(data.traits.map((t) => [t.apiName,
    t.effects.filter((e) => e.questOnly || (t.prismaticQuest && e.style === 6)).map((e) => e.minUnits)]));
  /** Trait counts the game would show: one per champion (one per Akali), K/DA by best star level, holders included */
  const counts = (board: ReadonlyArray<{ champId: string; stars: number; emblemIds?: readonly string[] }>) => {
    const firstForm = new Map<string, string>();
    const best = new Map<string, { stars: number; traits: Set<string> }>();
    for (const unit of board) {
      const champ = champs.get(unit.champId);
      if (!champ || champ.isSummon) continue;
      const name = champ.nameEn ?? champ.name;
      if ((firstForm.get(name) ?? unit.champId) !== unit.champId) continue;
      firstForm.set(name, unit.champId);
      const entry = best.get(unit.champId) ?? { stars: 0, traits: new Set(traitsOf(unit.champId)) };
      entry.stars = Math.max(entry.stars, unit.stars);
      for (const id of unit.emblemIds ?? []) entry.traits.add(emblemTrait.get(id)!);
      best.set(unit.champId, entry);
    }
    const out = new Map<string, number>();
    for (const { stars, traits } of best.values()) {
      for (const trait of traits) out.set(trait, (out.get(trait) ?? 0) + (STAR_LEVEL_COUNTED_TRAITS.has(trait) ? stars : 1));
    }
    return out;
  };
  const active = (traitId: string, count: number) => Math.max(0, ...(reachable.get(traitId) ?? []).filter((n) => n <= count));
  return { champs, emblemTrait, emblemOf, traitsOf, lateGame, fullSlotItem, ownBonus, reachable, questOnly, counts, active };
}

const FACTS = new Map<number, ReturnType<typeof setFacts>>();
const factsFor = (setNumber: number) => FACTS.get(setNumber) ?? FACTS.set(setNumber, setFacts(setNumber)).get(setNumber)!;

/**
 * Every rule a finder row must keep, as failure strings (empty = legal):
 * - a data copy's holder is one the data or the comp's board names (the tier list chip's wearers, emblemUse's holders,
 *   a unit the board shows wearing it), on the board without the emblem's trait, or flagged `offBoard` when the board
 *   leaves it out; no holder only when nobody is named; data fits only where the tier list counts a hit;
 * - a rule holder on the board, without the trait, never late-game; early holders legal and not late-game;
 * - the board is the comp's own (its emblems kept): an emblem shown is a placed copy or one the board wore there,
 *   one copy never shows twice (copies of an emblem on the row = the board's or the placed ones, whichever is more),
 *   ≤ 3 items with every placed copy among them, never an added copy beside an item filling every slot;
 * - steps = the board with just the placed copies against it with no emblem, never at a quest-only tier; a rule fit of a
 *   trait-only emblem always at a new breakpoint; every copy without a place says why; stands = the placed traits with no
 *   step, at the count the row's crest shows.
 */
export function rowFailures(row: EmblemCompRow, setNumber: number, selection: readonly string[]): string[] {
  const f = factsFor(setNumber);
  const failures: string[] = [];
  const onBoard = new Set(row.comp.units.map((unit) => unit.champId));
  const legalHolder = (unitId: string, emblemId: string) => onBoard.has(unitId) && !f.traitsOf(unitId).includes(f.emblemTrait.get(emblemId)!);
  const emblemsOn = (items: readonly string[]) => items.flatMap((id) => f.emblemOf(id) ?? []);
  const boardWearers = (emblemId: string) => row.comp.units.filter((unit) => emblemsOn(unit.items).includes(emblemId)).map((unit) => unit.champId);

  if (row.fits.length !== selection.length) failures.push('one fit per selected copy');
  for (const fit of row.fits) {
    if (fit.source === 'none') {
      if (fit.holderId) failures.push('holder without a fit');
      if (!fit.reason) failures.push('no reason for a copy without a place');
      continue;
    }
    if (fit.holderId && fit.holderSource !== fit.source) failures.push('holder source');
    if (fit.source === 'data') {
      // The tier list's hit: the same usage, the same share floor; a listed build (no counted boards) shows no share
      const use = compItemUsage(row.comp).get(fit.emblemId);
      if (!use || use.share < ITEM_HIT_SHARE || fit.share !== (use.games > 0 ? use.share : undefined)) failures.push('data fit under the hit share');
      const named = [
        ...(use?.holders ?? []),
        ...(row.comp.emblemUse?.filter((entry) => f.emblemOf(entry.itemId) === fit.emblemId).flatMap((entry) => entry.holders.map((holder) => holder.unitId)) ?? []),
        ...boardWearers(fit.emblemId),
      ];
      if (!fit.holderId) {
        if (named.length) failures.push(`no holder for ${fit.emblemId} although one is named`);
      } else if (!named.includes(fit.holderId)) {
        failures.push(`data holder ${fit.holderId} nobody names`);
      } else if (fit.offBoard) {
        if (onBoard.has(fit.holderId)) failures.push('off-board flag on a board unit');
      } else if (!legalHolder(fit.holderId, fit.emblemId)) {
        failures.push(`illegal holder ${fit.holderId} for ${fit.emblemId}`);
      }
    } else {
      if (!fit.holderId || !legalHolder(fit.holderId, fit.emblemId)) failures.push(`illegal holder ${fit.holderId} for ${fit.emblemId}`);
      if (fit.holderId && f.lateGame(fit.holderId)) failures.push('late-game rule holder');
      if (fit.offBoard) failures.push('off-board rule holder');
    }
    if (fit.lateGame !== undefined && (fit.offBoard || fit.lateGame !== f.lateGame(fit.holderId!))) failures.push('late-game flag');
    if (fit.earlyHolderId && (!legalHolder(fit.earlyHolderId, fit.emblemId) || f.lateGame(fit.earlyHolderId))) failures.push('early holder');
  }
  if (!row.itemFit) failures.push('a row carries the tier list fit');

  const placedCopies = row.fits.filter((fit) => fit.holderId && !fit.offBoard);
  if (row.board.reduce((sum, unit) => sum + unit.emblemIds.length, 0) !== placedCopies.length) failures.push('placed copies');
  if (row.board.length !== row.comp.units.length || row.board.some((unit, i) => unit.champId !== row.comp.units[i].champId)) failures.push('not the comp\'s board');
  for (const [i, unit] of row.board.entries()) {
    const own = emblemsOn(row.comp.units[i].items);
    const traits = unit.emblemIds.map((id) => f.emblemTrait.get(id));
    if (new Set(traits).size !== traits.length) failures.push(`two emblems of one trait on ${unit.champId}`);
    if (unit.emblemIds.length > 3) failures.push('more than 3 emblems');
    if (unit.items.length > 3) failures.push(`${unit.items.length} items on ${unit.champId}`);
    const shown = emblemsOn(unit.items);
    for (const id of unit.emblemIds) {
      if (!unit.items.includes(id)) failures.push(`placed emblem missing from ${unit.champId}'s items`);
      if (!row.fits.some((fit) => fit.emblemId === id && fit.holderId === unit.champId && !fit.offBoard)) failures.push('badge without a fit');
      shown.splice(shown.indexOf(id), 1);
    }
    if (shown.some((id) => !own.includes(id))) failures.push(`emblem shown on ${unit.champId} that is neither placed nor the board's`);
    const added = unit.emblemIds.filter((id) => !own.includes(id));
    if (added.length && unit.items.some(f.fullSlotItem)) failures.push(`emblem added beside a full-slot item on ${unit.champId}`);
  }
  for (const emblemId of new Set(selection)) {
    const before = row.comp.units.reduce((sum, unit) => sum + emblemsOn(unit.items).filter((id) => id === emblemId).length, 0);
    const placed = placedCopies.filter((fit) => fit.emblemId === emblemId).length;
    const after = row.board.reduce((sum, unit) => sum + emblemsOn(unit.items).filter((id) => id === emblemId).length, 0);
    if (after !== Math.max(before, placed)) failures.push(`${emblemId} shows ${after} times (board ${before}, placed ${placed})`);
  }
  // What the placed copies reach on their own: no emblem against just them (the board's other emblems are not the player's)
  const before = f.counts(row.comp.units.map((unit) => ({ ...unit, emblemIds: [] })));
  const after = f.counts(row.board);
  const expected = [...new Set(selection.map((id) => f.emblemTrait.get(id)!))].flatMap((traitId) => {
    const from = f.active(traitId, before.get(traitId) ?? 0);
    const to = f.active(traitId, after.get(traitId) ?? 0);
    return to > from ? [{ traitId, from, to }] : [];
  });
  if (JSON.stringify(expected) !== JSON.stringify(row.steps)) failures.push(`steps ${JSON.stringify(row.steps)} != ${JSON.stringify(expected)}`);
  const stepped = (emblemId: string) => expected.some((step) => step.traitId === f.emblemTrait.get(emblemId));
  for (const fit of row.fits) {
    if (fit.source === 'rule' && !stepped(fit.emblemId) && !f.ownBonus.has(fit.emblemId)) failures.push(`step-less rule fit for ${fit.emblemId}`);
  }
  // Where the copies that reach no new tier leave their trait: only when the crest of the shown board says the same count
  const shownCounts = f.counts(row.board.map((unit) => ({ ...unit, emblemIds: emblemsOn(unit.items) })));
  const stands = [...new Set(placedCopies.map((fit) => f.emblemTrait.get(fit.emblemId)!))]
    .filter((traitId) => !expected.some((step) => step.traitId === traitId) && (after.get(traitId) ?? 0) === (shownCounts.get(traitId) ?? 0))
    .map((traitId) => {
      const count = after.get(traitId) ?? 0;
      const next = f.reachable.get(traitId)!.filter((n) => n > count).sort((a, b) => a - b)[0];
      return { traitId, count, tier: f.active(traitId, count), ...(next ? { next } : {}) };
    });
  const byTrait = (a: { traitId: string }, b: { traitId: string }) => a.traitId.localeCompare(b.traitId);
  if (JSON.stringify([...row.stands].sort(byTrait)) !== JSON.stringify(stands.sort(byTrait))) failures.push(`stands ${JSON.stringify(row.stands)} != ${JSON.stringify(stands)}`);
  for (const step of row.steps) {
    if (!f.reachable.get(step.traitId)?.includes(step.to)) failures.push(`unreachable tier ${step.traitId} ${step.to}`);
    if (f.questOnly.get(step.traitId)?.includes(step.to)) failures.push(`quest-only tier ${step.traitId}`);
  }
  return failures;
}
