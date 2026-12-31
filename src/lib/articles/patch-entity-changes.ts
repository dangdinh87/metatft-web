/**
 * What the current patch changed, as rows tied to a unit, trait, item or augment id: "Jax · Empowered Attack Damage ·
 * 200/300/480 AP → 190/285/450 AP". Served by GET /api/tft/patch-changes and read by the
 * patch tools (scripts/patch-lib.ts); comps no longer show them (owner 31/12/2026).
 *
 * Built by the hourly patch watch from Riot's own patch notes page (patch-outline.ts): ids and what counts as a change
 * come from the English page, wording from the same line of the page in each site language. Our news article is not the
 * source: it is a summary and leaves changes out. Rows never say stronger or weaker: over 19.1 → 19.2 the direction
 * Riot aimed at matched the units' average place in 10 of 20 cases.
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshotStrict, writeApiSnapshot } from '../db/api-snapshots';
import type { SiteLang } from '../seo/site-config';
import { alignOutlines, parentsOf, parseChange, type OutlineNode } from './patch-outline';
import type { EntityNames, PatchEntityKind } from './patch-entity-names';

export const PATCH_CHANGES_KEY = 'patch-entity-changes';

/** One language's wording: a change ("from" → "to" of "label") or a plain sentence ("note") */
export interface PatchRowText {
  label?: string;
  from?: string;
  to?: string;
  note?: string;
}

export interface PatchEntityRow {
  kind: PatchEntityKind;
  id: string;
  /** "12-18" for a mid-patch line, absent for the patch itself */
  day?: string;
  /** The line is only about this star level ("Three-star 4-costs") */
  star?: number;
  text: Partial<Record<SiteLang, PatchRowText>> & { en: PatchRowText };
}

export interface PatchChangesSnapshot {
  patch: string;
  sourceUrl: string;
  rows: PatchEntityRow[];
  /** English label (lower case) → Riot's label per language: patchChangesFor() words a line that is not translated yet
   *  with it (mid-patch sections, and some languages' whole page, come days later). Grows from patch to patch. */
  labels: Partial<Record<SiteLang, Record<string, string>>>;
}

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const ALL: readonly PatchEntityKind[] = ['unit', 'trait', 'item', 'augment'];
/** Never about a comp's strength in a ranked game */
const SKIP = /double up|bug ?fix|known issue|system|cosmetic|highlight|mission|mobile|encounter|collection|pings|\/dev|portal|xp per|carousel|pve|dummy/i;
const KIND_OF_TITLE: Array<[RegExp, PatchEntityKind]> = [
  [/trait/i, 'trait'],
  [/augment|prismatic quest/i, 'augment'],
  [/item|artifact|emblem/i, 'item'],
  [/unit|champion|cost/i, 'unit'],
];
const kindOf = (title: string) => KIND_OF_TITLE.find(([re]) => re.test(title))?.[1];
/** Wording and tooltip fixes: true, but nothing a player acts on */
const NOISE = /^fixed\b|tooltip|\bvfx\b|projectile speed|^renamed\b|round counter|now has a tracker|reminder toast|xp bar|celebration/i;

function dayOf(title: string): string | undefined {
  const m = /^([A-Z]+)\s+(\d{1,2})/i.exec(title);
  const month = m ? MONTHS.indexOf(m[1].toUpperCase()) + 1 : 0;
  return month ? `${String(month).padStart(2, '0')}-${m![2].padStart(2, '0')}` : undefined;
}

interface EnRow {
  kind: PatchEntityKind;
  ids: string[];
  day?: string;
  star?: number;
  /** Outline index of the line, and of the group titles between the entity and it */
  line: number;
  groups: number[];
  /** The entity's name when it is written inside the line itself */
  inlineName?: string;
}

interface Frame {
  level: number;
  hit?: { kind: PatchEntityKind; ids: string[] };
  group?: number;
  skip?: boolean;
  kind?: PatchEntityKind;
  star?: number;
}

