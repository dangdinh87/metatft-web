import { champById, tftData } from '../../data/gameData';
import { headlineCarryId, realCarriesLine } from './comp-real-carry';
import type { MetaComp } from '../../types/tft';

/**
 * One shape for every comp name, MetaTFT's: ONE trait + ONE champion ("Dũng Sĩ Vayne", "Phi Thường Malzahar").
 *
 * 08/12/2026 Định: "để tên tướng lộn xộn". The seeded names copy MetaTFT's cluster ids word for word, so
 * the tier list mixed "trait trait champ" ("Dũng Sĩ Beach Pop Graves", "Pentakill Rock Kayle"),
 * "trait champ champ" and even "champ trait" ("Draven Dũng Sĩ"): a reader couldn't tell where the
 * trait ended and the champions began. Now:
 *  - the first trait of the name leads, then one champion (a second only when two comps would clash);
 *  - a second trait only when a one-champion name would still clash ("Pentakill Rock Kayle" next to
 *    "Pentakill Kayle"), else the dedupe step would merge two real comps;
 *  - a name with a word that is neither a trait nor a champion of the set is left as it is.
 * Vietnamese (`name`) and English (`nameEn`) are tidied the same way, each with its own word list.
 *
 * Then the champion: the name leads with the comp's REAL carry (comp-real-carry `headlineCarryId`, from
 * who is built with damage items in ranked games). Carry
 * not named ("Dũng Sĩ Graves" where Vayne carries) → "Dũng Sĩ Vayne".
 * The "Chủ lực: …" subtitle is rebuilt from the same ranking, so it no longer lists armour-holding tanks.
 */

export interface NameVocabulary {
  traits: readonly string[];
  champions: readonly string[];
}

export interface NameParts {
  traits: string[];
  champions: string[];
}

// Vietnamese has no casing rules of its own, so the plain call gives the same text and skips the locale lookup
const norm = (s: string) => s.trim().toLowerCase();

interface VocabularyIndex {
  traits: ReadonlyMap<string, string>;
  champions: ReadonlyMap<string, string>;
  /** Words in the longest known name */
  longest: number;
}

/** One index per vocabulary: a tier list splits hundreds of names with the same two word lists */
const indexes = new WeakMap<NameVocabulary, VocabularyIndex>();

function indexOfVocabulary(vocab: NameVocabulary): VocabularyIndex {
  const known = indexes.get(vocab);
  if (known) return known;
  const traits = new Map(vocab.traits.map((t) => [norm(t), t] as const));
  const champions = new Map(vocab.champions.map((c) => [norm(c), c] as const));
  const longest = Math.max(1, ...[...traits.keys(), ...champions.keys()].map((k) => k.split(/\s+/).length));
  const index = { traits, champions, longest };
  indexes.set(vocab, index);
  return index;
}

/** Splits a name into known traits and champions, longest match first; null when a word is unknown. */
export function parseCompName(name: string, vocab: NameVocabulary): NameParts | null {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const { traits, champions: champs, longest } = indexOfVocabulary(vocab);
  const out: NameParts = { traits: [], champions: [] };
  let i = 0;
  while (i < words.length) {
    let matched = false;
    for (let len = Math.min(longest, words.length - i); len >= 1 && !matched; len--) {
      const key = norm(words.slice(i, i + len).join(' '));
      // A champion named like a trait is rare; trait wins only when it isn't also a champion
      const champ = champs.get(key);
      const trait = traits.get(key);
      if (champ) out.champions.push(champ);
      else if (trait) out.traits.push(trait);
      else continue;
      i += len;
      matched = true;
    }
    if (!matched) return null;
  }
  return out.champions.length > 0 ? out : null;
}

export function formatCompName(parts: NameParts, traitCount: number): string {
  return [...parts.traits.slice(0, traitCount), ...parts.champions].join(' ');
}

