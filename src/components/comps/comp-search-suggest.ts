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

export type SearchChipKind = 'unit' | 'item';

/** An exact filter picked from the suggestions: the comp must play this unit / build this item. */
export interface SearchChip {
  kind: SearchChipKind;
  id: string;
}

export type SuggestKind = 'unit' | 'trait' | 'item';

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

/** True when the comp carries every picked chip (chips combine with AND, like typed words). */
export function compMatchesChips(keys: ReadonlySet<string> | undefined, chips: ReadonlyArray<SearchChip>): boolean {
  if (chips.length === 0) return true;
  if (!keys) return false;
  return chips.every((c) => keys.has(entityKey(c.kind, c.id)));
}

/** How many comps carry each key (suggestion counts). */
export function countEntityKeys(perComp: Iterable<ReadonlySet<string>>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const keys of perComp) for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  return counts;
}

const KIND_ORDER: Record<SuggestKind, number> = { unit: 0, trait: 1, item: 2 };

/** 0 = a name starts with the query, 1 = a word of a name does, 2 = alias / mid-word hit. */
function matchStrength(entity: SuggestEntity, q: string): number {
  const names = [entity.name, entity.nameEn].filter((n): n is string => Boolean(n)).map(normalizeSearch);
  if (names.some((n) => n.startsWith(q) || n.replace(/ /g, '').startsWith(q))) return 0;
  if (names.some((n) => n.includes(` ${q}`))) return 1;
  return 2;
}

/**
 * Entities the query names, best first: a name that starts with the query beats a word-start hit beats an
 * alias; then the most played (more comps); units before traits before items on a tie. Entities already
 * picked and those no listed comp carries are left out.
 */
export function rankSuggestions(
  entities: ReadonlyArray<SuggestEntity>,
  query: string,
  { limit = 7, exclude }: { limit?: number; exclude?: ReadonlySet<string> } = {}
): SuggestEntity[] {
  const q = normalizeSearch(query);
  if (!q) return [];
  return entities
    .filter((e) => e.count > 0 && !exclude?.has(entityKey(e.kind, e.id)) && entityMatchesSearch(e, q))
    .map((e) => ({ e, strength: matchStrength(e, q) }))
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
