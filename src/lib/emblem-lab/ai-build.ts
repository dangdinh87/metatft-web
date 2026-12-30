/**
 * Emblem Lab "Tự xếp đội" › "AI gợi ý": the model's side of POST /api/emblem-lab/ai-build, kept pure so it is tested
 * without a model (scripts/test-emblem-ai-build.ts).
 *
 * The model chooses, it does not invent (owner 31/12/2026: "phần AI gợi ý cũng ko tốt"). Asked for eight units out of
 * the whole set it answered with the page's own first suggestion made worse: 7 of 8 units the same, two of three
 * emblems doing nothing. Now it reads the boards the site's builder found and the page does not show (`aiBuildOptions`:
 * every copy works, each on a unit that uses it), picks the ones to play, may change a unit or two, and says why. An
 * edit stands only when the builder scores it as good as the board it started from; otherwise that board is the answer.
 * Holders, traits and items are always the builder's; the explanation keeps no sentence with a number or a unit that is
 * not on the board.
 */
import { mergeStaticAndLiveComps } from '../../components/comps/merge-live-comps';
import { champById, traitById } from '../../data/gameData';
import { isThinComp } from '../consensus/rare-comp';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { AUTOBUILD, autoBuildComps, buildLineup, sharedUnits, type AutoBuildComp, type AutoCopyEffect, type AutoSwap } from './emblem-autobuild';
import { canonicalEmblemId, type EmblemRules } from './emblem-rules';
import type { EmblemTraitStep } from './types';

export const AI_BUILD = {
  maxEmblems: 3,
  /** Comps asked of the model / returned */
  maxComps: 2,
  /** Boards offered to the model */
  options: 8,
  /** An edited board may score this much under the board it started from (places) */
  scoreSlack: 0.05,
  /** Longest explanation kept, in characters */
  maxExplain: 280,
} as const;

