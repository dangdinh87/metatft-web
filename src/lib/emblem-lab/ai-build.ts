/**
 * Emblem Lab "Tự xếp đội" › "AI ráp": the model's side of POST /api/emblem-lab/ai-build, kept pure so it is tested
 * without a model (scripts/test-emblem-ai-build.ts). The prompt (compact set data, the emblem rules, strong comps of
 * the server), the parse of the model's JSON, and the repair: the model's names are mapped back to the set's units
 * (unknown ones dropped), the lineup is brought to 8 units, every holder is checked against the game's emblem rules
 * (moved when illegal), a copy that does nothing gets one swap toward its trait or the comp is refused, the traits are
 * counted by code (the model's numbers are never read), and the explanation keeps no sentence with a number in it.
 */
import { mergeStaticAndLiveComps } from '../../components/comps/merge-live-comps';
import { champById, traitById } from '../../data/gameData';
import { isThinComp } from '../consensus/rare-comp';
import type { BoardUnit, MetaComp } from '../../types/tft';
import {
  autoBuildSeeds,
  boardWithCopies,
  buildEvidence,
  freeHex,
  liftSteps,
  placeCopies,
  seedLineup,
  type Slot,
} from './emblem-autobuild';
import { activeBreakpoint, canonicalEmblemId, isEmblemItem, suitsEmblemDamage, traitCounts, type EmblemRules } from './emblem-rules';
import type { EmblemTraitStep } from './types';

export const AI_BUILD = {
  level: 8,
  maxEmblems: 3,
  /** Comps asked of the model / returned */
  maxComps: 2,
  /** Fewer units the model named right than this: the comp is refused, not rebuilt */
  minNamedUnits: 5,
  /** Strong comps of the server in the prompt */
  promptComps: 8,
  /** Longest explanation kept, in characters */
  maxExplain: 280,
} as const;

/** What the server repaired in a model comp (shown nowhere as text; tests and logs read it) */
export type AiRepair = 'unit-unknown' | 'unit-duplicate' | 'unit-late' | 'unit-trimmed' | 'unit-filled' | 'holder-moved' | 'unit-swapped';

/** Repairs after which the model's explanation no longer describes the comp shown */
const REWRITES: readonly AiRepair[] = ['unit-trimmed', 'unit-filled', 'unit-swapped', 'holder-moved'];

/** One comp of the answer, every fact recomputed by code */
export interface AiBuiltComp {
  units: BoardUnit[];
  /** One per picked copy, in selection order */
  emblems: Array<{ emblemId: string; holderId: string }>;
  carries: string[];
  steps: EmblemTraitStep[];
  /** The real comp it says it starts from, when the name matched one */
  baseCompId?: string;
  /** The model's short explanation, sentences with numbers removed; absent when nothing was left */
  explain?: string;
  repairs: AiRepair[];
}

export type AiBuildError = 'bad_request' | 'rate' | 'busy' | 'timeout' | 'unavailable' | 'invalid';

export type AiBuildResponse =
  | { ok: true; comps: AiBuiltComp[]; cached: boolean }
  | { ok: false; error: AiBuildError; retryAfter?: number };

/** Riot apiNames only */
const SAFE_ID = /^[A-Za-z0-9_]{1,96}$/;

/** The picked emblems of a request body: ≤ 3 known emblem ids (a repeat = a second copy), aliases resolved */
export function parsePicks(rules: EmblemRules, raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .flatMap((id) => (typeof id === 'string' && SAFE_ID.test(id) ? canonicalEmblemId(rules, id) ?? [] : []))
    .slice(0, AI_BUILD.maxEmblems);
}

/** The comps the server grounds the model on: the tier list's for the region (merged, hidden ones out) */
export function aiBuildPool(liveComps: MetaComp[]): MetaComp[] {
  return mergeStaticAndLiveComps(liveComps).filter((comp) => !isThinComp(comp));
}

// ---- prompt ----

const nameOf = (id: string) => champById.get(id)?.nameEn || champById.get(id)?.name || id;
const traitName = (id: string) => traitById.get(id)?.nameEn || traitById.get(id)?.name || id;