/** Display names of a comp's headline carry, or undefined to keep the name's own champions */
export type CarryOf = (comp: MetaComp) => { vi: string; en: string } | undefined;
/** Display names (vi and en) of the comp's built-up units: ≥ 2 items or 3 stars */
export type BuiltUpOf = (comp: MetaComp) => { vi: string[]; en: string[] };

/**
 * MetaTFT's display shape (metatft.com joins its `name` parts: "Juggernaut Vayne", "Prodigy Malzahar"):
 * ONE champion, the real carry when known, else the name's first. The next champion of the old name is
 * the fallback when two comps would read the same ("Cổ Phong Xayah Galio" / "Cổ Phong Xayah Leona").
 */
function withCarry(
  champions: string[],
  carry: string | undefined,
  builtUp?: ReadonlySet<string>
): { lead: string[]; fallback: string[] } {
  const first = carry ?? champions[0];
  // Only a built-up unit (≥ 2 items or 3 stars) may be the second name: "Cổ Phong Xayah Galio" named a 2-star
  // tank with no items (owner 15/12/2026: "sao lại xaya galio ??"); without one the 2nd trait tells them apart
  const second = champions.find((c) => c !== first && (!builtUp || builtUp.has(norm(c))));
  return { lead: [first], fallback: second ? [first, second] : [first] };
}

/**
 * Tidies every comp's name (and nameEn) to "trait + champions", led by the real carry when `carryOf`
 * gives one. Pure: vocabularies and the carry lookup are passed in. The 2nd-trait choice is made on the Vietnamese name and reused for English, so both languages stay in step.
 */
export function tidyCompNamesWith<T extends MetaComp>(
  comps: T[],
  vi: NameVocabulary,
  en: NameVocabulary,
  carryOf: CarryOf = () => undefined,
  builtUpOf?: BuiltUpOf
): T[] {
  const plans = comps.map((c) => {
    const pVi = parseCompName(c.name, vi);
    const pEn = c.nameEn ? parseCompName(c.nameEn, en) : null;
    const carry = pVi ? carryOf(c) : undefined;
    const built = builtUpOf?.(c);
    const viSet = built && new Set(built.vi.map(norm));
    const enSet = built && new Set(built.en.map(norm));
    return {
      built: viSet,
      vi: pVi && { traits: pVi.traits, ...withCarry(pVi.champions, carry?.vi, viSet) },
      en: pEn && { traits: pEn.traits, ...withCarry(pEn.champions, carry?.en, enSet) },
    };
  });
  const fmt = (traits: string[], champions: string[], traitCount: number) =>
    formatCompName({ traits, champions }, traitCount);
  const short = plans.map((p, i) => (p.vi ? fmt(p.vi.traits, p.vi.lead, 1) : comps[i].name));
  const counts = new Map<string, number>();
  // Unparsed names sit in `short` as they are, so they count as taken too
  for (const n of short) counts.set(norm(n), (counts.get(norm(n)) ?? 0) + 1);
  const clashes = (i: number) => (counts.get(norm(short[i])) ?? 0) > 1;
  // A second champion the same-named comp builds up too tells nothing apart: "Cổ Phong Xayah Janna" next to a
  // "Cổ Phong Xayah" whose Janna holds three items as well (30/12/2026). The second trait does it then
  plans.forEach((p, i) => {
    const second = p.vi?.fallback[1];
    if (!p.vi || !second || p.vi.traits.length < 2 || !clashes(i)) return;
    if (!plans.some((o, j) => j !== i && norm(short[j]) === norm(short[i]) && o.built?.has(norm(second)))) return;
    p.vi.fallback = p.vi.lead;
    if (p.en) p.en.fallback = p.en.lead;
  });
  // Fallback names that still read the same (two comps sharing carry AND old champion): keep one champion,
  // the dedupe step then appends the unit that sets each apart, instead of a three-champion name
  const fallbackNames = plans.map((p, i) => (p.vi && clashes(i) ? norm(fmt(p.vi.traits, p.vi.fallback, 1)) : ''));
  const fallbackClash = (i: number) => fallbackNames.filter((n) => n && n === fallbackNames[i]).length > 1;
  return comps.map((c, i) => {
    const p = plans[i];
    if (!p.vi) return c;
    const clash = clashes(i);
    // Clash: the old name's next champion; a comp with only one champion takes its second trait instead
    const useFallback = clash && p.vi.fallback.length > p.vi.lead.length && !fallbackClash(i);
    const traitCount = clash && !useFallback && p.vi.fallback.length === p.vi.lead.length ? 2 : 1;
    const pick = (x: { lead: string[]; fallback: string[] }) => (useFallback ? x.fallback : x.lead);
    const name = fmt(p.vi.traits, pick(p.vi), traitCount);
    const nameEn = p.en ? fmt(p.en.traits, pick(p.en), traitCount) : c.nameEn;
    if (name === c.name && nameEn === c.nameEn) return c;
    return { ...c, name, ...(nameEn !== undefined ? { nameEn } : {}) };
  });
}

