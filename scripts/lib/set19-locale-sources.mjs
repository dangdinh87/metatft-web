/**
 * Where the Set 19 text of the 7 extra languages comes from, and how one language's table is put together.
 * Used by build-set19-entity-locales.mjs (writes the tables) and translate-set19-locale-lines.ts (asks for what is missing).
 */
import fs from 'node:fs';
import path from 'node:path';
import { numberProblem } from './localized-text-check.mjs';
import { localizeText, templateLines } from './riot-template-align.mjs';
import { applySet19RiotLocaleCorrections, readSet19RiotCorrections } from './set19-riot-corrections.mjs';

/** Site locale → CommunityDragon file. Spanish follows the Latin American client, like Set 18. */
export const SET19_LOCALES = { ko: 'ko_kr', ja: 'ja_jp', 'zh-tw': 'zh_tw', th: 'th_th', id: 'id_id', 'pt-br': 'pt_br', es: 'es_mx' };
export const KINDS = ['champions', 'traits', 'items', 'augments'];
const MUTATOR = 'TFTSet19';

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
export const linesFile = (root, locale) => path.join(root, `scripts/data/set19-locale-lines/${locale}.json`);
/** English line → our translation, for the lines Riot's client does not have */
export const readLines = (root, locale) => (fs.existsSync(linesFile(root, locale)) ? readJson(linesFile(root, locale)) : {});

/** The names and templates we need from a CommunityDragon file (12 MB → under 2 MB) */
export function slimCdragon(data) {
  const set = (data.setData || []).find((s) => s.mutator === MUTATOR);
  if (!set) throw new Error(`CommunityDragon has no ${MUTATOR}`);
  const byApi = {};
  for (const i of data.items || []) byApi[i.apiName] ??= { name: i.name, desc: i.desc || '' };
  // Other sets' champions: only their names, for the units Set 19 lists under a code of our own
  for (const s of data.setData || []) for (const c of s.champions || []) byApi[c.apiName] ??= { name: c.name, champion: true };
  for (const t of set.traits || []) byApi[t.apiName] = { name: t.name, desc: t.desc || '' };
  for (const c of set.champions || []) byApi[c.apiName] = { name: c.name, champion: true, abilityName: c.ability?.name, desc: c.ability?.desc || '' };
  return byApi;
}

