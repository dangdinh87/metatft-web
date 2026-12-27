#!/usr/bin/env node
/**
 * Corrects the provisional Set 19 dataset against Riot's official Data Dragon (16.23.1).
 *
 *   node scripts/fix-set19-from-riot.mjs                 # apply the committed corrections files
 *   node scripts/fix-set19-from-riot.mjs --refresh       # rebuild the Data Dragon corrections file, then apply
 *   node scripts/fix-set19-from-riot.mjs --skip-locales  # patch src/data/tft-set19.json only
 *
 * The corrections file (scripts/data/set19-riot-ddragon-corrections.json) is the reviewed source of truth:
 * Riot's text for the augments listed in RIOT_TEXT below, plus augments that exist in neither Data Dragon
 * nor the PBE client tables (NOT_IN_GAME). Both Set 19 build scripts apply it too, so a rebuild keeps it.
 * Checked 08/12/2026 against Data Dragon 16.23.1 (vi_VN, en_US) and the PBE 19.1.0 client tables.
 * 10/12/2026: 11 augments the PBE snapshot named differently from Riot (aliasOf) are kept under Riot's code
 * instead of being dropped, and the reviewed text corrections (19.1 mid-patch balance changes, "?"
 * placeholders; see scripts/lib/set19-text-corrections.mjs) are applied after the Data Dragon text.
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
import {
  addSet19Augments,
  applySet19AugmentAliases,
  applySet19TextCorrections,
  applySet19TextCorrectionsToLocale,
  readSet19TextCorrections,
} from './lib/set19-text-corrections.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DDRAGON_VERSION = '16.24.1';
const DATASET = path.join(ROOT, 'src/data/tft-set19.json');
const LOCALE_DIR = path.join(ROOT, 'src/data/i18n/set19');
/** Site locale → Data Dragon locale (same mapping as build-set19-entity-locales.mjs). */
const LOCALES = { ko: 'ko_KR', ja: 'ja_JP', 'zh-tw': 'zh_TW', th: 'th_TH', id: 'id_ID', 'pt-br': 'pt_BR', es: 'es_MX' };

