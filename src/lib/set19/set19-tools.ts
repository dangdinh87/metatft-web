/**
 * Numbers for the Set 19 tools on /tools (K/DA songs, Cổ Phong scaling, unlock chains), read from
 * the Set 19 dataset's own description text. Nothing is hard-coded: when Riot changes a
 * breakpoint or a percentage, the tools follow the data. Pure and dependency-free (types only).
 */
import { LEVEL_PREFIX } from './set19-data';
import { englishDesc } from '../../data/english-text';
import type { Champion, TftSetDataset, Trait } from '../../types/tft';

/* -------------------------------------------------------------------------- */
/* Trait description → tier lines                                              */
/* -------------------------------------------------------------------------- */

export interface TierLine {
  /** Unit count (or, for K/DA, total star level) that switches the line on */
  units: number;
  text: string;
}

const TIER_START = /^\((\d+)\)\s*(.*)$/;

/** "intro\n\n(3) text\n(5) text ..." → the tier lines (a line without "(n)" continues the previous one). */
export function parseTierLines(desc: string): TierLine[] {
  const tiers: TierLine[] = [];
  let seenTier = false;
  for (const raw of desc.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = TIER_START.exec(line);
    if (m) {
      tiers.push({ units: Number(m[1]), text: m[2].trim() });
      seenTier = true;
    } else if (seenTier) {
      tiers[tiers.length - 1].text += ` ${line}`;
    }
  }
  return tiers;
}

const pickDesc = (t: Trait, en: boolean) => (en ? t.descEn || t.desc : t.desc);

function findTrait(dataset: TftSetDataset, match: (t: Trait) => boolean): Trait | undefined {
  return dataset.traits.find(match);
}

/* -------------------------------------------------------------------------- */
/* K/DA songs                                                                  */
/* -------------------------------------------------------------------------- */

export interface KdaSong {
  /** Total star level of the K/DA team that plays the song */
  stars: number;
  /** "POP/STARS" ('' when the line has no "NAME:" prefix) */
  name: string;
  effect: string;
  /** Prismatic tier: granted by the K/DA Prismatic Quest, never by star count. */
  questOnly?: boolean;
}

export interface KdaData {
  traitName: string;
  songs: KdaSong[];
  roster: Champion[];
}

const SONG_LINE = /^([^:]{2,40}):\s+(.+)$/;

export function buildKda(dataset: TftSetDataset, en: boolean): KdaData | null {
  const trait = findTrait(dataset, (t) => t.nameEn === 'K/DA' || /KDA/i.test(t.apiName));
  if (!trait) return null;
  const songs = parseTierLines(pickDesc(trait, en)).map<KdaSong>((tier) => {
    const m = SONG_LINE.exec(tier.text);
    const questOnly = trait.effects.some((e) => e.minUnits === tier.units && e.questOnly);
    return { stars: tier.units, name: m ? m[1].trim() : '', effect: m ? m[2].trim() : tier.text, ...(questOnly ? { questOnly } : {}) };
  });
  if (!songs.length) return null;
  const roster = dataset.champions
    .filter((c) => !c.isSummon && c.traits.includes(trait.name))
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'vi'));
  return { traitName: en ? trait.nameEn || trait.name : trait.name, songs: songs.sort((a, b) => a.stars - b.stars), roster };
}

export interface KdaResult {
  totalStars: number;
  champions: number;
  active: KdaSong[];
  next: KdaSong | null;
  /** Stars still missing for `next` */
  starsToNext: number;
}

export function kdaResult(songs: readonly KdaSong[], levels: readonly number[]): KdaResult {
  const picked = levels.filter((n) => n > 0);
  const totalStars = picked.reduce((a, b) => a + b, 0);
  // The Prismatic song comes from a quest, so star count alone never plays it or makes it "next"
  const reachable = songs.filter((s) => !s.questOnly);
  const active = reachable.filter((s) => s.stars <= totalStars);
  const next = reachable.find((s) => s.stars > totalStars) ?? null;
  return { totalStars, champions: picked.length, active, next, starsToNext: next ? next.stars - totalStars : 0 };
}