/** One language's names and templates, downloaded once and cached slimmed down */
export async function loadCdragon(root, cd, refresh = false) {
  const file = path.join(root, `.cache/cdragon-i18n/set19-${cd}.json`);
  if (!refresh && fs.existsSync(file)) return readJson(file);
  const url = `https://raw.communitydragon.org/latest/cdragon/tft/${cd}.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const slim = slimCdragon(await res.json());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(slim));
  return slim;
}

/**
 * The sentences written by hand for our comps (src/data/offbeat-comps-set19.json, curated-comps-set19.json), by comp.
 * The "Leveling: …" and "Item priority: …" lines stay out: the page shows those as its own sections, read from the English.
 */
export function compLines(root) {
  const offbeat = readJson(path.join(root, 'src/data/offbeat-comps-set19.json'));
  const curated = readJson(path.join(root, 'src/data/curated-comps-set19.json'));
  const out = [];
  const add = (id, line) => line?.trim() && !/^(Leveling|Item priority):| @ /.test(line) && out.push({ id, line });
  for (const c of offbeat.comps) {
    for (const line of [c.nameEn, c.subtitleEn, c.offbeat?.hookEn, ...(c.offbeat?.opening?.steps ?? []).map((s) => s.en)]) add(c.nameEn, line);
  }
  for (const { comps, coachingEn } of [offbeat, curated]) {
    for (const [id, entry] of Object.entries(coachingEn ?? {})) {
      const name = comps.find((c) => c.id === id)?.nameEn ?? id;
      for (const line of [...entry.whenToPlay, ...entry.guide]) add(name, line);
    }
  }
  return out;
}

/** "Req. Lvl 7 - " as each client writes it (unlockrequirement_playerlevel in Riot's string tables) */
const LEVEL_NEEDED = {
  ko: (n) => `요구 사항: ${n}레벨 - `,
  ja: (n) => `要件: Lv ${n} - `,
  'zh-tw': (n) => `任務等級${n} - `,
  th: (n) => `เงื่อนไข เลเวล ${n} - `,
  id: (n) => `Syarat: Lvl ${n} - `,
  'pt-br': (n) => `Req. Nv. ${n} - `,
  es: (n) => `Req. Nv. ${n} - `,
};

/** Shown to players, kept out of search until src/lib/seo/entity-page-guides.ts has their guide (owner, 02/01/2027) */
const CLOSED_LOCALES = new Set(['th', 'id']);

const sameName = (a, b) => (a || '').toLowerCase().replace(/’/g, "'") === (b || '').toLowerCase().replace(/’/g, "'");
const clean = (s) => s?.replace(/[\u2060\ufeff]/g, '').replace(/&nbsp;|\u00a0/g, ' ').trim();

/**
 * The language's table, and the English lines nobody has translated yet:
 * `missing` = [{ line, kind, apiName, riotEn, riotLoc }]. An entry with a missing line keeps its English text.
 */
export function buildLocaleTable({ root, locale, dataset, en, loc }) {
  const memory = readLines(root, locale);
  const table = { set: 19, locale, ...(CLOSED_LOCALES.has(locale) && { partial: true }), champions: {}, traits: {}, items: {}, augments: {}, comps: {} };
  const missing = new Map();
  const count = { official: 0, ours: 0, english: 0 };
  /** Same English name under another Riot code: how units and items that only our data lists get their name */
  const byEnglishName = (name, champion) => {
    const api = Object.keys(en).filter((a) => sameName(en[a].name, name) && Boolean(en[a].champion) === champion && loc[a]?.name);
    return loc[api.find((a) => !sameName(loc[a].name, name)) ?? api[0]]?.name;
  };
  const text = (kind, apiName, ours) => {
    if (!ours) return undefined;
    const rawEn = en[apiName]?.desc ?? '';
    const rawLoc = loc[apiName]?.desc ?? '';
    const r = localizeText({ rawEn, rawLoc, ours, lang: locale, memory, accept: (a, b) => !numberProblem(a, b, locale) });
    for (const line of r.missing) {
      if (!missing.has(line)) missing.set(line, { line, kind, apiName, riotEn: templateLines(rawEn).join('\n'), riotLoc: rawEn === rawLoc ? '' : templateLines(rawLoc).join('\n') });
    }
    count[r.text === null ? 'english' : r.official ? 'official' : 'ours']++;
    return r.text ?? undefined;
  };
  for (const kind of KINDS) {
    for (const e of dataset[kind]) {
      const api = e.apiName;
      // Riot's name when it is the same thing by name; a few augments were renamed by Riot after this export
      const official = en[api] && sameName(en[api].name, e.nameEn.replace(/Tacticians/, "Tactician's")) ? loc[api]?.name : undefined;
      const name = clean(official ?? memory[e.nameEn] ?? byEnglishName(e.nameEn, kind === 'champions') ?? e.nameEn);
      // Riot's Thai and Indonesian clients keep item and augment names in English
      if (name === e.nameEn && !official && !memory[name] && locale !== 'th' && locale !== 'id') missing.set(name, { line: name, kind, apiName: api, riotEn: '', riotLoc: '' });
      if (kind === 'champions') {
        const abilityName = clean(loc[api]?.abilityName ?? memory[e.ability?.nameEn] ?? e.ability?.nameEn);
        const abilityDesc = text(kind, api, e.ability?.descEn);
        // CommunityDragon has no Set 19 unlock conditions: ours, behind Riot's own words for the level
        const [, level, condition] = /^(?:Req\. Lvl (\d+) - )?(.+)$/.exec(e.unlockConditionEn ?? '') ?? [];
        if (condition && !memory[condition]) missing.set(condition, { line: condition, kind, apiName: api, riotEn: '', riotLoc: '' });
        const unlock = memory[condition] && `${level ? LEVEL_NEEDED[locale](level) : ''}${memory[condition]}`;
        table.champions[api] = { name, ...(abilityName ? { abilityName } : {}), ...(abilityDesc ? { abilityDesc } : {}), ...(unlock ? { unlock } : {}) };
      } else {
        const desc = text(kind, api, e.descEn);
        table[kind][api] = { name, ...(desc ? { desc } : {}) };
      }
    }
  }
  // A comp added today shows its English until someone runs the translation: never a reason to fail a build
  for (const { id, line } of compLines(root)) {
    if (memory[line]) table.comps[line] = memory[line];
    else if (!missing.has(line)) missing.set(line, { line, kind: 'comps', apiName: id, riotEn: '', riotLoc: '' });
  }
  // Official names of the augments Data Dragon corrects (scripts/fix-set19-from-riot.mjs)
  applySet19RiotLocaleCorrections(table, locale, readSet19RiotCorrections(root));
  return { table, missing: [...missing.values()], count };
}