/**
 * Augments whose name/description Riot publishes differently from the PBE snapshot.
 * `mergeFrom`: the PBE snapshot listed this augment twice; the other entry is folded in (icon, tier, stages)
 * and dropped.
 * `aliasOf`: the PBE snapshot has this augment under another code. Riot's text is identical (checked
 * against Data Dragon 16.23.1 en_US + vi_VN), so the PBE entry is renamed to Riot's code.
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
  // Patch 19.2 (checked 23/12/2026): the snapshot had the 19.1 numbers or grants
  DA_Dummify: {}, // Dummify
  DA_18_FOURcing: {}, // FOURcing
  DA_19_AimHigh: {}, // Aim High
  DA_Augment19_Heartsteel_SmallSquad: {}, // Small Squad
  DA_CognitiveOverload: {}, // Cognitive Overload
  DA_Epoch: {}, // Epoch
  DA_EpochPlus: {}, // Epoch+
  DA_Jazz19_DigOnThis: {}, // Dig on This
  DA_MakeshiftArmorII: {}, // Makeshift Armor II
  DA_Pentakill19_GatheringStorm: {}, // Gathering Storm
  DA_PromisedProtection: {}, // Promised Protection
  DA_RanduinsOmenAugment: {}, // Randuin's Omen
  DA_SubmitToThePit: {}, // Submit to the Pit
  DA_Swiftstriker19_DeathByAThousandCuts: {}, // Death by a Thousand Cuts
  DA_19_JazzCirclet: {}, // Jazz Circlet
  DA_19_KDAPrismaticTourPlus: {}, // K/DA Prismatic Tour+
  DA_19_PentakillPrismaticTourPlus: {}, // Pentakill Prismatic Tour+
  DA_19_PyramidScheme: {}, // Pyramid Scheme
  DA_19_RenegadeCrown: {}, // Renegade Crown
  DA_19_SwiftstrikerCirclet: {}, // Swiftstriker Circlet
  DA_LevelUp: {}, // Level Up!
  DA_MadScience: {}, // Mad Science
  DA_19_ArcanistCirclet: {}, // Arcanist Circlet
  DA_19_ArcanistCrown: {}, // Arcanist Crown
  DA_19_HeartsteelCirclet: {}, // Heartsteel Circlet
  DA_19_HeartsteelCrown: {}, // Heartsteel Crown
  DA_19_HitmakerCirclet: {}, // Hitmaker Circlet
  DA_19_HitmakerCrown: {}, // Hitmaker Crown
  DA_19_IllBeatsCrown: {}, // Illbeats Crown
  DA_19_IonicSparkCrown: {}, // Ionic Spark Crown
  DA_19_JazzCrown: {}, // Jazz Crown
  DA_19_KDACrown: {}, // K/DA Crown
  DA_19_OceanSongCirclet: {}, // Beach Pop Circlet
  DA_19_OceanSongCrown: {}, // Beach Pop Crown
  DA_19_PentakillCirclet: {}, // Pentakill Circlet
  DA_19_SwiftstrikerCrown: {}, // Swiftstriker Crown
  DA_19_TrueDamageCirclet: {}, // True Damage Circlet
  DA_19_VirtuososCirclet: {}, // Classical Circlet
  // Checked 28/12/2026: new in 19.2, renamed in 19.2 ("Pandora's Box" → Supercombobulator), and three Prismatic
  // Tours whose Vietnamese name Riot writes with the band first
  DA_19_HundredPercentChanceOfSlay: {},
  DA_PandorasBox: {},
  DA_19_IonicSparkPrismaticTour: {},
  DA_19_KDAPrismaticTour: {},
  DA_19_PentakillPrismaticTour: {},
  // Riot code ← PBE code (same name and text in Data Dragon)
  DA_VIPAccess: { aliasOf: 'DA_BlindBox' },
  DA_VIPAccessPlus: { aliasOf: 'DA_BlindBoxPlus' },
  DA_VIPAccessPlusPlus: { aliasOf: 'DA_BlindBoxPlusPlus' },
  DA_VIPAccessII: { aliasOf: 'DA_BlindBoxII' },
  DA_VIPAccessIIPlus: { aliasOf: 'DA_BlindBoxIIPlus' },
  DA_BundleOShrooms: { aliasOf: 'DA_BundleOShroomsGold' }, // Bundle o' Shrooms II (11 mushrooms)
  DA_Steamroll: { aliasOf: 'DA_KeepingTempo' },
  DA_KnowledgeDownload: { aliasOf: 'DA_KnowledgeDownloadI' },
  DA_DangerousDuet: { aliasOf: 'DA_StrangeDuet' },
  DA_DangerousDuetII: { aliasOf: 'DA_StrangeDuetII' },
  DA_DangerousDuetIII: { aliasOf: 'DA_StrangeDuetIII' },
};

/**
 * In neither Data Dragon 16.23.1 (by code or by name) nor the PBE 19.1.0 client tables: not offered in Set 19.
 * Bundle o' Shrooms (6 mushrooms) is the PBE Silver tier; Riot only ships "Bundle o' Shrooms II".
 */