/** System + user message for the picks. Names are English (the model's language of the game); `why` in the page's. */
export function buildAiPrompt(rules: EmblemRules, pool: readonly MetaComp[], picked: readonly string[], lang: 'vi' | 'en'): { system: string; user: string } {
  const system = [
    'You assemble Teamfight Tactics comps for a player who holds the emblems listed. Use ONLY the units, traits and emblems listed below, spelled exactly.',
    'Rules: exactly 8 units for level 8; no unit twice; never a unit marked L9. An emblem gives its trait to its holder. A holder must not already have that trait, cannot hold two emblems of the same trait, and holds at most 3 emblems.',
    'Every emblem must matter: with it, its trait reaches a higher tier than without it.',
    'Prefer the frame of one of the strong comps listed (keep its carries and main tank, swap as few units as you can).',
    'Never write numbers, percentages, placements or statistics anywhere in "why".',
    `Answer with JSON only, no prose, no code fence: {"comps":[{"base":"<strong comp name or empty>","units":["Unit",...8],"emblems":[{"emblem":"<emblem trait>","holder":"Unit"}],"carries":["Unit"],"why":"<2 short sentences in ${lang === 'vi' ? 'Vietnamese, plain gamer tone' : 'English'}>"}]} with 1 or 2 comps.`,
  ].join('\n');

  const emblemLines = picked.map((id) => traitName(rules.emblemById.get(id)!.traitId));
  const traitLines = [...rules.traits.values()]
    .filter((trait) => trait.breakpoints.length > 1 || (trait.breakpoints[0] ?? 1) > 1)
    .map((trait) => `${traitName(trait.id)}: ${trait.breakpoints.join('/')}`);
  const unitLines = [...rules.units.values()]
    .sort((a, b) => a.cost - b.cost || nameOf(a.id).localeCompare(nameOf(b.id)))
    .map((unit) => `${nameOf(unit.id)} ${unit.cost}${unit.lateGame ? ' L9' : ''}: ${unit.traitIds.map(traitName).join(', ')}`);
  const strong = autoBuildSeeds(pool)
    .filter((comp) => (comp.gamesSampled ?? 0) > 0)
    .sort((a, b) => a.avgPlace - b.avgPlace)
    .slice(0, AI_BUILD.promptComps)
    .map((comp) => `${comp.nameEn || comp.name}: ${seedLineup(rules, comp).map((slot) => nameOf(slot.champId)).join(', ')}`);
  const user = [
    `Emblems held: ${emblemLines.join(', ')}`,
    '',
    'Traits (tiers):',
    ...traitLines,
    '',
    'Units (cost: traits):',
    ...unitLines,
    '',
    'Strong comps on this server now, best first:',
    ...strong,
  ].join('\n');
  return { system, user };
}

// ---- parse ----

interface RawComp {
  base?: unknown;
  units?: unknown;
  emblems?: unknown;
  carries?: unknown;
  why?: unknown;
}

/** The comps of the model's answer: the first JSON object in the text (a code fence or prose around it is cut) */
export function parseAiAnswer(text: string): RawComp[] {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { comps?: unknown };
    return Array.isArray(parsed?.comps) ? (parsed.comps.filter((c) => c && typeof c === 'object') as RawComp[]).slice(0, AI_BUILD.maxComps) : [];
  } catch {
    return [];
  }
}

/** Lower case, no diacritics, letters and digits only: "Kai'Sa" = "kaisa", "Nunu & Willump" = "nunuwillump" */
export function nameKey(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
}

interface NameIndex {
  units: Map<string, string>;
  traits: Map<string, string>;
}
const nameIndexes = new WeakMap<EmblemRules, NameIndex>();

