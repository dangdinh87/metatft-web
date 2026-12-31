import { augmentById, champById, itemById, playableChampions, tftData, traitById } from '../data/gameData';
import { entityMatchesSearch, normalizeSearch } from '../lib/tft-aliases';
import type { MetaComp } from '../types/tft';
import { namesEntity, parseCompQuery, type Lexicon } from './comps/comp-query';
import { findComps, namedIds } from './comps/comp-query-index';
import { asksForEmblem, matchPages, type PalettePage } from './palette-pages';

/**
 * Palette results for one query over the bundled data + live comps. A plain function so the Enter key
 * can run it on the very latest text while the drawn list still waits out the typing debounce.
 */
export function searchPalette(query: string, liveComps: ReadonlyArray<MetaComp>, lexicon: Lexicon | null, pages: readonly PalettePage[]) {
  const q = query.trim().toLowerCase();
  // Accent-free + abbreviation matching ("vo cuc", "ie", "j4") on top of the substring checks
  const nq = normalizeSearch(query);
  // 1–3 letter queries ("ie", "bt", "j4") would substring-match half the dataset, so they only
  // match whole words / known abbreviations; longer queries also match anywhere in names and text.
  const short = nq.length > 0 && nq.length <= 3;
  const hit = (text?: string | null): boolean => !short && Boolean(text && text.toLowerCase().includes(q));
  // Korean, Japanese, Chinese and Thai fold to nothing here, and nothing matched every name: "징크스" listed Ahri, Akali…
  // Those names are read by the lexicon (orNamed below)
  const knownAs = (e: Parameters<typeof entityMatchesSearch>[0], text: string): boolean => text !== '' && entityMatchesSearch(e, text);
  // A 2–3 letter query that starts no name in a section may sit inside one ("um" → Braum, Amumu; owner
  // 14/12/2026). Only as a fallback, so "an" keeps its word-start hits instead of half the dataset.
  const inside = (e: { name: string; nameEn?: string }): boolean =>
    nq.length >= 2 && (normalizeSearch(e.name).includes(nq) || normalizeSearch(e.nameEn ?? '').includes(nq));
  const orInside = <T extends { name: string; nameEn?: string }>(hits: T[], pool: readonly T[]): T[] =>
    short && hits.length === 0 ? pool.filter(inside) : hits;

  // Comps, and the names a sentence or a typo holds ("đồ cho moder"), come from the tier list's search (comp-query.ts)
  const { needs, counter } = q && lexicon ? parseCompQuery(query, lexicon) : { needs: [], counter: false };
  // "counter jinx": comps that play Jinx are the opposite of the answer; her page and the assistant are what we have
  const comps = (q ? (counter ? [] : findComps(liveComps, needs)) : liveComps).slice(0, 5);
  const orNamed = <T,>(hits: T[], kind: 'unit' | 'item' | 'trait' | 'augment', byId: ReadonlyMap<string, T>): T[] =>
    hits.length > 0 ? hits : namedIds(needs, kind).flatMap((id) => byId.get(id) ?? []);

  const champHits = playableChampions
    .filter(
      (c) =>
        !q ||
        hit(c.name) ||
        hit(c.nameEn) ||
        knownAs(c, nq) ||
        c.traits.some((tr) => hit(tr)) ||
        Boolean(c.traitsEn && c.traitsEn.some((tr) => hit(tr))) ||
        hit(c.roleLabel) ||
        hit(c.roleLabelEn) ||
        hit(c.ability.name) ||
        hit(c.ability.nameEn)
    )
  // "3 vàng", "reroll 3 vàng": the champions of that cost, all of them
  const cost = needs.flatMap((n) => (n.concepts.length === 1 ? /^cost:(\d)$/.exec(n.concepts[0].key)?.[1] ?? [] : []))[0];
  const champs =
    cost && champHits.length === 0
      ? playableChampions.filter((c) => c.cost === Number(cost))
      : orNamed(orInside(champHits, playableChampions), 'unit', champById).slice(0, 6);

  const itemHits = tftData.items
    .filter(
      (i) =>
        !q ||
        hit(i.name) ||
        hit(i.nameEn) ||
        knownAs(i, nq) ||
        hit(i.desc) ||
        hit(i.descEn) ||
        hit(i.emblemTraitName) ||
        hit(i.emblemTraitNameEn)
    )
  const wantsEmblem = asksForEmblem(query);
  const itemRows = orNamed(orInside(itemHits, tftData.items), 'item', itemById);
  const isEmblem = (i: { category?: string }): boolean => i.category === 'emblem';
  const items = (wantsEmblem ? [...itemRows.filter(isEmblem), ...itemRows.filter((i) => !isEmblem(i))] : itemRows).slice(0, 5);

  // "ấn jazz" names one emblem: the page that says who plays it opens with it picked
  const namedEmblems = wantsEmblem ? namedIds(needs, 'item').flatMap((id) => itemById.get(id) ?? []).filter(isEmblem) : [];
  const onlyEmblem = namedEmblems.length === 1 ? namedEmblems[0] : wantsEmblem && items.filter(isEmblem).length === 1 ? items.find(isEmblem) : undefined;
  const emblem = pages.some((p) => p.id === 'emblemLab') ? onlyEmblem : undefined;
  const pageHits = q && !emblem ? matchPages(pages, query, !namesEntity(needs)) : [];

  const traits = q
    ? orNamed(
        orInside(
          tftData.traits.filter(
            (tr) =>
              hit(tr.name) ||
              hit(tr.nameEn) ||
              knownAs(tr, nq) ||
              hit(tr.desc) ||
              hit(tr.descEn)
          ),
          tftData.traits
        ),
        'trait',
        traitById
      ).slice(0, 4)
    : [];

  const augments = q
    ? orNamed(
        orInside(
          tftData.augments.filter(
            (a) =>
              hit(a.name) ||
              hit(a.nameEn) ||
              knownAs(a, nq) ||
              hit(a.desc) ||
              hit(a.descEn)
          ),
          tftData.augments
        ),
        'augment',
        augmentById
      ).slice(0, 4)
    : [];

  const wisps = q
    ? (tftData.wisps || [])
        .filter(
          (w) =>
            w.name.toLowerCase().includes(q) ||
            Boolean(w.nameEn && w.nameEn.toLowerCase().includes(q)) ||
            w.desc.toLowerCase().includes(q) ||
            Boolean(w.descEn && w.descEn.toLowerCase().includes(q))
        )
        .slice(0, 4)
    : [];

  const hasAny =
    pageHits.length > 0 ||
    Boolean(emblem) ||
    comps.length > 0 ||
    champs.length > 0 ||
    items.length > 0 ||
    traits.length > 0 ||
    augments.length > 0 ||
    wisps.length > 0;

  return { needs, counter, pages: pageHits, emblem, comps, champs, items, traits, augments, wisps, hasAny };
}
