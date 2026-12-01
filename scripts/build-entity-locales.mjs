#!/usr/bin/env node
/**
 * Builds localized entity text (champion/ability, trait, item, augment names + descriptions) for the
 * site's extra locales from CommunityDragon, keyed by apiName:
 *
 *   src/data/i18n/set{N}/{locale}.json  →  { champions, traits, items, augments }
 *
 * Only entities present in src/data/tft-set{N}.json are written. A set CommunityDragon does not ship
 * yet (e.g. a PBE-only set) is skipped and the site falls back to English names for it.
 *
 *   node scripts/build-entity-locales.mjs            # every set dataset found in src/data
 *   node scripts/build-entity-locales.mjs --set 18   # one set
 *   node scripts/build-entity-locales.mjs --refresh  # re-download CDragon files
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanDesc, cleanTraitDesc } from './lib/cdragon-text.mjs';
import { writeServerRegistry } from './lib/entity-locale-registry.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT, '.cache/cdragon-i18n');
const OUT_ROOT = path.join(ROOT, 'src/data/i18n');

/** Site locale → CommunityDragon locale file. */
const LOCALES = {
  ko: 'ko_kr',
  ja: 'ja_jp',
  'zh-tw': 'zh_tw',
  th: 'th_th',
  id: 'id_id',
  'pt-br': 'pt_br',
  es: 'es_mx',
};

const args = process.argv.slice(2);
const refresh = args.includes('--refresh');
const onlySet = args.includes('--set') ? Number(args[args.indexOf('--set') + 1]) : null;

async function loadCdragon(cdLocale) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, `tft-${cdLocale}.json`);
  if (refresh || !fs.existsSync(file) || fs.statSync(file).size < 1000) {
    const url = `https://raw.communitydragon.org/latest/cdragon/tft/${cdLocale}.json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log(`downloaded ${cdLocale} (${(fs.statSync(file).size / 1e6).toFixed(1)} MB)`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function datasetSets() {
  return fs
    .readdirSync(path.join(ROOT, 'src/data'))
    .map((f) => /^tft-set(\d+)\.json$/.exec(f)?.[1])
    .filter(Boolean)
    .map(Number)
    .filter((n) => onlySet == null || n === onlySet);
}

const clean = (s) => (s || '').trim();

function buildTable(cd, dataset, locale) {
  const setData = cd.setData?.find((s) => s.mutator === `TFTSet${dataset.setNumber}`);
  if (!setData) return null;
  const champSrc = new Map(setData.champions.map((c) => [c.apiName, c]));
  const traitSrc = new Map(setData.traits.map((t) => [t.apiName, t]));
  const itemSrc = new Map(cd.items.map((i) => [i.apiName, i]));

  const table = { set: dataset.setNumber, locale, champions: {}, traits: {}, items: {}, augments: {} };
  const missing = { champions: 0, traits: 0, items: 0, augments: 0 };

  for (const c of dataset.champions) {
    const src = champSrc.get(c.apiName);
    if (!src?.name) { missing.champions++; continue; }
    table.champions[c.apiName] = {
      name: clean(src.name),
      abilityName: clean(src.ability?.name),
      abilityDesc: cleanDesc(src.ability?.desc || '', src.ability?.variables, null, locale),
    };
  }
  for (const t of dataset.traits) {
    const src = traitSrc.get(t.apiName);
    if (!src?.name) { missing.traits++; continue; }
    table.traits[t.apiName] = { name: clean(src.name), desc: cleanTraitDesc(src.desc || '', src.effects, locale) };
  }
  for (const [kind, list] of [['items', dataset.items], ['augments', dataset.augments]]) {
    for (const it of list) {
      const src = itemSrc.get(it.apiName);
      if (!src?.name) { missing[kind]++; continue; }
      table[kind][it.apiName] = { name: clean(src.name), desc: cleanDesc(src.desc || '', null, src.effects, locale) };
    }
  }
  return { table, missing };
}


const sets = datasetSets();
for (const [locale, cdLocale] of Object.entries(LOCALES)) {
  const cd = await loadCdragon(cdLocale);
  for (const setNumber of sets) {
    const dataset = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/tft-set${setNumber}.json`), 'utf8'));
    const built = buildTable(cd, dataset, locale);
    if (!built) {
      console.log(`set ${setNumber} ${locale}: not on CommunityDragon yet, skipped (English fallback)`);
      continue;
    }
    const outDir = path.join(OUT_ROOT, `set${setNumber}`);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, `${locale}.json`), JSON.stringify(built.table));
    const counts = Object.entries(built.table)
      .filter(([, v]) => typeof v === 'object')
      .map(([k, v]) => `${k} ${Object.keys(v).length}${built.missing[k] ? ` (-${built.missing[k]})` : ''}`)
      .join(', ');
    console.log(`set ${setNumber} ${locale}: ${counts}`);
  }
}

writeServerRegistry(ROOT);