function names(rules: EmblemRules): NameIndex {
  const hit = nameIndexes.get(rules);
  if (hit) return hit;
  const units = new Map<string, string>();
  for (const unit of rules.units.values()) {
    const champ = champById.get(unit.id);
    for (const label of [champ?.nameEn, champ?.name]) if (label && !units.has(nameKey(label))) units.set(nameKey(label), unit.id);
  }
  const traits = new Map<string, string>();
  for (const trait of rules.traits.values()) {
    const data = traitById.get(trait.id);
    for (const label of [data?.nameEn, data?.name]) if (label) traits.set(nameKey(label), trait.id);
  }
  const index = { units, traits };
  nameIndexes.set(rules, index);
  return index;
}

const strings = (value: unknown, max: number): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, max).map((v) => v.slice(0, 60)) : [];

// ---- repair ----

/**
 * One model comp checked and repaired against the game rules, or null when it cannot stand: fewer than
 * AI_BUILD.minNamedUnits units named right, a copy with no legal holder, or a copy that still does nothing after one
 * swap toward its trait.
 */
export function repairAiComp(rules: EmblemRules, pool: readonly MetaComp[], picked: readonly string[], raw: RawComp): AiBuiltComp | null {
  const index = names(rules);
  const repairs = new Set<AiRepair>();
  const roster = new Set<string>();
  const ids: string[] = [];
  for (const label of strings(raw.units, 14)) {
    const id = index.units.get(nameKey(label));
    const unit = id ? rules.units.get(id) : undefined;
    if (!unit) {
      repairs.add('unit-unknown');
      continue;
    }
    if (roster.has(unit.rosterKey)) {
      repairs.add('unit-duplicate');
      continue;
    }
    if (unit.lateGame) {
      repairs.add('unit-late');
      continue;
    }
    roster.add(unit.rosterKey);
    ids.push(unit.id);
  }
  if (ids.length < AI_BUILD.minNamedUnits) return null;

  const baseKey = typeof raw.base === 'string' ? nameKey(raw.base) : '';
  const base = baseKey ? pool.find((comp) => nameKey(comp.nameEn || '') === baseKey || nameKey(comp.name) === baseKey) : undefined;

  // The model's holders, by emblem (its "emblem" may be the trait or the emblem's name)
  const wanted = new Map<string, string[]>();
  if (Array.isArray(raw.emblems)) {
    for (const entry of raw.emblems.slice(0, 6) as Array<{ emblem?: unknown; holder?: unknown }>) {
      const label = typeof entry?.emblem === 'string' ? nameKey(entry.emblem.replace(/emblem|ấn/gi, '')) : '';
      const traitId = index.traits.get(label);
      const emblemId = picked.find((id) => rules.emblemById.get(id)!.traitId === traitId);
      const holderId = typeof entry?.holder === 'string' ? index.units.get(nameKey(entry.holder)) : undefined;
      if (emblemId && holderId) wanted.set(emblemId, [...(wanted.get(emblemId) ?? []), holderId]);
    }
  }
  const named = strings(raw.carries, 3).flatMap((label) => index.units.get(nameKey(label)) ?? []);

  let slots = toSlots(rules, pool, ids, named, base);
  if (slots.length > AI_BUILD.level) {
    // Keep the named carries and the units the model gave an emblem to; cut from the end
    const keep = new Set([...named, ...[...wanted.values()].flat()]);
    const order = [...slots].sort((a, b) => Number(keep.has(b.champId)) - Number(keep.has(a.champId)));
    slots = order.slice(0, AI_BUILD.level);
    repairs.add('unit-trimmed');
  }
  const evidence = buildEvidence(pool, rules);
  while (slots.length < AI_BUILD.level) {
    const add = fillUnit(rules, evidence, slots, picked, base);
    if (!add) break;
    slots = [...slots, newSlot(add, slots)];
    repairs.add('unit-filled');
  }
  if (slots.length < AI_BUILD.level) return null;

  const carries = named.filter((id) => slots.some((slot) => slot.champId === id));
  // The model's holder is a guess: an AP-only emblem never goes to an AD carry it named, nor the reverse (Pháp Sư on
  // Aphelios, owner 24/12/2026); placeCopies then picks a holder the bonus helps and the build says 'holder-moved'
  const wantedFit = new Map([...wanted].map(([emblemId, ids]) => [emblemId, ids.filter((id) => suitsEmblemDamage(rules, id, emblemId))]));
  let placed = placeCopies(rules, slots, picked, carries, wantedFit);
  if (placed.copies.some((copy) => copy.effect === 'none')) {
    // One swap toward the dead copy's trait: a unit of it in for the cheapest unit that is no carry
    const fixed = swapForDeadCopy(rules, evidence, slots, picked, carries, wantedFit, placed.copies);
    if (!fixed) return null;
    slots = fixed;
    placed = placeCopies(rules, slots, picked, carries, wantedFit);
    repairs.add('unit-swapped');
  }
  if (placed.copies.some((copy) => !copy.holderId || copy.effect === 'none')) return null;
  placed.copies.forEach((copy) => {
    if (!(wanted.get(copy.emblemId) ?? []).includes(copy.holderId!)) repairs.add('holder-moved');
  });

  const board = boardWithCopies(rules, slots, placed.held).map(({ emblemIds: _e, ...unit }) => unit);
  return {
    units: board,
    emblems: placed.copies.map((copy) => ({ emblemId: copy.emblemId, holderId: copy.holderId! })),
    carries: carries.length ? carries : slots.filter((slot) => slot.items.length >= 2).map((slot) => slot.champId),
    steps: liftSteps(rules, slots, placed.held, picked),
    ...(base ? { baseCompId: base.id } : {}),
    // The model's words describe the model's comp: once the server changed a unit or a holder they may not hold
    ...(cleanExplain(raw.why) && !REWRITES.some((r) => repairs.has(r)) ? { explain: cleanExplain(raw.why) } : {}),
    repairs: [...repairs],
  };
}