/** One comp of the answer, every fact computed by code */
export interface AiBuiltComp {
  units: BoardUnit[];
  /** One per picked copy, in selection order */
  emblems: Array<{ emblemId: string; holderId: string; effect: AutoCopyEffect }>;
  carries: string[];
  steps: EmblemTraitStep[];
  /** The tier-list comp it starts from, what changed, and who joins at level 9 */
  baseCompId: string;
  swaps: AutoSwap[];
  addAt9?: AutoBuildComp['addAt9'];
  /** The model's short explanation; absent when it did not describe this board */
  explain?: string;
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

export interface AiBuildOptions {
  /** What the page's "Đội gợi ý" already lists: the AI never repeats these */
  shown: AutoBuildComp[];
  /** The next boards, best first */
  options: AutoBuildComp[];
}

export function aiBuildOptions(rules: EmblemRules, pool: readonly MetaComp[], picked: readonly string[]): AiBuildOptions {
  const { comps } = autoBuildComps(pool, rules, picked, AUTOBUILD.maxComps + AI_BUILD.options);
  return { shown: comps.slice(0, AUTOBUILD.maxComps), options: comps.slice(AUTOBUILD.maxComps) };
}

// ---- prompt ----

type Lang = 'vi' | 'en';
const unitLabel = (id: string, lang: Lang) => (lang === 'vi' ? champById.get(id)?.name : champById.get(id)?.nameEn) || champById.get(id)?.name || id;
const traitLabel = (id: string, lang: Lang) => (lang === 'vi' ? traitById.get(id)?.name : traitById.get(id)?.nameEn) || traitById.get(id)?.name || id;
const optionKey = (i: number) => String.fromCharCode(65 + i);

/** System + user message for the picks. Unit and trait names are the page's, so the explanation speaks them too. */
export function buildAiPrompt(rules: EmblemRules, { shown, options }: AiBuildOptions, picked: readonly string[], lang: Lang): { system: string; user: string } {
  const unit = (id: string) => unitLabel(id, lang);
  const trait = (id: string) => traitLabel(id, lang);
  const system = [
    'You advise a Teamfight Tactics player who holds the emblems listed. The boards below are checked: every emblem works on them. Choose the 2 you would play, different from each other.',
    'Prefer a board with a clear carry, a solid frontline, and emblems that take its main trait higher.',
    'Keep the board as listed, or change at most 2 units (never a unit marked *) when that makes it clearly stronger. Use only the units listed, spelled exactly, 8 different units, never one marked L9.',
    'In "why" call units by name, only units on that board. Never write numbers or statistics there, and never say what an emblem, a trait or an item does: the page already shows it.',
    `Answer with JSON only, no prose, no code fence: {"comps":[{"board":"<letter>","units":["Unit",...8],"why":"<2 short sentences in ${lang === 'vi' ? 'Vietnamese, plain gamer tone' : 'English'}: who deals the damage, who holds the front, when to play it>"}]}`,
  ].join('\n');

  const line = (comp: AutoBuildComp) => comp.board.map((u) => `${unit(u.champId)}${u.items.length - u.emblemIds.length >= 2 ? '*' : ''}`).join(', ');
  const optionLines = options.map((comp, i) => [
    `${optionKey(i)}: ${line(comp)}`,
    `carry ${comp.carries.slice(0, 2).map(unit).join(', ')}`,
    `emblems ${comp.copies.map((copy) => `${trait(rules.emblemById.get(copy.emblemId)!.traitId)} on ${unit(copy.holderId!)}`).join(', ')}`,
    `opens ${comp.steps.map((step) => `${trait(step.traitId)} ${step.to}`).join(', ') || 'the emblem\'s own bonus'}`,
  ].join(' | '));
  const traitLines = [...rules.traits.values()]
    .filter((t) => t.breakpoints.length > 1 || (t.breakpoints[0] ?? 1) > 1)
    .map((t) => `${trait(t.id)}: ${t.breakpoints.join('/')}`);
  const unitLines = [...rules.units.values()]
    .sort((a, b) => a.cost - b.cost || unit(a.id).localeCompare(unit(b.id)))
    .map((u) => `${unit(u.id)} ${u.cost}${u.lateGame ? ' L9' : ''}: ${u.traitIds.map(trait).join(', ')}`);
  const user = [
    'Traits (tiers):',
    ...traitLines,
    '',
    'Units (cost: traits):',
    ...unitLines,
    '',
    `Emblems held: ${picked.map((id) => trait(rules.emblemById.get(id)!.traitId)).join(', ')}`,
    '',
    'Already shown to the player, do not repeat:',
    ...shown.map(line),
    '',
    'Boards to choose from, best first (* = carries items):',
    ...optionLines,
  ].join('\n');
  return { system, user };
}

// ---- parse ----

interface RawComp {
  board?: unknown;
  units?: unknown;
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

const nameIndexes = new WeakMap<EmblemRules, Map<string, string>>();

/** nameKey of every unit's names (Vietnamese and English) → unit id */
function unitNames(rules: EmblemRules): Map<string, string> {
  const hit = nameIndexes.get(rules);
  if (hit) return hit;
  const units = new Map<string, string>();
  for (const unit of rules.units.values()) {
    const champ = champById.get(unit.id);
    for (const label of [champ?.nameEn, champ?.name]) if (label && !units.has(nameKey(label))) units.set(nameKey(label), unit.id);
  }
  nameIndexes.set(rules, units);
  return units;
}

const strings = (value: unknown, max: number): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, max).map((v) => v.slice(0, 60)) : [];

// ---- answer ----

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

/** Words of a sentence about an emblem or an item, in the two languages asked */
const ABOUT_ITEMS = /(?<!\p{L})(ấn|emblems?|huy hiệu|biểu tượng|tộc|hệ|traits?|trang bị|items?)(?!\p{L})/iu;

/**
 * `explain` without the sentences naming a unit that is not on the board, nor those about an emblem or a trait: the
 * models make the effect up ("Hitmaker giúp bắn nhanh", it gives Attack Damage; "Ngoại Đạo tăng độ sống", it is crit)
 * and the row already says who wears what and which tier it opens.
 */
function aboutBoard(rules: EmblemRules, explain: string | undefined, onBoard: ReadonlySet<string>): string | undefined {
  if (!explain) return undefined;
  const words = (text: string) => ` ${text.normalize('NFC').replace(/[^\p{L}\p{N}'& ]/gu, ' ').replace(/\s+/g, ' ')} `;
  const others = [...rules.units.keys()].filter((id) => !onBoard.has(id)).flatMap((id) => {
    const champ = champById.get(id);
    // Two Akali forms share a name: absent only when neither is there
    return [champ?.name, champ?.nameEn].filter((name): name is string => Boolean(name) && ![...onBoard].some((on) => champById.get(on)?.name === name || champById.get(on)?.nameEn === name));
  }).map(words);
  const traits = [...rules.traits.keys()].flatMap((id) => [traitById.get(id)?.name, traitById.get(id)?.nameEn]).filter((name): name is string => Boolean(name)).map(words);
  const kept = (explain.match(/[^.!?]+[.!?]?/g) ?? []).map((s) => s.trim()).filter((s) => s && !ABOUT_ITEMS.test(s) && ![...others, ...traits].some((name) => words(s).toLowerCase().includes(name.toLowerCase())));
  return kept.join(' ') || undefined;
}

/**
 * The comps of a model answer. Each names a board by its letter; its units stand when the builder scores that lineup
 * as good as the board (AI_BUILD.scoreSlack) and it repeats nothing on the page, else the board itself is the answer
 * and the model's words go (they describe another lineup). An answer naming no board of the list is dropped.
 */
export function readAiAnswer(rules: EmblemRules, pool: readonly MetaComp[], picked: readonly string[], { shown, options }: AiBuildOptions, text: string): AiBuiltComp[] {
  const out: AutoBuildComp[] = [];
  const answers: AiBuiltComp[] = [];
  const names = unitNames(rules);
  const repeats = (comp: AutoBuildComp) => [...shown, ...out].some((other) => sharedUnits(other.board, comp.board) >= AUTOBUILD.level - 1);
  for (const raw of parseAiAnswer(text)) {
    const option = options[optionIndex(raw.board)];
    if (!option || out.some((comp) => comp.seed.id === option.seed.id)) continue;
    const units = strings(raw.units, 14).flatMap((label) => names.get(nameKey(label.replace(/\*/g, ''))) ?? []);
    const kept = !units.length || (units.length === AUTOBUILD.level && sharedUnits(option.board, units.map((champId) => ({ champId }))) === AUTOBUILD.level);
    const edited = kept ? undefined : buildLineup(pool, rules, picked, option.seed, units);
    const stands = edited && edited.score >= option.score - AI_BUILD.scoreSlack && !repeats(edited);
    const comp = stands ? edited : option;
    if (repeats(comp)) continue;
    out.push(comp);
    const onBoard = new Set([...comp.board.map((unit) => unit.champId), ...(comp.addAt9 ? [comp.addAt9.champId] : [])]);
    const explain = kept || stands ? aboutBoard(rules, cleanExplain(raw.why), onBoard) : undefined;
    answers.push({
      units: comp.board.map(({ emblemIds: _e, ...unit }) => unit),
      emblems: comp.copies.map((copy) => ({ emblemId: copy.emblemId, holderId: copy.holderId!, effect: copy.effect })),
      carries: comp.carries,
      steps: comp.steps,
      baseCompId: comp.seed.id,
      swaps: comp.swaps,
      ...(comp.addAt9 ? { addAt9: comp.addAt9 } : {}),
      ...(explain ? { explain } : {}),
    });
  }
  return answers;
}

/** "B", "Board B", "b:" → 1; −1 for anything else */
function optionIndex(raw: unknown): number {
  const letter = typeof raw === 'string' ? /(?:^|\s)([a-z])\W*$/i.exec(raw.trim())?.[1] : undefined;
  return letter ? letter.toUpperCase().charCodeAt(0) - 65 : -1;
}
