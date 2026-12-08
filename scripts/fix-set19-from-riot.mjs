#!/usr/bin/env node
/**
 * Corrects the provisional Set 19 dataset against Riot's official Data Dragon (16.23.1).
 *
 *   node scripts/fix-set19-from-riot.mjs            # apply the committed corrections file
 *   node scripts/fix-set19-from-riot.mjs --refresh  # rebuild the corrections file from Data Dragon, then apply
 *
 * The corrections file (scripts/data/set19-riot-ddragon-corrections.json) is the reviewed source of truth:
 * Riot's text for the augments listed in RIOT_TEXT below, plus augments that exist in neither Data Dragon
 * nor the PBE client tables (NOT_IN_GAME). Both Set 19 build scripts apply it too, so a rebuild keeps it.
 * Checked 08/12/2026 against Data Dragon 16.23.1 (vi_VN, en_US) and the PBE 19.1.0 client tables.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CORRECTIONS_FILE,
  applySet19RiotCorrections,
  applySet19RiotLocaleCorrections,
  readSet19RiotCorrections,
} from './lib/set19-riot-corrections.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DDRAGON_VERSION = '16.23.1';
const DATASET = path.join(ROOT, 'src/data/tft-set19.json');
const LOCALE_DIR = path.join(ROOT, 'src/data/i18n/set19');
/** Site locale → Data Dragon locale (same mapping as build-set19-entity-locales.mjs). */
const LOCALES = { ko: 'ko_KR', ja: 'ja_JP', 'zh-tw': 'zh_TW', th: 'th_TH', id: 'id_ID', 'pt-br': 'pt_BR', es: 'es_MX' };

/**
 * Augments whose name/description Riot publishes differently from the PBE snapshot.
 * `mergeFrom`: the PBE snapshot listed this augment twice; the other entry is folded in (icon, tier, stages)
 * and dropped.
 */
const RIOT_TEXT = {
  // PBE snapshot had "Gain 21 Gold" under this id; Riot: Knowledge Download II (Gain 30 XP)
  DA_GainGold: { mergeFrom: 'DA_KnowledgeDownloadII' },
  // Riot ships the "+" version under the base id (14 gold / 18+6 gold)
  DA_CritQuintessence: { mergeFrom: 'DA_CritQuintessencePlus' },
  DA_FeelingLucky: { mergeFrom: 'DA_FeelingLuckyPlus' },
  // Live numbers: 50% gold chance (PBE 40%); + version needs 25 gold (PBE 20)
  DA_Augment19_Manager_ManagementTrack: {},
  DA_Augment19_Manager_ManagementTrackPlus: {},
  // PBE text had "? gold"; Riot: 2 gold
  DA_PrismaticDestiny: {},
  // vi name: "Trang Bị Pandora" (PBE: "Hộp Pandora")
  DA_PandorasItemsI: {},
  DA_PandorasItemsIIMinus: {},
  DA_PandorasItemsIIPlus: {},
  DA_PandorasItemsIIPlusPlus: {},
  DA_PandorasItemsIII: {},
};

/** In neither Data Dragon 16.23.1 nor the PBE 19.1.0 client tables: not offered in Set 19. */
const NOT_IN_GAME = [
  'DA_BlindBox', 'DA_BlindBoxPlus', 'DA_BlindBoxPlusPlus', 'DA_BlindBoxII', 'DA_BlindBoxIIPlus',
  'DA_BundleOShroomsSilver', 'DA_BundleOShroomsGold',
  'DA_KeepingTempo', 'DA_KnowledgeDownloadI',
  'DA_StrangeDuet', 'DA_StrangeDuetII', 'DA_StrangeDuetIII',
  'DA_GainGoldPlus', 'DA_FamilyHeirlooms', 'DA_PartnersUnited_III',
];

/** Riot's text → the site's: \r\n paragraphs, tags and the tournament credit line dropped (as the build does). */
function riotText(raw) {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n\n[^\n]*\b(19|20)\d{2}\s*$/, '') // "…\n\nSpace Gods Tactician's Crown, 2026"
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

async function ddragon(locale) {
  const url = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/data/${locale}/tft-augments.json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return (await res.json()).data;
}

async function refresh() {
  const [vi, en] = await Promise.all([ddragon('vi_VN'), ddragon('en_US')]);
  const loc = Object.fromEntries(await Promise.all(Object.entries(LOCALES).map(async ([site, dd]) => [site, await ddragon(dd)])));
  const augments = {};
  for (const [apiName, opts] of Object.entries(RIOT_TEXT)) {
    if (!vi[apiName] || !en[apiName]) throw new Error(`${apiName} is not in Data Dragon ${DDRAGON_VERSION}`);
    augments[apiName] = {
      ...opts,
      name: vi[apiName].name.trim(),
      nameEn: en[apiName].name.trim(),
      desc: riotText(vi[apiName].description),
      descEn: riotText(en[apiName].description),
      locales: Object.fromEntries(Object.entries(loc).map(([site, d]) => [site, d[apiName]?.name?.trim()]).filter(([, n]) => n)),
    };
  }
  for (const apiName of NOT_IN_GAME) {
    if (vi[apiName]) throw new Error(`${apiName} IS in Data Dragon ${DDRAGON_VERSION}; remove it from NOT_IN_GAME`);
  }
  const out = {
    source: `Riot Data Dragon ${DDRAGON_VERSION} (tft-augments.json: vi_VN, en_US, ${Object.values(LOCALES).join(', ')})`,
    checkedAt: new Date().toISOString().slice(0, 10),
    augments,
    augmentsNotInGame: NOT_IN_GAME.map((apiName) => ({ apiName, reason: 'not in Data Dragon 16.23.1 nor the PBE 19.1.0 client tables' })),
  };
  fs.writeFileSync(path.join(ROOT, CORRECTIONS_FILE), JSON.stringify(out, null, 2) + '\n');
  console.log(`wrote ${CORRECTIONS_FILE}: ${Object.keys(augments).length} corrected, ${NOT_IN_GAME.length} not in game`);
}

if (process.argv.includes('--refresh')) await refresh();
const corrections = readSet19RiotCorrections(ROOT);
if (!corrections) throw new Error(`${CORRECTIONS_FILE} missing; run with --refresh`);

const dataset = JSON.parse(fs.readFileSync(DATASET, 'utf-8'));
const counts = applySet19RiotCorrections(dataset, corrections);
fs.writeFileSync(DATASET, JSON.stringify(dataset, null, 2));
console.log('tft-set19.json', counts);

for (const site of Object.keys(LOCALES)) {
  const file = path.join(LOCALE_DIR, `${site}.json`);
  if (!fs.existsSync(file)) continue;
  const table = JSON.parse(fs.readFileSync(file, 'utf-8'));
  const c = applySet19RiotLocaleCorrections(table, site, corrections);
  fs.writeFileSync(file, JSON.stringify(table, null, 1) + '\n');
  console.log(`i18n/set19/${site}.json`, c);
}