/**
 * Lineup slots for model ids. A unit of the named base comp's real lineup keeps its stars, hex and items there; any
 * other unit gets 2 stars (1 for a 4-5 cost), a free hex of its role, and real items only when it is a named carry
 * (from the best real comp it carries in)
 */
function toSlots(rules: EmblemRules, pool: readonly MetaComp[], ids: readonly string[], carries: readonly string[], base?: MetaComp): Slot[] {
  const frame = new Map((base ? seedLineup(rules, base) : []).map((slot) => [slot.champId, slot]));
  const slots: Slot[] = [];
  for (const id of ids) {
    const own = frame.get(id);
    const free = own && !slots.some((slot) => slot.row === own.row && slot.col === own.col);
    if (own && free) slots.push({ ...own, items: own.items.length ? own.items : carries.includes(id) ? realItems(rules, pool, id) : [] });
    else slots.push({ ...newSlot(id, slots), ...(own ? { stars: own.stars, items: own.items } : {}), ...(!own?.items.length && carries.includes(id) ? { items: realItems(rules, pool, id) } : {}) });
  }
  return slots;
}

function newSlot(champId: string, slots: readonly Slot[]): Slot {
  const taken = new Set(slots.map((slot) => `${slot.row}:${slot.col}`));
  const cost = champById.get(champId)?.cost ?? 1;
  return { champId, stars: cost >= 4 ? 1 : 2, items: [], ...freeHex(champId, taken) };
}

/** The unit's items on the best-placing real comp where it is built with two or more (emblems left out) */
export function realItems(rules: EmblemRules, pool: readonly MetaComp[], champId: string): string[] {
  let best: { items: string[]; avg: number } | undefined;
  for (const comp of pool) {
    const unit = comp.units.find((u) => u.champId === champId);
    const items = unit?.items.filter((id) => !isEmblemItem(rules, id)) ?? [];
    if (items.length >= 2 && (!best || comp.avgPlace < best.avg)) best = { items: items.slice(0, 3), avg: comp.avgPlace };
  }
  return best?.items ?? [];
}