/* -------------------------------------------------------------------------- */
/* Cổ Phong (Gu Feng) per-level scaling                                         */
/* -------------------------------------------------------------------------- */

export type StatIcon = 'ad' | 'ap' | 'armor' | 'mr' | 'hp';

export interface ScalingTerm {
  /** Amount per player level ("2" in "2% (Máu) mỗi cấp") */
  amount: number;
  percent: boolean;
  /** Stat label as the data words it: "SMCK + SMPT" */
  label: string;
  icons: StatIcon[];
}

export interface ScalingTier {
  units: number;
  /** The line starts with "và" / "and": it adds to the lower tiers instead of replacing them */
  adds: boolean;
  terms: ScalingTerm[];
  text: string;
}

export interface GuFengData {
  traitName: string;
  tiers: ScalingTier[];
  /** Tier numbers that carry a per-level formula or a scroll (2 / 3 / 4) */
  units: number[];
}

const TERM = /(\d+(?:[.,]\d+)?)(%?)\s*\(([^)]+)\)/g;
const PER_LEVEL = /mỗi cấp|per level/i;
const ADDS = /^(?:và|and)\s/i;

const STAT_ICONS: ReadonlyArray<[RegExp, StatIcon]> = [
  [/smck|\bad\b|attack damage/i, 'ad'],
  [/smpt|\bap\b|ability power/i, 'ap'],
  [/kháng phép|\bmr\b|magic resist/i, 'mr'],
  [/giáp|armor/i, 'armor'],
  [/máu|health|\bhp\b/i, 'hp'],
];

function statIcons(label: string): StatIcon[] {
  const out: StatIcon[] = [];
  for (const part of label.split('+')) {
    const hit = STAT_ICONS.find(([re]) => re.test(part));
    if (hit && !out.includes(hit[1])) out.push(hit[1]);
  }
  return out;
}

export function buildGuFeng(dataset: TftSetDataset, en: boolean): GuFengData | null {
  const trait = findTrait(dataset, (t) => t.nameEn === 'Gu Feng' || /Heavenscale/i.test(t.apiName));
  if (!trait) return null;
  // The formula is read from the English (or Vietnamese) line; a localized page only lends its words for the stats
  const shown = new Map(parseTierLines(pickDesc(trait, en)).map((tier) => [tier.units, tier.text]));
  const tiers = parseTierLines((en && englishDesc(trait)) || trait.desc).map<ScalingTier>((tier) => {
    const terms: ScalingTerm[] = [];
    const text = shown.get(tier.units) ?? tier.text;
    const words = [...text.matchAll(TERM)].map((m) => m[3].trim());
    if (PER_LEVEL.test(tier.text)) {
      for (const [i, m] of [...tier.text.matchAll(TERM)].entries()) {
        const label = m[3].trim();
        terms.push({ amount: Number(m[1].replace(',', '.')), percent: m[2] === '%', label: words[i] ?? label, icons: statIcons(label) });
      }
    }
    return { units: tier.units, adds: ADDS.test(tier.text), terms, text };
  });
  if (!tiers.some((t) => t.terms.length)) return null;
  return { traitName: en ? trait.nameEn || trait.name : trait.name, tiers: tiers.sort((a, b) => a.units - b.units), units: tiers.map((t) => t.units) };
}

/** The per-level terms in force at `tier` units: "và" lines pile onto the lower tiers, other lines replace them. */
export function guFengTerms(data: GuFengData, tier: number): ScalingTerm[] {
  let terms: ScalingTerm[] = [];
  for (const t of data.tiers) {
    if (t.units > tier || !t.terms.length) continue;
    terms = t.adds ? [...terms, ...t.terms] : t.terms;
  }
  return terms;
}

