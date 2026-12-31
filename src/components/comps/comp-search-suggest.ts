/**
 * Suggestions of the comp list search box (MetaTFT-style "Filter Comps" combobox, owner 14/12/2026).
 *
 * Typing still filters the list live by free text (comp-search.ts). On top of that the box suggests the
 * units, traits and items the query names, each with how many listed comps carry it, so one pick turns a
 * fuzzy word ("an" hits Annie, Ashe, Thanh Kiếm…) into an exact filter. Units and items become chips in
 * the box; traits go to the Tộc/Hệ picker (one place for trait picks).
 *
 * Pure functions only (no React, no game data imports): tested by `npm run test:comp-search-suggest`.
 */
import { entityMatchesSearch, normalizeSearch } from '../../lib/tft-aliases';
import { editDistanceWithin, skippedLettersMatch, typoBudget } from './comp-search';

export type SearchChipKind = 'unit' | 'item' | 'augment';

/** An exact filter picked from the suggestions: the comp must play this unit / build this item. */
export interface SearchChip {
  kind: SearchChipKind;
  id: string;
}

export type SuggestKind = 'unit' | 'trait' | 'item' | 'augment';

export interface SuggestEntity {
  kind: SuggestKind;
  /** Champion apiName, trait apiName or canonical item id */
  id: string;
  name: string;
  nameEn?: string;
  /** Listed comps carrying it: suggestions at 0 would empty the list, so they are never offered */
  count: number;
}

/** Key of one entity in a comp's entity set (`unit:TFT19_Ahri`, `item:TFT_Item_InfinityEdge`). */
export const entityKey = (kind: SuggestKind, id: string): string => `${kind}:${id}`;

/** Every unit and item key of one comp's board, for chip filtering and suggestion counts. */
export function compEntityKeys(
  units: ReadonlyArray<{ champId: string; items: ReadonlyArray<string> }>,
  canonicalItem: (raw: string) => string
): Set<string> {
  const keys = new Set<string>();
  for (const u of units) {
    keys.add(entityKey('unit', u.champId));
    for (const raw of u.items) keys.add(entityKey('item', canonicalItem(raw)));
  }
  return keys;
}

/** How many comps carry each key (suggestion counts). */
export function countEntityKeys(perComp: Iterable<ReadonlySet<string>>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const keys of perComp) for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  return counts;
}

const KIND_ORDER: Record<SuggestKind, number> = { unit: 0, trait: 1, item: 2, augment: 3 };

/** Strength of an augment's hit: behind the real hits (0–2), ahead of the misspelt ones (3, 4) */
const AFTER_NAMES = 2.5;

/**
 * How a query hits an entity, best first; -1 = no hit.
 *  0: a word of the VI/EN name starts with it (1 letter too: "b" → Braum, Bard…). Name start and word start
 *     rank alike, so "kiem" lists Vô Cực Kiếm (19 comps) before Kiếm Tử Thần (5).
 *  1: an alias / compact form hits (tft-aliases: "ie", "kaisa", "guinsoo").
 *  2: 2+ letters inside a word ("um" → Braum, Amumu; owner 14/12/2026: "braum mà search um ko ra?").
 *  3: a misspelt word, 1 typo up to 5 letters, 2 beyond ("vane" → Vayne; owner 15/12/2026).
 *  4: a word typed with letters left out ("reton" → Renekton; owner 16/12/2026).
 *
 * An augment counts from three letters on and only by its name or a word start in it (0), after everything else that
 * hits by name, alias or middle: there are 361 of them, made of everyday words, and one can suit thirty comps.
 */
function matchStrength(entity: SuggestEntity, q: string): number {
  const names = [entity.name, entity.nameEn].filter((n): n is string => Boolean(n)).map(normalizeSearch);
  const starts = names.some((n) => n.startsWith(q) || n.replace(/ /g, '').startsWith(q) || n.includes(` ${q}`));
  if (entity.kind === 'augment') return starts && q.length >= 3 ? AFTER_NAMES : -1;
  if (starts) return 0;
  if (entityMatchesSearch(entity, q)) return 1;
  // Spaces kept: the run-together form would hit across words ("quythumorello" holds "um")
  if (q.length >= 2 && names.some((n) => n.includes(q))) return 2;
  const budget = typoBudget(q.length);
  if (budget > 0 && !q.includes(' ')) {
    const words = names.flatMap((n) => [...n.split(' '), n.replace(/ /g, '')]);
    if (words.some((w) => editDistanceWithin(q, w, budget) <= budget)) return 3;
    if (words.some((w) => skippedLettersMatch(q, w))) return 4;
  }
  return -1;
}

/**
 * Entities the query names, best first: word-start hits, then aliases, then mid-word hits; within each,
 * the most played (more comps); units before traits before items on a tie. Entities already picked and
 * those no listed comp carries are left out.
 */
export function rankSuggestions(
  entities: ReadonlyArray<SuggestEntity>,
  query: string,
  { limit = 7, exclude }: { limit?: number; exclude?: ReadonlySet<string> } = {}
): SuggestEntity[] {
  const q = normalizeSearch(query);
  if (!q) return [];
  return entities
    .filter((e) => e.count > 0 && !exclude?.has(entityKey(e.kind, e.id)))
    .map((e) => ({ e, strength: matchStrength(e, q) }))
    .filter((x) => x.strength >= 0)
    .sort(
      (a, b) =>
        a.strength - b.strength ||
        b.e.count - a.e.count ||
        KIND_ORDER[a.e.kind] - KIND_ORDER[b.e.kind] ||
        a.e.name.localeCompare(b.e.name, 'vi')
    )
    .slice(0, limit)
    .map((x) => x.e);
}

/**
 * What the menu offers before anything is typed: the units most comps play, or with chips picked, the
 * units that most often go with them (counts are already over the chip-filtered comps).
 */
export function popularSuggestions(
  entities: ReadonlyArray<SuggestEntity>,
  { limit = 6, exclude }: { limit?: number; exclude?: ReadonlySet<string> } = {}
): SuggestEntity[] {
  return entities
    .filter((e) => e.kind === 'unit' && e.count > 0 && !exclude?.has(entityKey(e.kind, e.id)))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'))
    .slice(0, limit);
}

/** One character folded like normalizeSearch (lowercase, no Vietnamese marks, đ → d); other symbols → ' '. */
function foldChar(ch: string): string {
  const f = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  return /^[a-z0-9]$/.test(f) ? f : ' ';
}

/**
 * Where the query shows in a displayed name, accents ignored ("vo cuc" → the "Vô Cực" of "Vô Cực Kiếm"),
 * as [start, end) in the name's own characters; a word start wins over a mid-word hit. Null when the
 * name itself does not contain it (an alias or the other language matched).
 */
export function matchRange(name: string, query: string): [number, number] | null {
  const q = normalizeSearch(query);
  if (!q) return null;
  const chars = Array.from(name);
  const folded = chars.map(foldChar).join('');
  let at = -1;
  for (let i = folded.indexOf(q); i >= 0; i = folded.indexOf(q, i + 1)) {
    if (i === 0 || folded[i - 1] === ' ') {
      at = i;
      break;
    }
    if (at < 0) at = i;
  }
  if (at < 0) return null;
  // Array.from keeps one entry per code point, so folded indexes map back 1:1 to the name's characters
  const start = chars.slice(0, at).join('').length;
  return [start, start + chars.slice(at, at + q.length).join('').length];
}
