// Applies the reviewed Riot Data Dragon corrections (scripts/data/set19-riot-ddragon-corrections.json,
// written by scripts/fix-set19-from-riot.mjs --refresh) to the Set 19 dataset and its locale tables.
//
// Why: the provisional Set 19 data comes from a PBE snapshot (Blitz). Riot's own Data Dragon 16.23.1
// (vi_VN / en_US) disagrees with it on a few augments: wrong ids (DA_GainGold is "Knowledge Download II",
// not "Gain 21 Gold"), "+" versions that Riot ships under the base id, PBE numbers that changed for live,
// and augments that exist in neither Data Dragon nor the PBE client tables. Shared by the CLI (patches the
// committed JSON in place) and by the two Set 19 build scripts, so a rebuild cannot bring the old text back.
import fs from 'node:fs';
import path from 'node:path';

export const CORRECTIONS_FILE = 'scripts/data/set19-riot-ddragon-corrections.json';

export function readSet19RiotCorrections(root) {
  const file = path.join(root, CORRECTIONS_FILE);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) : undefined;
}

/**
 * Vietnamese decimal comma, as Riot's vi_VN text writes it ("1,5 giây", not "1.5 giây").
 * "1.000 Máu" is a Vietnamese thousands separator and stays as is: a 1–3 digit integer part (not 0)
 * followed by exactly three digits.
 */
export function viDecimalComma(text) {
  if (typeof text !== 'string') return text;
  return text.replace(/(\d+)\.(\d+)/g, (m, int, frac) =>
    frac.length === 3 && int.length <= 3 && int !== '0' ? m : `${int},${frac}`,
  );
}

/** Copy the fields a merged entry takes from the entry it absorbs (icon, rarity tier, offer stages, category). */
const MERGED_FIELDS = ['icon', 'tierLevel', 'tierRank', 'category', 'categoryEn', 'stages'];

/**
 * Mutates `dataset` (src/data/tft-set19.json shape). Returns counts of what changed.
 * Idempotent: running it twice changes nothing the second time.
 */
export function applySet19RiotCorrections(dataset, corrections) {
  const counts = { augmentsCorrected: 0, augmentsMerged: 0, augmentsRemoved: 0, viDecimals: 0 };
  if (!corrections) return counts;
  const byApi = new Map(dataset.augments.map((a) => [a.apiName, a]));

  for (const [apiName, fix] of Object.entries(corrections.augments || {})) {
    const aug = byApi.get(apiName);
    if (!aug) continue;
    const source = fix.mergeFrom && byApi.get(fix.mergeFrom);
    if (source) {
      for (const k of MERGED_FIELDS) if (source[k] !== undefined) aug[k] = source[k];
      counts.augmentsMerged++;
    }
    const before = JSON.stringify([aug.name, aug.nameEn, aug.desc, aug.descEn]);
    if (fix.name) aug.name = fix.name;
    if (fix.nameEn) aug.nameEn = fix.nameEn;
    if (fix.desc) aug.desc = fix.desc;
    if (fix.descEn) aug.descEn = fix.descEn;
    if (JSON.stringify([aug.name, aug.nameEn, aug.desc, aug.descEn]) !== before) counts.augmentsCorrected++;
  }

  const removed = new Set([
    ...(corrections.augmentsNotInGame || []).map((r) => r.apiName),
    ...Object.values(corrections.augments || {}).map((f) => f.mergeFrom).filter(Boolean),
  ]);
  const kept = dataset.augments.filter((a) => !removed.has(a.apiName));
  counts.augmentsRemoved = dataset.augments.length - kept.length;
  dataset.augments = kept;

  const comma = (obj, key) => {
    if (typeof obj?.[key] !== 'string') return;
    const next = viDecimalComma(obj[key]);
    if (next !== obj[key]) {
      obj[key] = next;
      counts.viDecimals++;
    }
  };
  for (const c of dataset.champions) comma(c.ability, 'desc');
  for (const t of dataset.traits) comma(t, 'desc');
  for (const i of dataset.items) comma(i, 'desc');
  for (const a of dataset.augments) comma(a, 'desc');
  return counts;
}

/**
 * Mutates one src/data/i18n/set19/{locale}.json table: official Riot names for the corrected augments
 * (Data Dragon ships them for every locale) and no entries for augments the dataset no longer has.
 */
export function applySet19RiotLocaleCorrections(table, locale, corrections) {
  const counts = { names: 0, removed: 0 };
  if (!corrections || !table?.augments) return counts;
  for (const [apiName, fix] of Object.entries(corrections.augments || {})) {
    const name = fix.locales?.[locale];
    if (!name) continue;
    if (table.augments[apiName]?.name !== name) {
      table.augments[apiName] = { ...(table.augments[apiName] || {}), name };
      counts.names++;
    }
  }
  // Not in the game, folded into another entry (mergeFrom), or renamed to Riot's code (aliasOf, the old
  // PBE code then names nothing), so a locale rebuild keeps the 10/12/2026 alias fixes
  const removed = [
    ...(corrections.augmentsNotInGame || []).map((r) => r.apiName),
    ...Object.values(corrections.augments || {}).map((f) => f.mergeFrom).filter(Boolean),
    ...Object.values(corrections.augments || {}).map((f) => f.aliasOf).filter(Boolean),
  ];
  for (const apiName of removed) {
    if (table.augments[apiName]) {
      delete table.augments[apiName];
      counts.removed++;
    }
  }
  return counts;
}