/** A unit to fill an open slot: the named base comp's lineup first, else the unit that adds most to the lineup's traits */
function fillUnit(rules: EmblemRules, evidence: ReturnType<typeof buildEvidence>, slots: readonly Slot[], picked: readonly string[], base?: MetaComp): string | undefined {
  const onBoard = new Set(slots.map((slot) => rules.units.get(slot.champId)?.rosterKey));
  const free = (id: string) => rules.units.has(id) && !rules.units.get(id)!.lateGame && !onBoard.has(rules.units.get(id)!.rosterKey);
  const fromBase = base ? seedLineup(rules, base).map((slot) => slot.champId).find(free) : undefined;
  if (fromBase) return fromBase;
  const before = traitCounts(rules, slots);
  const emblemTraits = new Set(picked.map((id) => rules.emblemById.get(id)!.traitId));
  let best: { id: string; value: number } | undefined;
  for (const unit of rules.units.values()) {
    if (!free(unit.id)) continue;
    let value = evidence.unitEdge(unit.id);
    for (const traitId of unit.traitIds) {
      const n = before.get(traitId) ?? 0;
      value += evidence.tierValue(traitId, activeBreakpoint(rules, traitId, n + 1)) - evidence.tierValue(traitId, activeBreakpoint(rules, traitId, n));
      if (emblemTraits.has(traitId)) value += 0.2;
    }
    if (!best || value > best.value) best = { id: unit.id, value };
  }
  return best?.id;
}

function swapForDeadCopy(
  rules: EmblemRules,
  evidence: ReturnType<typeof buildEvidence>,
  slots: readonly Slot[],
  picked: readonly string[],
  carries: readonly string[],
  wanted: ReadonlyMap<string, readonly string[]>,
  copies: ReturnType<typeof placeCopies>['copies'],
): Slot[] | null {
  const dead = copies.find((copy) => copy.effect === 'none');
  if (!dead) return [...slots];
  const traitId = rules.emblemById.get(dead.emblemId)!.traitId;
  const onBoard = new Set(slots.map((slot) => rules.units.get(slot.champId)?.rosterKey));
  const ins = [...rules.units.values()]
    .filter((unit) => unit.traitIds.includes(traitId) && !unit.lateGame && !onBoard.has(unit.rosterKey))
    .sort((a, b) => evidence.unitEdge(b.id) - evidence.unitEdge(a.id));
  const outs = slots
    .filter((slot) => !carries.includes(slot.champId) && slot.items.length < 2 && !copies.some((copy) => copy.holderId === slot.champId))
    .sort((a, b) => (rules.units.get(a.champId)?.cost ?? 0) - (rules.units.get(b.champId)?.cost ?? 0));
  for (const unit of ins) {
    for (const out of outs) {
      const next = [...slots.filter((slot) => slot !== out), { ...out, champId: unit.id, items: [], stars: (unit.cost >= 4 ? 1 : 2) as 1 | 2 }];
      if (placeCopies(rules, next, picked, carries, wanted).copies.every((copy) => copy.effect !== 'none')) return next;
    }
  }
  return null;
}

/** The model's explanation, plain: markdown and links out, no sentence with a digit, ≤ 3 sentences */
export function cleanExplain(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const plain = raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/[*_`#>[\]]/g, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = plain.match(/[^.!?]+[.!?]?/g) ?? [];
  const kept = sentences.map((s) => s.trim()).filter((s) => s.length > 3 && !/\d|%/.test(s)).slice(0, 3);
  const text = kept.join(' ').slice(0, AI_BUILD.maxExplain).trim();
  return text || undefined;
}

/** The valid comps of a model answer, repaired; two that end on the same lineup count once */
export function repairAiAnswer(rules: EmblemRules, pool: readonly MetaComp[], picked: readonly string[], text: string): AiBuiltComp[] {
  const out: AiBuiltComp[] = [];
  for (const raw of parseAiAnswer(text)) {
    const comp = repairAiComp(rules, pool, picked, raw);
    if (!comp) continue;
    const key = comp.units.map((unit) => unit.champId).sort().join(',');
    if (out.some((other) => other.units.map((unit) => unit.champId).sort().join(',') === key)) continue;
    out.push(comp);
  }
  return out;
}
