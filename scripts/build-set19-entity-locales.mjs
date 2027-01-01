#!/usr/bin/env node
/**
 * Set 19 names and descriptions for the site's 7 extra languages → src/data/i18n/set19/{locale}.json.
 *
 *   - Names and sentences: Riot's own client text (CommunityDragon), one template per language.
 *   - Numbers: our English text, which was checked against the live client (lib/riot-template-align.mjs).
 *   - Sentences Riot's client does not have (our trait intros, corrected lines, and all of Indonesian, which Riot
 *     ships in English): scripts/data/set19-locale-lines/{locale}.json, filled by `npm run i18n:set19:translate`.
 *
 * Run it after every change of the English text in src/data/tft-set19.json (each patch); `npm run
 * test:set19-locale-text` fails until the languages say the same numbers.
 *
 *   npm run i18n:set19              # CommunityDragon files from .cache when present
 *   npm run i18n:set19 -- --refresh # download them again (a new patch)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeServerRegistry } from './lib/entity-locale-registry.mjs';
import { SET19_LOCALES, buildLocaleTable, loadCdragon } from './lib/set19-locale-sources.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
const OUT = path.join(ROOT, 'src/data/i18n/set19');
const refresh = process.argv.includes('--refresh');

const dataset = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/tft-set19.json'), 'utf8'));
const en = await loadCdragon(ROOT, 'en_us', refresh);
let open = 0;
for (const [locale, cd] of Object.entries(SET19_LOCALES)) {
  const { table, missing, count } = buildLocaleTable({ root: ROOT, locale, dataset, en, loc: await loadCdragon(ROOT, cd, refresh) });
  fs.writeFileSync(path.join(OUT, `${locale}.json`), JSON.stringify(table, null, 1) + '\n');
  open += missing.length;
  console.log(`set 19 ${locale}: ${count.official} texts from Riot, ${count.ours} ours, ${count.english} still English (${missing.length} lines)`);
}
writeServerRegistry(ROOT);
if (open) console.log(`\n${open} lines to translate: npm run i18n:set19:translate, then run this again`);