const NOT_IN_GAME = [
  { apiName: 'DA_BundleOShroomsSilver', nameEn: "Bundle o' Shrooms" },
  { apiName: 'DA_GainGoldPlus', nameEn: 'Gain 28 Gold' },
  { apiName: 'DA_FamilyHeirlooms', nameEn: 'Family Heirlooms' },
  { apiName: 'DA_PartnersUnited_III', nameEn: 'Partners United III' },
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
  const loc = Object.fromEntries(await Promise.all(Object.entries(LOCALES).map(async ([site, dd]) => {
    // Riot does not publish every locale for every version (id_ID: 403 on 16.24.1): keep what was reviewed before
    const data = await ddragon(dd).catch((e) => (console.warn(`skipped ${site}: ${e.message}`), {}));
    return [site, data];
  })));
  const previous = readSet19RiotCorrections(ROOT)?.augments ?? {};
  const augments = {};
  for (const [apiName, opts] of Object.entries(RIOT_TEXT)) {
    if (!vi[apiName] || !en[apiName]) throw new Error(`${apiName} is not in Data Dragon ${DDRAGON_VERSION}`);
    augments[apiName] = {
      ...opts,
      name: vi[apiName].name.trim(),
      nameEn: en[apiName].name.trim(),
      desc: riotText(vi[apiName].description),
      descEn: riotText(en[apiName].description),
      locales: { ...previous[apiName]?.locales, ...Object.fromEntries(Object.entries(loc).map(([site, d]) => [site, d[apiName]?.name?.trim()]).filter(([, n]) => n)) },
    };
  }
  // Match by name before dropping: a PBE augment whose name Riot ships under another code is an alias, not gone
  const ddNames = new Set(Object.values(en).map((a) => a.name.trim().toLowerCase()));
  for (const { apiName, nameEn } of NOT_IN_GAME) {
    if (vi[apiName]) throw new Error(`${apiName} IS in Data Dragon ${DDRAGON_VERSION}; remove it from NOT_IN_GAME`);
    if (ddNames.has(nameEn.toLowerCase())) {
      throw new Error(`${apiName} ("${nameEn}") has a Data Dragon namesake; review it as an aliasOf entry, not NOT_IN_GAME`);
    }
  }
  for (const [apiName, opts] of Object.entries(RIOT_TEXT)) {
    if (opts.aliasOf && riotText(en[apiName].description) === '') throw new Error(`${apiName}: empty Data Dragon text`);
  }
  const out = {
    source: `Riot Data Dragon ${DDRAGON_VERSION} (tft-augments.json: vi_VN, en_US, ${Object.values(LOCALES).join(', ')})`,
    checkedAt: new Date().toISOString().slice(0, 10),
    augments,
    augmentsNotInGame: NOT_IN_GAME.map(({ apiName, nameEn }) => ({
      apiName,
      nameEn,
      reason: `not in Data Dragon ${DDRAGON_VERSION} (by code or by name) nor the PBE 19.1.0 client tables`,
    })),
  };
  fs.writeFileSync(path.join(ROOT, CORRECTIONS_FILE), JSON.stringify(out, null, 2) + '\n');
  console.log(`wrote ${CORRECTIONS_FILE}: ${Object.keys(augments).length} corrected, ${NOT_IN_GAME.length} not in game`);
}

if (process.argv.includes('--refresh')) await refresh();
const corrections = readSet19RiotCorrections(ROOT);
if (!corrections) throw new Error(`${CORRECTIONS_FILE} missing; run with --refresh`);

const dataset = JSON.parse(fs.readFileSync(DATASET, 'utf-8'));
const textDocs = readSet19TextCorrections(ROOT);
const aliasCounts = { ...applySet19AugmentAliases(dataset, corrections), ...addSet19Augments(dataset, textDocs) };
const counts = applySet19RiotCorrections(dataset, corrections);
// After the Data Dragon text (and its vi decimal comma): the reviewed `from` strings are written against it
const textCounts = applySet19TextCorrections(dataset, textDocs);
fs.writeFileSync(DATASET, JSON.stringify(dataset, null, 2));
console.log('tft-set19.json', { ...aliasCounts, ...counts, ...textCounts });

for (const site of process.argv.includes('--skip-locales') ? [] : Object.keys(LOCALES)) {
  const file = path.join(LOCALE_DIR, `${site}.json`);
  if (!fs.existsSync(file)) continue;
  const table = JSON.parse(fs.readFileSync(file, 'utf-8'));
  // Riot names, and the PBE codes of merged / aliased / removed augments dropped (set19-riot-corrections.mjs)
  const c = applySet19RiotLocaleCorrections(table, site, corrections);
  Object.assign(c, applySet19TextCorrectionsToLocale(table, textDocs));
  fs.writeFileSync(file, JSON.stringify(table, null, 1) + '\n');
  console.log(`i18n/set19/${site}.json`, c);
}
