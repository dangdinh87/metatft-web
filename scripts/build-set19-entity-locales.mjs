#!/usr/bin/env node
/**
 * Localized Set 19 names for the site's extra locales while CommunityDragon has no Set 19 data.
 * Every string comes from a Riot source; nothing is translated by us:
 *
 *   - Band and solo trait names, their one-line description, and champion names: Riot's localized
 *     "TFT Set 19 Prismatic Tour Overview" article. Each locale's article has the same line layout as
 *     the English one, so trait headings and member lists are matched line by line.
 *   - Champion names the article does not list: Riot Data Dragon champion.json for that locale.
 *   - Item and augment names that carry over from Set 18 (same English name): the Set 18 table
 *     (CommunityDragon). Only names — their Set 19 descriptions stay English so no old number leaks in.
 *   - Class traits (Arcanist, Bodyguard, …), Set 19-only items and augments, ability text: not
 *     published in other languages yet → English fallback.
 *
 * Writes src/data/i18n/set19/{locale}.json and refreshes the server registry. Once CommunityDragon
 * ships Set 19, `npm run i18n:entities` overwrites these with the full official tables.
 *
 *   node scripts/build-set19-entity-locales.mjs [--refresh]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeServerRegistry } from './lib/entity-locale-registry.mjs';
import { applySet19RiotLocaleCorrections, readSet19RiotCorrections } from './lib/set19-riot-corrections.mjs';
import { applySet19TextCorrectionsToLocale, readSet19TextCorrections } from './lib/set19-text-corrections.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache/riot-set19-overview');
const OUT = path.join(ROOT, 'src/data/i18n/set19');
const ARTICLE = 'news/media/tft-set-19-prismatic-tour-overview/';
const DDRAGON_VERSION = '16.23.1';

/** Site locale → Riot TFT site locale (null: no localized article) + Data Dragon locale. */
const LOCALES = {
  ko: { riot: 'ko-kr', dd: 'ko_KR' },
  ja: { riot: 'ja-jp', dd: 'ja_JP' },
  'zh-tw': { riot: 'zh-tw', dd: 'zh_TW' },
  th: { riot: 'th-th', dd: 'th_TH' },
  id: { riot: null, dd: 'id_ID' },
  'pt-br': { riot: 'pt-br', dd: 'pt_BR' },
  es: { riot: 'es-mx', dd: 'es_MX' }, // the site's Spanish follows the Latin American client, like Set 18
};
const refresh = process.argv.includes('--refresh');
const normKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function cached(file, url) {
  const p = path.join(CACHE, file);
  if (!refresh && fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  const res = await fetch(url, { headers: { 'user-agent': 'metatft-data-builder' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const text = await res.text();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(p, text);
  return text;
}

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&rsquo;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

/** Article body as trimmed lines (same extraction for every locale, so line numbers line up). */
async function articleLines(riotLocale) {
  const html = await cached(`${riotLocale}.html`, `https://teamfighttactics.leagueoflegends.com/${riotLocale}/${ARTICLE}`);
  const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) throw new Error(`no article data for ${riotLocale}`);
  const chunks = [];
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object')
      for (const v of Object.values(o)) {
        if (typeof v === 'string' && /<(p|h\d|li)\b/.test(v)) chunks.push(v);
        else walk(v);
      }
  };
  walk(JSON.parse(m[1]));
  return decode(
    chunks
      .join('\n')
      .replace(/<(br|\/p|\/h\d|\/li|\/tr)[^>]*>/g, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .split('\n')
    .map((l) => l.replace(/[\u2705\u200b]/g, '').trim())
    .filter(Boolean);
}

const HEADING = /^(.+?)\s*[(（]\s*[\d|｜]+\s*[)）]/u;
/** "BEACH POP (3|5|7)" → ["BEACH POP"]; "INDIE (1) | RISING STAR (1)" → ["INDIE", "RISING STAR"] */
const splitNames = (l) => [...l.matchAll(/([^|｜(（]+?)\s*[(（][\d|｜\s]+[)）]/gu)].map((m) => m[1].trim()).filter(Boolean);
const splitMembers = (l) => l.split(/\s*[,，、]\s*/).map((x) => x.trim()).filter(Boolean);

/** Trait names, champion names and trait intro lines, English → localized, from the aligned articles. */
function alignArticles(en, loc) {
  const traits = new Map(); // normKey(English trait) → { name, desc }
  const champs = new Map(); // English champion name → localized
  if (en.length !== loc.length) throw new Error(`article layout differs (${en.length} vs ${loc.length} lines)`);
  for (let i = 0; i < en.length; i++) {
    if (!HEADING.test(en[i]) || !HEADING.test(loc[i])) continue;
    const enNames = splitNames(en[i]);
    const locNames = splitNames(loc[i]);
    if (enNames.length !== locNames.length) continue;
    const enMembers = splitMembers(en[i + 1] || '');
    const locMembers = splitMembers(loc[i + 1] || '');
    if (enMembers.length && enMembers.length === locMembers.length)
      enMembers.forEach((n, k) => champs.set(n, locMembers[k]));
    enNames.forEach((n, k) =>
      traits.set(normKey(n), { name: locNames[k], enDesc: en[i + 2] || '', desc: loc[i + 2] || '' })
    );
  }
  return { traits, champs };
}

/** Title-case only when the article shouts (all caps Latin); keeps "K/DA", "EDM", "R&B" as written. */
function displayName(locName, enHeading, datasetEnName) {
  // Article headings are upper-case styling; when the localized heading is the English one, use our casing
  if (normKey(locName) === normKey(enHeading)) return datasetEnName;
  if (locName.length > 4 && /\p{Lu}/u.test(locName) && locName === locName.toUpperCase()) {
    // Title case, but small connecting words stay lower ("Banda de um Monstro Só")
    const small = new Set(['de', 'da', 'das', 'do', 'dos', 'del', 'um', 'uma', 'e', 'y', 'el', 'la', 'los', 'las', 'o', 'a']);
    return locName
      .toLowerCase()
      .split(' ')
      .map((w, i) => (i > 0 && small.has(w) ? w : w.replace(/(^|-)(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase())))
      .join(' ');
  }
  return locName;
}

const set19 = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/tft-set19.json'), 'utf8'));
const set18 = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/tft-set18.json'), 'utf8'));
const set18ItemApiByName = new Map(set18.items.map((i) => [normKey(i.nameEn), i.apiName]));
const set18AugApiByName = new Map(set18.augments.map((a) => [normKey(a.nameEn), a.apiName]));
const enLines = await articleLines('en-us');

fs.mkdirSync(OUT, { recursive: true });
const textCorrections = readSet19TextCorrections(ROOT);
for (const [locale, src] of Object.entries(LOCALES)) {
  // partial: names only, descriptions mostly English → shown to users, kept out of search indexing
  const table = { set: 19, locale, partial: true, champions: {}, traits: {}, items: {}, augments: {} };
  const stats = { traits: 0, traitDesc: 0, champsArticle: 0, champsDDragon: 0, items: 0, augments: 0 };

  // 1) Riot overview article
  let aligned = { traits: new Map(), champs: new Map() };
  if (src.riot) aligned = alignArticles(enLines, await articleLines(src.riot));
  for (const t of set19.traits) {
    const a = aligned.traits.get(normKey(t.nameEn));
    if (!a) continue;
    const entry = { name: displayName(a.name, t.nameEn, t.nameEn) };
    // Swap Riot's English intro for the localized one; the numbered tier lines stay as they are
    if (a.desc && a.enDesc && t.descEn.startsWith(a.enDesc)) {
      entry.desc = a.desc + t.descEn.slice(a.enDesc.length);
      stats.traitDesc++;
    }
    table.traits[t.apiName] = entry;
    stats.traits++;
  }

  // 2) Champion names: article first, then Data Dragon (official LoL champion names)
  const dd = JSON.parse(
    await cached(`ddragon-${src.dd}.json`, `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/data/${src.dd}/champion.json`)
  );
  const ddEn = JSON.parse(
    await cached('ddragon-en_US.json', `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/data/en_US/champion.json`)
  );
  const ddByEnName = new Map(
    Object.entries(ddEn.data).map(([id, c]) => [normKey(c.name), dd.data[id]?.name]).filter(([, n]) => n)
  );
  for (const c of set19.champions) {
    // A footnote / list number can stick to a name in the article text ("9멜" for Mel, ko 08/12/2026):
    // a champion name never starts with a digit
    let name = aligned.champs.get(c.nameEn)?.replace(/^\d+\s*/, '') || undefined;
    if (name) stats.champsArticle++;
    else if ((name = ddByEnName.get(normKey(c.nameEn)))) stats.champsDDragon++;
    if (name) table.champions[c.apiName] = { name };
  }

  // 3) Items and augments carried over from Set 18: localized name only
  const t18 = JSON.parse(fs.readFileSync(path.join(ROOT, `src/data/i18n/set18/${locale}.json`), 'utf8'));
  for (const it of set19.items) {
    const api18 = set18ItemApiByName.get(normKey(it.nameEn)) || it.apiName;
    const name = t18.items[api18]?.name;
    if (name) {
      table.items[it.apiName] = { name };
      stats.items++;
    }
  }
  for (const aug of set19.augments) {
    const api18 = set18AugApiByName.get(normKey(aug.nameEn));
    const name = api18 && t18.augments[api18]?.name;
    if (name) {
      table.augments[aug.apiName] = { name };
      stats.augments++;
    }
  }

  // Official Riot names for the augments Data Dragon corrects (scripts/fix-set19-from-riot.mjs), then the
  // reviewed 19.1 mid-patch text fixes, so a rebuild keeps both
  applySet19RiotLocaleCorrections(table, locale, readSet19RiotCorrections(ROOT));
  applySet19TextCorrectionsToLocale(table, textCorrections);
  fs.writeFileSync(path.join(OUT, `${locale}.json`), JSON.stringify(table, null, 1) + '\n');
  console.log(`set 19 ${locale}:`, JSON.stringify(stats));
}
writeServerRegistry(ROOT);