/** Carry subtitles rebuilt from the real carries, led by the headline carry: "Chủ lực: A, B, C" and the
 *  live-cluster form "A & B • Phát hiện từ trận xếp hạng" */
function withRealCarriesLine<T extends MetaComp>(comp: T): T {
  const line = realCarriesLine(comp, headlineCarryId(comp));
  if (!line) return comp;
  const swap = (text: string | undefined, full: string, prefix: string): string | undefined => {
    if (!text) return text;
    if (text.startsWith(prefix)) return full;
    const dot = text.indexOf(' • ');
    if (dot < 0 || !text.slice(0, dot).includes(' & ')) return text;
    return `${full.slice(prefix.length).trim().split(', ').slice(0, 2).join(' & ')}${text.slice(dot)}`;
  };
  const subtitle = swap(comp.subtitle, line.vi, 'Chủ lực:');
  const subtitleEn = swap(comp.subtitleEn, line.en, 'Carries:');
  if (subtitle === comp.subtitle && subtitleEn === comp.subtitleEn) return comp;
  return { ...comp, subtitle, subtitleEn } as T;
}

let setWords: { of: typeof tftData; vi: NameVocabulary; en: NameVocabulary } | undefined;

/** The active set's trait and champion names in both languages, rebuilt only when the set changes */
export function setVocabulary(): { vi: NameVocabulary; en: NameVocabulary } {
  if (!setWords || setWords.of !== tftData) {
    const traits = tftData?.traits ?? [];
    const champions = tftData?.champions ?? [];
    setWords = {
      of: tftData,
      vi: { traits: traits.map((t) => t.name), champions: champions.map((c) => c.name) },
      en: { traits: traits.map((t) => t.nameEn || t.name), champions: champions.map((c) => c.nameEn || c.name) },
    };
  }
  return setWords;
}

/** Same, with the active set's traits, champions and real carries. */
export function tidyCompNames<T extends MetaComp>(comps: T[]): T[] {
  const { vi, en } = setVocabulary();
  const carryOf: CarryOf = (comp) => {
    const ch = champById.get(headlineCarryId(comp) ?? '');
    return ch ? { vi: ch.name, en: ch.nameEn || ch.name } : undefined;
  };
  const builtUpOf: BuiltUpOf = (comp) => {
    const chs = (comp.units ?? [])
      .filter((u) => (u.items?.length ?? 0) >= 2 || u.stars === 3)
      .map((u) => champById.get(u.champId))
      .filter((ch): ch is NonNullable<typeof ch> => !!ch);
    return { vi: chs.map((ch) => ch.name), en: chs.map((ch) => ch.nameEn || ch.name) };
  };
  return tidyCompNamesWith(comps, vi, en, carryOf, builtUpOf).map(withRealCarriesLine);
}