/** "16" / "0.5": at most two decimals, no trailing zeros. */
export function formatAmount(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/* -------------------------------------------------------------------------- */
/* Unlock chains                                                               */
/* -------------------------------------------------------------------------- */

export interface ChainChamp {
  apiName: string;
  name: string;
  nameEn: string;
  cost: number;
}

export interface ChainTrait {
  name: string;
  nameEn: string;
  icon: string | null;
}

/** One unlocked champion and the quest text that opens it. */
export interface UnlockLink {
  champ: ChainChamp;
  /** Player level the quest needs ("Yêu Cầu Cấp 7"), when the text says so */
  level: number | null;
  text: string;
  textEn: string;
}

/** Champions that share one requirement (same named champions and traits), drawn as `reqs → unlocks`. */
export interface UnlockStep {
  /** Champions named in the condition (they may be unlockable themselves) */
  reqChamps: ChainChamp[];
  /** Traits named in the condition */
  reqTraits: ChainTrait[];
  /** The only requirement is the group's own trait: the group header already says it */
  implicit: boolean;
  /** 0 = needs no other unlockable champion; 1 = needs one of those; ... */
  depth: number;
  links: UnlockLink[];
}

export interface UnlockGroup {
  trait: ChainTrait;
  steps: UnlockStep[];
  /** Unlocked champions in the group */
  count: number;
}

export interface UnlockChains {
  groups: UnlockGroup[];
  /** Unlockables whose condition names no champion or trait (listed on the Set 19 page instead) */
  standalone: number;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

interface Needle {
  re: RegExp;
  kind: 'champ' | 'trait';
  name: string;
}

/**
 * Matches dataset names inside a condition, longest name first, and blanks each hit so a shorter
 * name inside it ("Thuật Sư" in "Xạ Thuật Sư") cannot match again.
 */
function mentions(text: string, needles: readonly Needle[]): Needle[] {
  let rest = text;
  const hits: Needle[] = [];
  for (const n of needles) {
    const next = rest.replace(n.re, (m) => ' '.repeat(m.length));
    if (next !== rest) hits.push(n);
    rest = next;
  }
  return hits;
}

export function buildUnlockChains(dataset: TftSetDataset): UnlockChains {
  const champs = dataset.champions.filter((c) => !c.isSummon);
  const traitByName = new Map(dataset.traits.map((t) => [t.name, t]));
  const refOf = (c: Champion): ChainChamp => ({
    apiName: c.apiName,
    name: c.name,
    nameEn: c.nameEn || c.name,
    cost: c.cost,
  });
  const traitRef = (t: Trait): ChainTrait => ({ name: t.name, nameEn: t.nameEn || t.name, icon: t.icon || null });

  const wordRe = (name: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name)}(?![\\p{L}\\p{N}])`, 'gu');
  const needles: Needle[] = [
    ...[...new Set(champs.map((c) => c.name))].map<Needle>((name) => ({ re: wordRe(name), kind: 'champ', name })),
    ...dataset.traits.map<Needle>((t) => ({ re: wordRe(t.name), kind: 'trait', name: t.name })),
  ].sort((a, b) => b.name.length - a.name.length);

  const unlockables = champs.filter((c) => c.unlockCondition);
  const dupNames = new Map<string, number>();
  for (const c of unlockables) dupNames.set(c.name, (dupNames.get(c.name) ?? 0) + 1);

  interface Draft {
    link: UnlockLink;
    group: Trait;
    reqChamps: Champion[];
    reqTraits: Trait[];
    depth: number;
  }
  const drafts = new Map<string, Draft>();
  for (const c of unlockables) {
    const raw = c.unlockCondition!;
    const lm = LEVEL_PREFIX.exec(raw);
    const text = lm ? raw.slice(lm[0].length) : raw;
    const enRaw = c.unlockConditionEn || raw;
    const lmEn = LEVEL_PREFIX.exec(enRaw);

    const reqChampNames = new Set<string>();
    const reqTraitNames = new Set<string>();
    // Two units share a name (the Akalis): "True Damage Akali" in a quest points at the other one
    let scan = text;
    if ((dupNames.get(c.name) ?? 0) > 1) {
      for (const t of dataset.traits) scan = scan.split(`${t.name} ${c.name}`).join(' '.repeat(t.name.length + c.name.length + 1));
    }
    for (const hit of mentions(scan, needles)) {
      if (hit.kind === 'trait') reqTraitNames.add(hit.name);
      else if (hit.name !== c.name) reqChampNames.add(hit.name);
    }
    const reqChamps = [...reqChampNames].flatMap((name) => {
      const hit = champs.find((x) => x.name === name && x.apiName !== c.apiName);
      return hit ? [hit] : [];
    });
    if (!reqChamps.length && !reqTraitNames.size) continue;

    // Group under the origin the quest is about: a trait it names that the unit has, else a trait
    // the unit shares with a champion it names, else the unit's own first origin.
    const own = c.traits.map((n) => traitByName.get(n)).filter((t): t is Trait => Boolean(t));
    const sharedWithReq = own.filter((t) => reqChamps.some((r) => r.traits.includes(t.name)));
    const named = own.filter((t) => reqTraitNames.has(t.name));
    const pool = named.length ? named : sharedWithReq.length ? sharedWithReq : own;
    const groupTrait = pool.find((t) => t.kind === 'origin') ?? pool[0];
    if (!groupTrait) continue;

    const ref = refOf(c);
    if ((dupNames.get(c.name) ?? 0) > 1) {
      ref.name = `${c.name} (${groupTrait.name})`;
      ref.nameEn = `${ref.nameEn} (${groupTrait.nameEn || groupTrait.name})`;
    }
    drafts.set(c.apiName, {
      link: {
        champ: ref,
        level: lm ? Number(lm[1]) : lmEn ? Number(lmEn[1]) : null,
        text,
        textEn: lmEn ? enRaw.slice(lmEn[0].length) : enRaw,
      },
      group: groupTrait,
      reqChamps,
      reqTraits: [...reqTraitNames].flatMap((n) => traitByName.get(n) ?? []),
      depth: 0,
    });
  }

  // Depth: one more than the deepest unlockable champion the condition names (cycle-safe)
  const depthOf = (api: string, seen: Set<string>): number => {
    const draft = drafts.get(api);
    if (!draft || seen.has(api)) return 0;
    const next = new Set(seen).add(api);
    const deps = draft.reqChamps.filter((r) => drafts.has(r.apiName));
    return deps.length ? 1 + Math.max(...deps.map((r) => depthOf(r.apiName, next))) : 0;
  };
  for (const [api, draft] of drafts) draft.depth = depthOf(api, new Set());

  // One step per (group, requirement): unlocked champions that name the same things sit together
  const byGroup = new Map<string, Map<string, UnlockStep>>();
  for (const d of drafts.values()) {
    const key = `${d.reqChamps.map((r) => r.apiName).sort().join(',')}|${d.reqTraits.map((t) => t.name).sort().join(',')}`;
    const steps = byGroup.get(d.group.name) ?? new Map<string, UnlockStep>();
    const step =
      steps.get(key) ??
      ({
        reqChamps: d.reqChamps.map(refOf),
        reqTraits: d.reqTraits.map(traitRef),
        implicit: !d.reqChamps.length && d.reqTraits.length === 1 && d.reqTraits[0].name === d.group.name,
        depth: d.depth,
        links: [],
      } satisfies UnlockStep);
    step.links.push(d.link);
    steps.set(key, step);
    byGroup.set(d.group.name, steps);
  }
  const groups = [...byGroup.entries()].map<UnlockGroup>(([name, steps]) => {
    const list = [...steps.values()];
    for (const step of list) step.links.sort((a, b) => a.champ.cost - b.champ.cost || a.champ.name.localeCompare(b.champ.name, 'vi'));
    list.sort((a, b) => a.depth - b.depth || a.links[0].champ.cost - b.links[0].champ.cost);
    return { trait: traitRef(traitByName.get(name)!), steps: list, count: list.reduce((n, st) => n + st.links.length, 0) };
  });
  groups.sort((a, b) => b.count - a.count || a.trait.nameEn.localeCompare(b.trait.nameEn, 'en'));
  return { groups, standalone: unlockables.length - drafts.size };
}
