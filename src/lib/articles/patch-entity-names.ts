/**
 * English names in Riot's patch notes → our ids ("Akali (K/DA)", "Nunu", "The Collector", "Vladmir"). The section a
 * line sits in decides between a trait and the item of the same name ("Ionic Spark").
 */
import type { TftSetDataset } from '../../types/tft';

export type PatchEntityKind = 'unit' | 'trait' | 'item' | 'augment';

/** Names Riot writes differently from the game's data */
const ALIASES: Record<PatchEntityKind, Record<string, string>> = {
  unit: { nunu: 'nunuwillump' },
  trait: {},
  item: { collector: 'goldcollector' },
  augment: { '1000cuts': 'deathbyathousandcuts', weightworth: 'weighttheworth' },
};

/** Letters and digits only, no leading "the": hand-typed names differ in case, spaces and apostrophes */
export const nameKey = (s: string): string =>
  s
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^\p{L}\p{N}+]/gu, '');

function oneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

export interface EntityHit {
  kind: PatchEntityKind;
  /** More than one when the name covers several forms ("Akali") */
  ids: string[];
}

export interface EntityNames {
  /** The whole text is a name */
  resolve(text: string, kinds: readonly PatchEntityKind[]): EntityHit | null;
  /** The text starts with a name ("Annie Shield: 325 → 300"): the name's hit and what follows */
  prefix(text: string, kinds: readonly PatchEntityKind[]): (EntityHit & { rest: string }) | null;
}

type NamedData = Pick<TftSetDataset, 'champions' | 'traits' | 'items' | 'augments'>;

export function entityNames(data: NamedData): EntityNames {
  const byKind: Record<PatchEntityKind, Map<string, string[]>> = { unit: new Map(), trait: new Map(), item: new Map(), augment: new Map() };
  const forms = new Map<string, Array<{ id: string; traits: string[] }>>();
  const add = (kind: PatchEntityKind, name: string | undefined, id: string) => {
    const key = nameKey(name ?? '');
    if (!key) return;
    const ids = byKind[kind].get(key) ?? [];
    if (!ids.includes(id)) byKind[kind].set(key, [...ids, id]);
  };
  for (const c of data.champions) {
    add('unit', c.nameEn, c.apiName);
    const key = nameKey(c.nameEn ?? '');
    forms.set(key, [...(forms.get(key) ?? []), { id: c.apiName, traits: (c.traitsEn ?? c.traits).map(nameKey) }]);
  }
  for (const t of data.traits) add('trait', t.nameEn, t.apiName);
  for (const i of data.items) add('item', i.nameEn, i.apiName);
  for (const a of data.augments) {
    // One name can sit on several ids of the same augment: the first is the one pages use
    if (!byKind.augment.has(nameKey(a.nameEn ?? ''))) add('augment', a.nameEn, a.apiName);
  }

  const resolve: EntityNames['resolve'] = (text, kinds) => {
    // "Akali (True Damage)": the form with that trait. "The Collector (Artifact)": just a remark
    const paren = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(text);
    const key = nameKey(paren ? paren[1] : text);
    if (!key) return null;
    for (const kind of kinds) {
      const names = byKind[kind];
      let ids = names.get(key) ?? names.get(ALIASES[kind][key] ?? '');
      if (!ids && kind === 'unit' && key.length >= 6) ids = [...names].find(([n]) => oneEditApart(n, key))?.[1];
      if (!ids) continue;
      if (paren && kind === 'unit' && ids.length > 1) {
        const form = forms.get(key)?.find((f) => f.traits.includes(nameKey(paren[2])));
        if (form) ids = [form.id];
      }
      return { kind, ids };
    }
    return null;
  };

  const prefix: EntityNames['prefix'] = (text, kinds) => {
    const words = text.split(' ');
    for (let n = Math.min(6, words.length - 1); n > 0; n--) {
      const head = words.slice(0, n).join(' ').replace(/[:：]$/, '');
      // Exact names only here: a one-letter slip on a sentence's first word would invent an entity
      const key = nameKey(head.replace(/\s*\([^)]*\)$/, ''));
      const kind = kinds.find((k) => byKind[k].has(key) || byKind[k].has(ALIASES[k][key] ?? ''));
      const hit = kind && resolve(head, [kind]);
      if (hit) return { ...hit, rest: words.slice(n).join(' ') };
    }
    return null;
  };
  return { resolve, prefix };
}