/** Every change line of the English outline with the entity it belongs to */
export function enRows(en: readonly OutlineNode[], names: EntityNames): EnRow[] {
  const rows: EnRow[] = [];
  let sectionSkip = true;
  let skip = true;
  let sectionKind: PatchEntityKind | undefined;
  let kind: PatchEntityKind | undefined;
  let midPatch = false;
  let day: string | undefined;
  let heading: Frame['hit'];
  let stack: Frame[] = [];

  en.forEach((node, i) => {
    const { level, text } = node;
    if (level <= 0) {
      stack = [];
      heading = undefined;
    }
    if (level === -2) {
      midPatch = /mid-?patch/i.test(text);
      sectionSkip = !midPatch && (SKIP.test(text) || !(/changes|balance/i.test(text) || kindOf(text)));
      sectionKind = kindOf(text);
      skip = sectionSkip;
      kind = sectionKind;
      day = undefined;
      return;
    }
    if (level === -1) {
      if (midPatch) day = dayOf(text) ?? day;
      skip = sectionSkip || (Boolean(text) && SKIP.test(text));
      kind = kindOf(text) ?? sectionKind;
      return;
    }
    if (level === 0) {
      // Headings inside a body: "TRAITS", "4-COST UNITS", "BUG FIXES", or the name of what the next list is about
      if (sectionSkip) return;
      const title = text.replace(/:$/, '');
      const named = names.resolve(title, kind ? [kind] : ALL);
      if (named && !skip) heading = named;
      else if (SKIP.test(title)) skip = true;
      else if (/^[^a-z]+$/.test(title) || kindOf(title)) {
        skip = false;
        kind = kindOf(title) ?? sectionKind;
      }
      return;
    }

    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    if (skip || stack.some((f) => f.skip)) return;
    const hasChildren = (en[i + 1]?.level ?? 0) > level;
    const owner = [...stack].reverse().find((f) => f.hit)?.hit ?? heading;
    const listKind = [...stack].reverse().find((f) => f.kind)?.kind ?? kind;
    const kinds = listKind ? [listKind] : ALL;
    const star = [...stack].reverse().find((f) => f.star)?.star;
    const change = parseChange(text);

    if (!owner) {
      const hit = change ? null : names.resolve(text, kinds);
      if (hit) {
        stack.push({ level, hit });
        return;
      }
      // "Annie Shield: 325/375/525 AP → …", also under a heading of another kind ("Prodigy Emblem: …" under ITEMS)
      const inline = change || !hasChildren ? names.prefix(text, kinds) : null;
      if (inline && change) {
        rows.push({ ...inline, day, star, line: i, groups: [], inlineName: text.slice(0, text.length - inline.rest.length).trim() });
        return;
      }
      if (hasChildren) stack.push({ level, skip: SKIP.test(text), kind: kindOf(text), star: /three-?star/i.test(text) ? 3 : undefined });
      return;
    }
    if (hasChildren && !change) {
      stack.push({ level, group: i, skip: SKIP.test(text) });
      return;
    }
    // "Cloning" listed once more under Cloning; "45% → 45%"
    if (!change && names.resolve(text, [owner.kind])) return;
    if (change && change.from.replace(/\s/g, '') === change.to.replace(/\s/g, '')) return;
    if (NOISE.test(text)) return;
    const groups = stack.flatMap((f) => (f.group === undefined ? [] : [f.group]));
    rows.push({ ...owner, day, star, line: i, groups });
  });
  return rows;
}

/** "SMPT" and "SMCK" the Vietnamese page mixes up (Camille's AD damage reads "SMPT" there): the English unit wins */
function fixViUnits(vi: string, en: string): string {
  const ad = /\bAD\b/.test(en);
  const ap = /\bAP\b/.test(en);
  if (ad === ap) return vi;
  return ad ? vi.replace(/SMPT/g, 'SMCK') : vi.replace(/SMCK/g, 'SMPT');
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Drops the entity's own name from a label: "Annie Shield", "Lá Chắn của Annie", "Escudo de Annie" */
function withoutName(label: string, name: string): string {
  const n = escapeRe(name.replace(/\s*\([^)]*\)$/, '')).replace(/['’]/g, "['’]");
  const out = label
    .replace(new RegExp(`\\s+(?:của|de|da|do|del|von|di)\\s+${n}$`, 'i'), '')
    .replace(new RegExp(`^${n}(?:\\s*[:：]\\s*|\\s+|の|的)`, 'i'), '')
    .trim();
  return out || label;
}

/** Riot writes labels In Title Case; the site writes sentences. Names (Jazz, Cổ Điển, EDM) keep their capitals. */
export function sentenceCase(text: string, keep: readonly string[]): string {
  const lowered = text
    .split(' ')
    .map((w, i) => {
      const letters = w.replace(/[^\p{L}]/gu, '');
      // "SMPT", "EDM", and the lone letter of "B-Side" / "Mặt B" (a lone vowel is a word: "A", "Ở")
      if (letters.length > 1 ? letters === letters.toUpperCase() : /^[B-DF-HJ-NP-TV-XZ]$/.test(letters)) return w;
      return i === 0 ? w : w.toLowerCase();
    })
    .join(' ');
  let out = lowered;
  for (const name of keep) {
    if (name.length < 3) continue;
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name)}(?![\\p{L}\\p{N}])`, 'giu'), name);
  }
  return out;
}

export interface LocaleWords {
  /** Names to keep capitalised in this language (units, traits) */
  keep: readonly string[];
}

const CASED: ReadonlySet<SiteLang> = new Set(['vi', 'en', 'es', 'pt-br', 'id']);

function rowText(lang: SiteLang, nodes: readonly OutlineNode[], line: number, groups: readonly number[], row: EnRow, enLine: string, words?: LocaleWords): PatchRowText {
  const cased = (s: string) => (CASED.has(lang) ? sentenceCase(s, words?.keep ?? []) : s);
  const text = nodes[line].text;
  const change = parseChange(text);
  const groupLabel = groups.map((g) => cased(nodes[g].text.replace(/[:：]$/, ''))).join(' · ');
  if (!change) return { ...(groupLabel ? { label: groupLabel } : {}), note: text };
  // "The Collector (Artifact) Gold Chance": the remark is not part of the label
  const raw = (row.inlineName ? withoutName(change.label, row.inlineName) : change.label).replace(/^\([^)]*\)\s+/, '');
  const label = [groupLabel, raw && cased(raw.charAt(0).toUpperCase() + raw.slice(1))].filter(Boolean).join(' · ');
  const unit = (s: string) => (lang === 'vi' ? fixViUnits(s, enLine) : s);
  return { ...(label ? { label: unit(label) } : {}), from: unit(change.from), to: unit(change.to) };
}

/**
 * The rows of one patch. `outlines` holds the page's outline per language (en is required); a line without a
 * counterpart in a language simply has no wording in it.
 */
export function buildPatchRows(
  outlines: Partial<Record<SiteLang, OutlineNode[]>>,
  names: EntityNames,
  words: Partial<Record<SiteLang, LocaleWords>> = {},
  knownLabels: PatchChangesSnapshot['labels'] = {}
): Pick<PatchChangesSnapshot, 'rows' | 'labels'> {
  const en = outlines.en;
  if (!en?.length) return { rows: [], labels: knownLabels };
  const base = enRows(en, names);
  const texts = base.map((r) => rowText('en', en, r.line, r.groups, r, en[r.line].text, words.en));
  const out: Array<PatchEntityRow['text']> = texts.map((t) => ({ en: t }));
  const labels: PatchChangesSnapshot['labels'] = structuredClone(knownLabels);

  for (const [lang, nodes] of Object.entries(outlines) as Array<[SiteLang, OutlineNode[]]>) {
    if (lang === 'en' || !nodes?.length) continue;
    const map = alignOutlines(en, nodes);
    const known = (labels[lang] ??= {});
    base.forEach((r, i) => {
      const line = map.get(r.line);
      if (line === undefined) return;
      // The group titles are read off that page's own nesting ("Mặt B" above "Phạt khi Thua")
      const groups = r.groups.length ? parentsOf(nodes, line).slice(-r.groups.length) : [];
      const t = rowText(lang, nodes, line, groups, r, en[r.line].text, words[lang]);
      out[i][lang] = t;
      if (t.to && t.label && texts[i].label) known[texts[i].label!.toLowerCase()] = t.label;
    });
  }
  const rows = base.flatMap((r, i) =>
    r.ids.map((id): PatchEntityRow => ({ kind: r.kind, id, ...(r.day ? { day: r.day } : {}), ...(r.star ? { star: r.star } : {}), text: out[i] }))
  );
  return { rows, labels };
}

/** Throws when D1 cannot be read: "no rows yet" and "could not look" must not end in the same write or cached answer */
export async function readPatchChanges(db: DbAdapter): Promise<PatchChangesSnapshot | null> {
  return (await readApiSnapshotStrict<PatchChangesSnapshot>(db, PATCH_CHANGES_KEY))?.body ?? null;
}

/** A language whose page could not be read this run keeps the wording it had for the same line */
export function keepWording(next: PatchEntityRow[], prev: readonly PatchEntityRow[]): PatchEntityRow[] {
  const keyOf = (r: PatchEntityRow) => JSON.stringify([r.kind, r.id, r.day ?? '', r.star ?? 0, r.text.en]);
  const before = new Map(prev.map((r) => [keyOf(r), r.text]));
  return next.map((r) => {
    const old = before.get(keyOf(r));
    return old ? { ...r, text: { ...old, ...r.text } } : r;
  });
}

function sameRows(a: readonly PatchEntityRow[], b: readonly PatchEntityRow[]): boolean {
  const flat = (rows: readonly PatchEntityRow[]) =>
    JSON.stringify(rows.map((r) => [r.kind, r.id, r.day, r.star, Object.entries(r.text).sort(([x], [y]) => (x < y ? -1 : 1))]));
  return flat(a) === flat(b);
}

/** Saves the rows when they changed. An empty reading (page half loaded, new layout) never replaces rows that are there */
export async function storePatchChanges(db: DbAdapter, next: PatchChangesSnapshot): Promise<boolean> {
  if (!next.rows.length) return false;
  const prev = await readPatchChanges(db);
  const samePatch = prev?.patch === next.patch;
  const body = samePatch ? { ...next, rows: keepWording(next.rows, prev.rows) } : next;
  // Field order can differ between two builds of the same rows: compared per language, not as one string
  if (prev && samePatch && sameRows(prev.rows, body.rows)) return false;
  await writeApiSnapshot(db, PATCH_CHANGES_KEY, body);
  return true;
}

/** One language's rows for the browser */
export interface PatchChangeRow extends PatchRowText {
  kind: PatchEntityKind;
  id: string;
  day?: string;
  star?: number;
  /** Trait rows: only felt from this many units on ("6-Piece damage amp"); the prismatic tier counts as 10 */
  min?: number;
  /** Item rows: about the radiant version only */
  radiant?: boolean;
}

export interface PatchChangesResponse {
  patch: string;
  sourceUrl: string;
  rows: PatchChangeRow[];
}

/** What the English line says about when it matters; read once here so it works in every language */
function scopeOf(kind: PatchEntityKind, en: PatchRowText): Pick<PatchChangeRow, 'min' | 'radiant'> {
  const text = `${en.label ?? ''} ${en.note ?? ''}`.trim();
  if (kind === 'item') return /radiant/i.test(text) ? { radiant: true } : {};
  if (kind !== 'trait') return {};
  if (/prismatic/i.test(text)) return { min: 10 };
  const m = /(\d{1,2})[\s-]piece|^\((\d{1,2})\)|^(\d{1,2}) [A-Z]/i.exec(text);
  return m ? { min: Number(m[1] ?? m[2] ?? m[3]) } : {};
}

/** A line Riot has not translated yet: the English numbers under the label it had in an earlier patch, else English */
function wordingFor(row: PatchEntityRow, lang: SiteLang, labels: PatchChangesSnapshot['labels']): PatchRowText {
  const { en, [lang]: own } = row.text;
  if (own) return own;
  const label = en.to && labels[lang]?.[en.label?.toLowerCase() ?? ''];
  if (!label) return en;
  const unit = (s?: string) => (lang === 'vi' ? s?.replace(/\bAP\b/g, 'SMPT').replace(/\bAD\b/g, 'SMCK') : s);
  return { label, from: unit(en.from), to: unit(en.to) };
}

export function patchChangesFor(snap: PatchChangesSnapshot | null, lang: SiteLang): PatchChangesResponse {
  if (!snap) return { patch: '', sourceUrl: '', rows: [] };
  return {
    patch: snap.patch,
    sourceUrl: snap.sourceUrl,
    rows: snap.rows.map((r) => {
      const { text, ...row } = r;
      return { ...row, ...wordingFor(r, lang, snap.labels), ...scopeOf(row.kind, text.en) };
    }),
  };
}
