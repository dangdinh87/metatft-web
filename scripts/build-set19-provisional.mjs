/**
 * Build a PROVISIONAL TFT Set 19 (Prismatic Tour / Nhạc Hội Muôn Màu) dataset.
 *
 * Why provisional: as of 2026-11-27 Set 19 only ships inside Riot's new encrypted
 * Unreal TFT client. Static unit data and versioned champion pictures are updated separately.
 * Review and import champion art with the assets:sync tooling.
 *
 * Source priority (see plans/reports/research-261127-1851-tft-set19-data-analysis.md):
 *   1. Riot official "TFT Set 19 Prismatic Tour Overview" (VI + EN)  -> band/unique trait
 *      breakpoints + descriptions          (.cache/set19-riot/overview_{en,vi}.txt)
 *   2. Blitz PBE static JSON (user-approved temporary fill)          -> costs, classes,
 *      abilities, stats, items, augments, unlocks, PBE comps        (.cache/set19-raw/)
 *   3. Item and augment icons from CommunityDragon. Champion images are selected at runtime
 *      from the common Set/patch/variant asset registry.
 *
 * Outputs: src/data/tft-set19.json, src/data/meta-comps-set19.json
 *
 * Stats policy (owner rule: only Riot-derived real numbers): the third-party Blitz stats are never
 * copied into the outputs. Champions, items and augments get a neutral baseline (BASELINE below) and
 * comps are written as unobserved guides (gamesSampled 0, lowSample true, no histogram): the UI shows
 * "—" and the live clustering fills in real numbers once ranked boards exist. Only the editorial
 * tier letter and the list order (Blitz order) are kept.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { starScaledFixes, applyStarScaledFixes } from './lib/star-scaled-ability-values.mjs';
import { stripLiveCounters } from './lib/strip-live-counters.mjs';
import { sanitizeSet19Comp } from './lib/set19-comp-sanity.mjs';
import { applySet19CdragonIcons, readSet19IconManifest } from './lib/set19-cdragon-icons.mjs';
import { applySet19RiotCorrections, readSet19RiotCorrections } from './lib/set19-riot-corrections.mjs';
import { applySet19RoleItems, readRiotRoleItems } from './lib/set19-role-items.mjs';
import { addSet19Augments, applySet19AugmentAliases, applySet19TextCorrections, readSet19TextCorrections } from './lib/set19-text-corrections.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, '.cache/set19-raw');
const RIOT = path.join(ROOT, '.cache/set19-riot');
const CD = path.join(ROOT, '.cache/cdragon-latest');
// SET19_OUT_DIR: write somewhere else (e.g. a scratch dir) to diff or cherry-pick entries without touching src/data
const OUT_DIR = process.env.SET19_OUT_DIR || path.join(ROOT, 'src/data');
const OUT_DATASET = path.join(OUT_DIR, 'tft-set19.json');
const OUT_COMPS = path.join(OUT_DIR, 'meta-comps-set19.json');
const SET18 = path.join(ROOT, 'src/data/tft-set18.json');
const DDRAGON_VERSION = '16.23.1';
const CDRAGON_GAME = 'https://raw.communitydragon.org/latest/game/';

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf-8'));
const raw = (lang, kind) => readJson(path.join(RAW, `${lang}_${kind}.json`));

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------
// Riot stat-icon tokens (%i:scaleAP% ...) -> readable labels, so "22" becomes "(Giáp + Kháng Phép) 22"
const STAT_LABELS = {
  scaleAP: ['SMPT', 'AP'],
  scaleAD: ['SMCK', 'AD'],
  scaleHealth: ['Máu', 'Health'],
  scaleAS: ['Tốc Độ Đánh', 'AS'],
  scaleArmor: ['Giáp', 'Armor'],
  scaleMR: ['Kháng Phép', 'MR'],
  scaleDA: ['Khuếch Đại ST', 'Damage Amp'],
  scaleDR: ['Chống Chịu', 'Durability'],
  scaleCrit: ['Tỉ Lệ Chí Mạng', 'Crit Chance'],
  scaleCritMult: ['ST Chí Mạng', 'Crit Damage'],
  scaleSV: ['Hút Máu Toàn Phần', 'Omnivamp'],
  scaleMana: ['Năng Lượng', 'Mana'],
  TFTManaRegen: ['Hồi Năng Lượng', 'Mana Regen'],
};
function statTokensToText(s, lang) {
  const idx = lang === 'en' ? 1 : 0;
  return s.replace(/(?:%i:[A-Za-z]+%\s*)+/g, (run) => {
    const labels = [...run.matchAll(/%i:([A-Za-z]+)%/g)].map((m) => STAT_LABELS[m[1]]?.[idx]).filter(Boolean);
    return labels.length ? `(${[...new Set(labels)].join(' + ')}) ` : '';
  });
}

function cleanText(s, lang = 'vi') {
  if (!s || typeof s !== 'string') return '';
  return stripLiveCounters(cleanTextRaw(s, lang));
}

function cleanTextRaw(s, lang) {
  return statTokensToText(s, lang)
    .replace(/<br\s*\/?>/gi, '\n')
    // source sometimes glues a word to a highlighted number: "ít đi<bright>10%" -> "ít đi 10%"
    .replace(/([A-Za-zÀ-ỹ])(<(?!\/)[^>]+>)(?=\d)/g, '$1 $2')
    // the same number again inside a tag (K'Sante's "25<rules>25</rules>" became "2525" on the site)
    .replace(/(\d[\d.,/%]*)<([a-z]\w*)[^>]*>\1<\/\2>/gi, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\(([^()]+)\) ([.,;)])/g, '($1)$2')
    // a conditional tooltip block can render the same value twice: "(AP) 50/75/115 (AP) 50/75/115"
    .replace(/(\([^()\n]+\) [\d.]+(?:\/[\d.]+)+) \1(?![\d/])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
const normKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const round2 = (n) => Math.round(n * 100) / 100;

function tierFromAvg(avg) {
  if (avg <= 4.08) return 'S';
  if (avg <= 4.35) return 'A';
  if (avg <= 4.62) return 'B';
  if (avg <= 4.85) return 'C';
  return 'D';
}

/** Neutral numbers for entities that have no observed ranked data (see the stats policy in the header). */
const BASELINE = { avgPlace: 4.5, winRate: 0, top4Rate: 0, pickRate: 0, tier: 'B' };

/** Generated hexagon SVG placeholder (data URI) for assets Riot has not published yet. */
function placeholderIcon(label, color = '#6b7280') {
  const initials = String(label || '?')
    .replace(/[^A-Za-zÀ-ỹ0-9&/ ]/g, '')
    .split(/[\s/&]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="10" fill="#181b22"/>` +
    `<polygon points="32,6 54,19 54,45 32,58 10,45 10,19" fill="none" stroke="${color}" stroke-width="3"/>` +
    `<text x="32" y="38" text-anchor="middle" font-family="Arial,sans-serif" font-size="17" font-weight="700" fill="#e5e7eb">${initials}</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const toCdragonPng = (p) =>
  p && typeof p === 'string' && p.includes('/') && !/^none$/i.test(p)
    ? `${CDRAGON_GAME}${p.toLowerCase().replace(/\.(tex|dds)$/i, '.png')}`
    : '';

// ---------------------------------------------------------------------------
// 1. Riot official overview: trait breakpoints + descriptions
// ---------------------------------------------------------------------------
function parseRiotOverview(file) {
  const t = fs.readFileSync(file, 'utf-8');
  const lines = t.split('\n').map((l) => l.trim());
  const out = new Map(); // normalized trait name -> { breakpoints, members, desc }
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^([A-ZÀ-Ỹ0-9&/\-. |']+?) \(([\d|]+)\)/u);
    if (!m) continue;
    const names = m[1].split('|').map((x) => x.trim()).filter(Boolean);
    const breakpoints = m[2].split('|').map(Number);
    const rest = lines[i].slice(m[0].length).trim();
    // EN layout: "NAME (bp)\nmembers\ndesc"; VI layout sometimes inline on one line
    let members = lines[i + 1] || '';
    let desc = lines[i + 2] || '';
    if (rest) {
      members = rest;
      desc = lines[i + 1] || '';
    }
    for (const n of names) out.set(normKey(n), { breakpoints, members, desc: desc.trim() });
  }
  return out;
}
const riotEn = parseRiotOverview(path.join(RIOT, 'overview_en.txt'));
const riotVi = parseRiotOverview(path.join(RIOT, 'overview_vi.txt'));

// ---------------------------------------------------------------------------
// Load raw sources
// ---------------------------------------------------------------------------
const unitsVi = raw('vi_vn', 'units');
const unitsEn = raw('en_us', 'units');
const traitsVi = raw('vi_vn', 'traits');
const traitsEn = raw('en_us', 'traits');
const itemsVi = raw('vi_vn', 'items');
const itemsEn = raw('en_us', 'items');
const augVi = raw('vi_vn', 'augments');
const augEn = raw('en_us', 'augments');
const rolesVi = raw('vi_vn', 'champion-roles');
const rolesEn = raw('en_us', 'champion-roles');
const unlockVi = raw('vi_vn', 'unlockables');
const unlockEn = raw('en_us', 'unlockables');
// The source joins multi-part conditions with a comma, which reads as "either". Rakan needs BOTH
// streaks (cross-checked against several Set 19 unlock guides, 30/11).
const UNLOCK_OVERRIDES = {
  DA_Rakan19: {
    vi: 'Ở Cấp 8 trở lên: thắng 4 giao tranh liên tiếp và thua 3 giao tranh liên tiếp (cần cả hai)',
    en: 'At Level 8+: win 4 combats in a row and lose 3 combats in a row (both required)',
  },
};
/** "Yêu Cầu Cấp 7 - Có 85 Vàng…" → "Từ cấp 7: có 85 Vàng…" (it opens champion snippets, 23/12/2026) */
const tidyUnlockVi = (text) =>
  text
    .replace(/^Yêu Cầu Cấp (\d+) - (Có|Chỉ|Kích|Tướng)?/, (_, level, word = '') => `Từ cấp ${level}: ${word.toLowerCase()}`)
    .replace(/(?:trong )?khi triển khai Xayah/, 'khi có Xayah trên sân');
const wispsVi = raw('vi_vn', 'wisps');
const wispsEn = raw('en_us', 'wisps');
const unitStats = new Map(readJson(path.join(RAW, 'unit_stats.json')).data.map((s) => [s.unit_api_name, s]));
const comps = readJson(path.join(RAW, 'analyzed_comps.json')).data;
const set18 = readJson(SET18);
const cdEn = readJson(path.join(CD, 'en_us.json'));
// Vietnamese translations for lines the VI source left in English (scripts/data/set19-vi-overrides.json)
const VI_OVERRIDES = readJson(path.join(ROOT, 'scripts/data/set19-vi-overrides.json'));
const viLines = (text) => text.split('\n').map((l) => VI_OVERRIDES.lines[l.trim()] ?? l).join('\n');

// ---------------------------------------------------------------------------
// Image lookups (official Riot/CDragon only)
// ---------------------------------------------------------------------------
const cdTraitIconByName = new Map();
for (const s of cdEn.setData) for (const t of s.traits || []) {
  const icon = toCdragonPng(t.icon);
  if (t.name && icon) cdTraitIconByName.set(normKey(t.name), icon);
}
// Set 10 icons still present as raw files on CDragon
for (const n of ['classical', 'jazz', 'pentakill']) {
  cdTraitIconByName.set(n, `${CDRAGON_GAME}assets/ux/traiticons/trait_icon_10_${n}.png`);
}
const cdItemIconByName = new Map();
const augBaseName = (n) => String(n || '').replace(/\s*(\+\+?|\b(I{1,3}|IV)\b)\s*$/, '').trim();
const cdAugIconByName = new Map();
for (const it of cdEn.items) {
  const icon = toCdragonPng(it.icon);
  if (!it.name || !icon) continue;
  (it.isAugment || /Augment/i.test(it.apiName) ? cdAugIconByName : cdItemIconByName).set(normKey(it.name), icon);
  // Augments also keyed without tier suffix ("Celestial Blessing II" -> "Celestial Blessing"), first seen wins
  if (it.isAugment || /Augment/i.test(it.apiName)) {
    const base = normKey(augBaseName(it.name));
    if (!cdAugIconByName.has(base)) cdAugIconByName.set(base, icon);
  }
}
const set18ItemByName = new Map(set18.items.map((i) => [normKey(i.nameEn), i]));
// same internal key, renamed item (e.g. DA_CrownguardRadiant: Radiant -> Prismatic Crownguard)
const set18ItemByApi = new Map(set18.items.map((i) => [i.apiName, i]));

// ---------------------------------------------------------------------------
// The legacy spell reference is for ability icons.
const ddFullByName = new Map(
  Object.values(readJson(path.join(CD, 'ddragon-championFull.json')).data).map((c) => [normKey(c.name), c])
);
const wikiAbilityIconByUnit = new Map();
{
  const wikiLua = path.join(ROOT, '.cache/set19-wiki/TFTUnitData.lua');
  if (fs.existsSync(wikiLua)) {
    const parts = fs.readFileSync(wikiLua, 'utf-8').split(/\n {2}\["([^"]+)"\] = \{/);
    for (let i = 1; i < parts.length; i += 2) {
      const m = parts[i + 1].match(/\n {6}\[19\] = \{([\s\S]*?)\n {6}\},/);
      const abilityIcon = m && (m[1].match(/\["abilityicon"\] = "([^"]+)"/) || [])[1];
      if (abilityIcon) wikiAbilityIconByUnit.set(parts[i], abilityIcon);
    }
  }
}
// Wiki unit key for a dataset unit (the wiki splits Akali into "Akali" (K/DA) and "Akali True Damage")
const wikiUnitName = (apiKey, nameEn) => (/TrueDamage/.test(apiKey) ? `${nameEn} True Damage` : nameEn);

/** Fallback ability icon: only when the TFT ability shares its exact name with a LoL spell/passive. */
function ddragonAbilityIcon(nameEn, abilityName) {
  const champ = ddFullByName.get(normKey(nameEn));
  if (!champ || !abilityName) return '';
  const target = normKey(abilityName);
  const spell = champ.spells.find((s) => normKey(s.name) === target);
  if (spell) return `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img/spell/${spell.image.full}`;
  if (normKey(champ.passive.name) === target) {
    return `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/img/passive/${champ.passive.image.full}`;
  }
  return '';
}

/** Ability icon (official Riot art hosted on the LoL Wiki), mirrored once into public/. */
async function abilityIconFor(apiKey, nameEn) {
  const file = wikiAbilityIconByUnit.get(wikiUnitName(apiKey, nameEn));
  if (!file) return '';
  const slug = file.toLowerCase().replace(/\.png$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const rel = `/tft/set19/abilities/${slug}.png`;
  const abs = path.join(ROOT, 'public', rel);
  if (!fs.existsSync(abs)) {
    const res = await fetch(`https://wiki.leagueoflegends.com/en-us/Special:FilePath/${encodeURIComponent(file)}`, {
      headers: { 'User-Agent': 'metatft-local-validator/0.1' },
    });
    const buf = res.ok ? Buffer.from(await res.arrayBuffer()) : null;
    if (!buf || buf.subarray(0, 4).toString('hex') !== '89504e47') return '';
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, buf);
  }
  return rel;
}
// ---------------------------------------------------------------------------
// Traits
// ---------------------------------------------------------------------------
const BLITZ_STYLE_TO_PROJECT = { 1: 1, 2: 3, 3: 4, 4: 5, 5: 6 }; // bronze/silver/unique/gold/prismatic
// Breakpoints the Riot overview omits but two independent sources confirm (Blitz PBE data +
// League of Legends Wiki Module:TFTTraitData, checked 2026-11-27 via `npm run validate-set19`).
// Riot's Overview article stops early on these; the PBE source carries the extra top tier
const EXTRA_BREAKPOINTS = { 'Ionic Spark': [10], 'K/DA': [21] };
const isOverride = (k) => /HeroAugment_?Override/i.test(k);
const liveUnitKeys = Object.keys(unitsVi).filter((k) => !isOverride(k));
const traitMembers = new Map();
for (const k of liveUnitKeys) for (const t of [...unitsVi[k].origin, ...unitsVi[k].class]) {
  traitMembers.set(t, (traitMembers.get(t) || 0) + 1);
}

const PRISMATIC_TIER_NOTE = [' (mốc Kim Cương: chỉ mở qua Nhiệm Vụ Kim Cương)', ' (Prismatic tier: unlocked only by its Prismatic Quest)'];
const traits = [];
const traitNameVi = new Map();
const traitNameEn = new Map();
const traitIconSources = { cdragon: 0, placeholder: 0 };
const riotMismatches = [];
for (const [key, tVi] of Object.entries(traitsVi)) {
  if (!traitMembers.get(key)) continue; // e.g. Mystical Instrument / Seraphine stage traits
  const tEn = traitsEn[key] || tVi;
  const riotE = riotEn.get(normKey(tEn.name));
  const riotV = riotVi.get(normKey(tEn.name)) || riotVi.get(normKey(tVi.name));

  // Breakpoints: Riot official list wins; Blitz bonuses give style + effect text
  const seen = new Set();
  let bonuses = (tVi.bonuses || []).filter((b) => {
    if (seen.has(b.needed)) return false;
    seen.add(b.needed);
    return true;
  });
  if (riotE?.breakpoints?.length) {
    const blitzNeeded = bonuses.map((b) => b.needed).join('|');
    if (blitzNeeded !== riotE.breakpoints.join('|')) riotMismatches.push(`${tEn.name}: riot ${riotE.breakpoints.join('|')} vs blitz ${blitzNeeded}`);
    const wanted = [...riotE.breakpoints, ...(EXTRA_BREAKPOINTS[tEn.name] || [])].sort((a, b) => a - b);
    bonuses = wanted.map((n) => bonuses.find((b) => b.needed === n) || { needed: n, style: 1, effect: '' });
  }
  const effects = bonuses.map((b, i) => ({
    minUnits: b.needed,
    maxUnits: bonuses[i + 1] ? bonuses[i + 1].needed - 1 : 25000,
    style: BLITZ_STYLE_TO_PROJECT[b.style] ?? 1,
    // Riot: a band's Prismatic tier comes only from its Prismatic Quest
    ...(BLITZ_STYLE_TO_PROJECT[b.style] === 6 ? { questOnly: true } : {}),
  }));
  const bonusLines = (lang) =>
    bonuses
      .map((b) => {
        const src = (lang === 'en' ? tEn : tVi).bonuses?.find((x) => x.needed === b.needed);
        const txt = cleanText(src?.effect || '', lang);
        // Riot: the Prismatic tier of a band is granted only by its Prismatic Quest, not by unit count
        const isPrismatic = BLITZ_STYLE_TO_PROJECT[b.style] === 6;
        return txt ? `(${b.needed}) ${txt}${isPrismatic ? PRISMATIC_TIER_NOTE[lang === 'en' ? 1 : 0] : ''}` : '';
      })
      .filter(Boolean)
      .join('\n');
  const descVi = viLines([cleanText(riotV?.desc || tVi.description), bonusLines('vi')].filter(Boolean).join('\n\n'));
  const descEn = [cleanText(riotE?.desc || tEn.description, 'en'), bonusLines('en')].filter(Boolean).join('\n\n');

  // 1) Official Riot trait icon (SVG) mirrored from the League of Legends Wiki into public/
  const slug = tEn.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const localSvg = `/tft/set19/traits/${slug}.svg`;
  let icon;
  if (fs.existsSync(path.join(ROOT, 'public', localSvg))) {
    icon = localSvg;
    traitIconSources.wiki = (traitIconSources.wiki || 0) + 1;
  } else if ((icon = cdTraitIconByName.get(normKey(tEn.name)))) traitIconSources.cdragon++;
  else {
    icon = placeholderIcon(tEn.name, tVi.type === 'origin' ? '#d4a853' : '#94a3b8');
    traitIconSources.placeholder++;
  }
  traits.push({ apiName: key, name: tVi.name, nameEn: tEn.name, desc: descVi, descEn, icon, effects, kind: tVi.type === 'class' ? 'class' : 'origin' });
  traitNameVi.set(key, tVi.name);
  traitNameEn.set(key, tEn.name);
}

// ---------------------------------------------------------------------------
// Items (canonicalize to Set 18 TFT_Item_* ids where the item carries over)
// ---------------------------------------------------------------------------
// Names Riot's 19.1 notes use where the PBE source still had a placeholder name
const ITEM_NAME_OVERRIDES = {
  DA_CrownguardRadiant: { vi: 'Vương Miện Hoàng Gia Ánh Sáng', en: 'Radiant Crownguard' },
};
const BOARD_MISC_ITEMS = new Set(['DA_Heavenscale19_DangerousItem', 'DA_Heavenscale19_HeavenlyPrayer', 'DA_Bard19_UniqueItem']);
const KIND_TO_CATEGORY = { basic: 'component', normal: 'craftable', radiant: 'radiant', artifact: 'artifact', support: 'artifact', emblem: 'emblem', spatula: 'craftable' };
const itemAliases = {};
const canonicalItemId = (blitzKey) => itemAliases[blitzKey] || blitzKey;

const items = [];
const itemIconSources = { set18: 0, cdragon: 0, placeholder: 0 };
for (const [key, iVi] of Object.entries(itemsVi)) {
  // Unique items that sit on seeded comp boards (Gu Feng Scrolls, Bard's Horn) are kept so boards show them
  const category = KIND_TO_CATEGORY[iVi.kind] || (BOARD_MISC_ITEMS.has(key) ? 'artifact' : undefined);
  if (!category) continue; // consumables / quest items / other misc
  const iEn = itemsEn[key] || iVi;
  const prev = set18ItemByName.get(normKey(iEn.name)) || set18ItemByApi.get(key);
  const apiName = prev?.apiName?.startsWith('TFT_Item_') ? prev.apiName : key;
  if (apiName !== key) itemAliases[key] = apiName;
  // Official Riot item icon mirrored from the League of Legends Wiki (Set 19 emblems)
  const itemSlug = iEn.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const localPng = `/tft/set19/items/${itemSlug}.png`;
  let icon = prev?.icon;
  if (icon) itemIconSources.set18++;
  else if (fs.existsSync(path.join(ROOT, 'public', localPng))) {
    icon = localPng;
    itemIconSources.wiki = (itemIconSources.wiki || 0) + 1;
  } else if ((icon = cdItemIconByName.get(normKey(iEn.name)))) itemIconSources.cdragon++;
  else {
    icon = placeholderIcon(iEn.name, category === 'emblem' ? '#d4a853' : '#94a3b8');
    itemIconSources.placeholder++;
  }
  items.push({
    apiName,
    name: ITEM_NAME_OVERRIDES[key]?.vi ?? iVi.name,
    nameEn: ITEM_NAME_OVERRIDES[key]?.en ?? iEn.name,
    desc: cleanText(iVi.description),
    descEn: cleanText(iEn.description, 'en'),
    icon,
    category: category === 'craftable' && (iVi.buildsFrom || []).length !== 2 ? 'artifact' : category,
    composition: [], // filled after aliases are known
    _buildsFrom: iVi.buildsFrom || [],
    ...(iVi.trait && traitNameVi.has(iVi.trait)
      ? { emblemTraitName: traitNameVi.get(iVi.trait), emblemTraitNameEn: traitNameEn.get(iVi.trait) }
      : {}),
    effects: {},
    avgPlace: BASELINE.avgPlace,
    winRate: BASELINE.winRate,
    pickRate: BASELINE.pickRate,
    tier: BASELINE.tier,
  });
}
for (const it of items) {
  it.composition = it._buildsFrom.map(canonicalItemId);
  delete it._buildsFrom;
}

// ---------------------------------------------------------------------------
// Champions
// ---------------------------------------------------------------------------
function mapRole(roleKey) {
  const r = String(roleKey || '');
  if (/Tank/.test(r)) return 'Tank';
  if (/AttackMarksman|Specialist_Ammo|AttackCaster/.test(r)) return 'ADCarry';
  if (/AttackFighter|AttackAssassin|AttackSpecialist/.test(r)) return 'ADFighter';
  if (/MagicFighter|MagicAssassin/.test(r)) return 'APFighter';
  return 'APCaster';
}
const champions = [];
const abilityIconByKey = new Map();
// Units with a TFT-client ability icon (set19-cdragon-icons.json) skip the LoL Wiki mirror entirely
const cdragonAbilityKeys = new Set(Object.keys(readSet19IconManifest(ROOT)?.entries?.abilities ?? {}));
for (const key of liveUnitKeys) {
  if (cdragonAbilityKeys.has(key)) continue;
  const u = unitsVi[key];
  const abilityIcon = await abilityIconFor(key, (unitsEn[key] || u).name);
  if (abilityIcon) abilityIconByKey.set(key, abilityIcon);
}
for (const key of liveUnitKeys) {
  const uVi = unitsVi[key];
  const uEn = unitsEn[key] || uVi;
  const st = unitStats.get(key); // only the item suggestions are kept, never its numbers
  const traitKeys = [...uVi.origin, ...uVi.class].filter((t) => traitNameVi.has(t));
  const unlock = unlockVi[key];
  // Source rendered Health-scaled 2★/3★ numbers with 1★ Health; recompute them from the formulas
  const abilityFixes = starScaledFixes(uEn.ability, uVi.stats?.defense?.health);
  champions.push({
    apiName: key,
    name: uVi.name,
    nameEn: uEn.name,
    cost: uVi.cost,
    slots: key === 'DA_BaronNashor19' ? 2 : 1, // Riot: "Baron Nashor takes up two team slots"
    traits: traitKeys.map((t) => traitNameVi.get(t)),
    traitsEn: traitKeys.map((t) => traitNameEn.get(t)),
    role: mapRole(uVi.role),
    roleLabel: rolesVi[uVi.role]?.name || '',
    roleLabelEn: rolesEn[uVi.role]?.name || '',
    isSummon: false,
    teamPlannerCode: uVi.code, // unverified vs Riot Team Planner until official data
    tileIcon: '',
    squareIcon: '',
    splashIcon: '',
    stats: {
      armor: uVi.stats?.defense?.armor ?? 30,
      attackSpeed: uVi.stats?.offense?.attackSpeed ?? 0.7,
      critChance: 0.25,
      critMultiplier: 1.4,
      damage: uVi.stats?.offense?.damage ?? 40,
      hp: uVi.stats?.defense?.health ?? 600,
      initialMana: uVi.ability?.manaStart ?? 0,
      magicResist: uVi.stats?.defense?.magicResist ?? 30,
      mana: uVi.ability?.manaCost ?? 0,
      range: uVi.stats?.offense?.range ?? 1,
    },
    ability: {
      name: uVi.ability?.name || '',
      desc: applyStarScaledFixes(VI_OVERRIDES.abilities[key] ?? cleanText(uVi.ability?.description), abilityFixes),
      nameEn: uEn.ability?.name || '',
      descEn: applyStarScaledFixes(cleanText(uEn.ability?.description, 'en'), abilityFixes),
      icon: abilityIconByKey.get(key) || ddragonAbilityIcon(uEn.name, uEn.ability?.name),
    },
    ...BASELINE,
    recommendedItems: (st?.top_items || [])
      .map(canonicalItemId)
      .filter((id) => items.some((i) => i.apiName === id && i.category !== 'component' && i.category !== 'emblem'))
      .slice(0, 3),
    ...(unlock
      ? {
          unlockCondition: UNLOCK_OVERRIDES[key]?.vi ?? tidyUnlockVi(cleanText(unlock.description)),
          unlockConditionEn: UNLOCK_OVERRIDES[key]?.en ?? cleanText(unlockEn[key]?.description, 'en'),
        }
      : {}),
  });
}

// ---------------------------------------------------------------------------
// Augments
// ---------------------------------------------------------------------------
// Category + stages come from the source's own augment tags (Augment.Category.*, Augment.RoundVariant.*);
// keyword guessing is only the fallback for augments without a category tag.
const ROUND_TO_STAGE = { Early: '2-1', Mid: '3-2', Late: '4-2' };
function classifyAugment(nameEn, descEn, traitKey, tags = []) {
  const has = (t) => tags.includes(`Augment.${t}`);
  const stages = Object.entries(ROUND_TO_STAGE).filter(([r]) => has(`RoundVariant.${r}`)).map(([, st]) => st);
  const t = `${nameEn} ${descEn}`.toLowerCase();
  let cat;
  if (traitKey || has('Category.Trait') || has('Category.GrantsEmblem')) cat = ['Tộc/Hệ', 'Traits'];
  else if (has('Category.Economic') || has('Property.GrantsXP') || has('Category.Reroll')) cat = ['Kinh tế', 'Economy'];
  else if (has('Category.GrantsItems') || has('Property.GrantsArtifactAnvil')) cat = ['Trang bị', 'Items'];
  else if (/emblem|circlet|crown|prismatic tour/.test(t)) cat = ['Tộc/Hệ', 'Traits'];
  else if (/gold|xp|interest|reroll|level up|shop/.test(t)) cat = ['Kinh tế', 'Economy'];
  else if (/item|component|artifact|anvil|radiant|spatula/.test(t)) cat = ['Trang bị', 'Items'];
  else cat = ['Giao tranh', 'Combat'];
  return { category: cat[0], categoryEn: cat[1], stages };
}
/** Not offered in standard ranked games: hidden upgrade states and other-mode-only augments. */
const isOutOfCatalog = (tags = []) =>
  tags.includes('Augment.ExcludeFromCatalog') || tags.includes('Augment.Mode.ExcludeStandard');
/** Drop the trailing tournament credit some augments carry ("\n\nSpace Gods Tactician's Crown, 2026"). */
const stripEventCredit = (s) => s.replace(/\s*\n+[^\n]*,\s*20\d\d\s*$/, '');
let augSkipped = 0;
const augments = [];
const augIconSources = { cdragon: 0, placeholder: 0 };
for (const [tierKey, level] of [['tier1', 1], ['tier2', 2], ['tier3', 3]]) {
  for (const [key, aVi] of Object.entries(augVi[tierKey] || {})) {
    const aEn = augEn[tierKey]?.[key] || aVi;
    if (isOutOfCatalog(aEn.tags || aVi.tags)) { augSkipped++; continue; }
    let icon = cdAugIconByName.get(normKey(aEn.name)) || cdAugIconByName.get(normKey(augBaseName(aEn.name)));
    if (icon) augIconSources.cdragon++;
    else {
      // No official art yet: a neutral "?" tile, never a borrowed trait crest (owner decision 29/11).
      // Every standard augment is listed, icon or not (owner decision 30/11, replaces "hide until art" of 27/11)
      icon = '/tft/augment-unknown.svg';
      augIconSources.pendingIcon = (augIconSources.pendingIcon || 0) + 1;
    }
    augments.push({
      apiName: key,
      name: aVi.name,
      nameEn: aEn.name,
      desc: stripEventCredit(cleanText(aVi.description)),
      descEn: stripEventCredit(cleanText(aEn.description, 'en')),
      icon,
      ...(icon === '/tft/augment-unknown.svg' ? { iconPending: true } : {}),
      tierLevel: level,
      tierRank: BASELINE.tier,
      ...classifyAugment(aEn.name, cleanText(aEn.description, 'en'), aVi.trait, aEn.tags || aVi.tags),
      avgPlace: BASELINE.avgPlace,
      top4Rate: BASELINE.top4Rate,
      winRate: BASELINE.winRate,
      pickRate: BASELINE.pickRate,
    });
  }
}

// ---------------------------------------------------------------------------
// Wisps -> Baron's Mystical Instruments (dedupe by name, base variant)
// ---------------------------------------------------------------------------
// Baron's Mystical Instruments have no official icon anywhere yet -> hidden for now (wisps: []).
// Flip SHOW_ICONLESS_WISPS once icons exist.
const SHOW_ICONLESS_WISPS = false;
const wisps = [];
for (const [key, wVi] of Object.entries(SHOW_ICONLESS_WISPS ? wispsVi : {})) {
  if (/3Star5Cost/.test(key) || wisps.some((w) => w.name === wVi.name)) continue;
  const wEn = wispsEn[key] || wVi;
  wisps.push({
    apiName: key,
    name: wVi.name,
    nameEn: wEn.name,
    cost: 0,
    desc: cleanText(wVi.description),
    descEn: cleanText(wEn.description, 'en'),
    icon: placeholderIcon(wEn.name, '#c084fc'),
    category: 'summon',
    tier: 'B',
  });
}

// ---------------------------------------------------------------------------
// Dataset
// ---------------------------------------------------------------------------
const dataset = {
  setNumber: 19,
  setName: 'Mùa 19: Nhạc Hội Muôn Màu',
  setNameEn: 'Set 19: Prismatic Tour',
  patchLabel: 'Bản 19.2 • Mùa 19',
  patchLabelEn: 'Patch 19.2 • Set 19',
  ddragonVersion: DDRAGON_VERSION,
  provisional: true,
  dataSources: [
    'Riot: TFT Set 19 Prismatic Tour Overview (vi-vn, en-us)',
    'Blitz PBE 16.24 static data (temporary fill: costs, classes, abilities, items, augments)',
    'CommunityDragon / Riot Data Dragon (images)',
    'League of Legends Wiki (CC BY-SA 3.0): Set 19 trait icons, cross-check',
  ],
  luxForms: [],
  luxFormsEn: [],
  generatedAt: new Date().toISOString(),
  itemAliases,
  champions,
  traits,
  items,
  augments,
  wisps,
  portals: [],
  regalia: set18.regalia,
  tacticians: set18.tacticians,
  arenas: set18.arenas,
  queues: set18.queues,
};

// ---------------------------------------------------------------------------
// Meta comps from PBE analyzed comps
// ---------------------------------------------------------------------------
const champByKey = new Map(champions.map((c) => [c.apiName, c]));
const TIER_LETTER = { 1: 'S', 2: 'A', 3: 'B', 4: 'C', 5: 'D' };
/**
 * Difficulty from the comp itself (not a stat): emblem needed or a Fast 9 into 5-cost carries = hard,
 * a reroll whose carries cost 3 or less = easy, everything else medium. Same rule as the data patch of 2026-11-29.
 */
function compDifficulty(c, carries, tag) {
  const playstyle = PLAYSTYLE[tag] || 'Standard';
  const top = Math.max(1, ...carries.map((k) => champByKey.get(k)?.cost ?? 1));
  const emblem = /emblem/i.test(c.api_name);
  if (emblem || (playstyle === 'Fast 9' && top >= 5)) return 'Khó';
  if (playstyle.startsWith('Slow Roll') && top <= 3) return 'Dễ';
  return 'Trung bình';
}

const PLAYSTYLE = { fast_8: 'Fast 8', fast_9: 'Fast 9', fast_10: 'Fast 9', roll_5: 'Slow Roll 5', roll_6: 'Slow Roll 6', roll_7: 'Slow Roll 7', standard: 'Standard' };
const nameOf = (k, lang) => {
  const c = champByKey.get(k);
  if (c) return lang === 'en' ? c.nameEn : c.name;
  return (lang === 'en' ? traitNameEn : traitNameVi).get(k) || k;
};
function compName(apiName, lang) {
  return apiName
    .split(',')
    .filter((p) => !p.startsWith('tag:'))
    .map((p) => nameOf(p.split(':')[1], lang))
    .join(' ');
}
function stageGuide(strategy, lang) {
  const ls = strategy?.level_stage || {};
  const parts = Object.entries(ls)
    .filter(([lvl]) => Number(lvl) >= 4)
    .map(([lvl, st]) => `${lang === 'en' ? 'Lv' : 'Cấp'} ${lvl} @ ${String(st).replace('.', '-')}`);
  return parts.length ? (lang === 'en' ? `Leveling: ${parts.join(', ')}` : `Lên cấp: ${parts.join(', ')}`) : '';
}
const metaComps = [];
const coachingEn = {}; // consumed as COMP_COACHING_EN in src/data/metaComps.ts
const usedCompIds = new Map(); // PBE data can contain two comps with the same slug
for (const c of [...comps].sort((a, b) => a.stats.avg_placement - b.stats.avg_placement)) {
  const dup = (usedCompIds.get(c.slug) || 0) + 1;
  usedCompIds.set(c.slug, dup);
  const compId = dup > 1 ? `s19-${c.slug}-${dup}` : `s19-${c.slug}`;
  const pos = new Map((c.units_positions || []).map((p) => [p.unit_api_name, p.board_position]));
  const taken = new Set();
  const units = [];
  for (const u of c.units || []) {
    if (!champByKey.has(u.name)) continue;
    let p = pos.get(u.name);
    if (p == null || taken.has(p)) {
      p = [...Array(28).keys()].reverse().find((x) => !taken.has(x));
    }
    taken.add(p);
    units.push({
      champId: u.name,
      row: Math.floor(p / 7),
      col: p % 7,
      stars: Math.max(1, Math.min(3, Math.round(u.star_level || 2))),
      items: (u.items || []).map(canonicalItemId).slice(0, 3),
    });
  }
  const tag = (c.tags || [])[0] || 'standard';
  const carries = (c.carry_units || []).filter((k) => champByKey.has(k));
  const winCond = (c.win_conditions || [])
    .filter((w) => w.type === 'unit' && champByKey.has(w.name))
    .slice(0, 2);
  const traitsOfComp = c.api_name.split(',').filter((p) => p.startsWith('trait:')).map((p) => p.split(':')[1]);
  metaComps.push({
    id: compId,
    name: compName(c.api_name, 'vi'),
    nameEn: compName(c.api_name, 'en'),
    subtitle: `Chủ lực: ${carries.map((k) => nameOf(k, 'vi')).join(', ')}`,
    subtitleEn: `Carries: ${carries.map((k) => nameOf(k, 'en')).join(', ')}`,
    tier: TIER_LETTER[c.stats.tier] || 'B',
    playstyle: PLAYSTYLE[tag] || 'Standard',
    difficulty: compDifficulty(c, carries, tag),
    // Unobserved guide: no placement numbers, no contested rating (it came from a pick rate)
    avgPlace: BASELINE.avgPlace,
    top4Rate: BASELINE.top4Rate,
    winRate: BASELINE.winRate,
    pickRate: BASELINE.pickRate,
    units,
    earlyUnits: (c.variations?.early?.[0]?.units || []).map((u) => u.name).filter((k) => champByKey.has(k)),
    carouselPriority: (c.carousel_priority || []).map(canonicalItemId),
    bestAugments: (c.augments || []).filter((a) => augments.some((x) => x.apiName === a)),
    whenToPlay: winCond.map((w) => `${nameOf(w.name, 'vi')} ${w.unit_star_level}★`),
    guide: [stageGuide(c.strategy, 'vi'), `Ưu tiên đồ: ${(c.carousel_priority || []).map((i) => items.find((x) => x.apiName === canonicalItemId(i))?.name || i).join(', ')}`].filter(Boolean),
    tags: [...traitsOfComp.map((t) => nameOf(t, 'vi')), PLAYSTYLE[tag] || 'Standard'],
    gamesSampled: 0,
    lowSample: true,
  });
  coachingEn[compId] = {
    tags: [...traitsOfComp.map((t) => nameOf(t, 'en')), PLAYSTYLE[tag] || 'Standard'],
    whenToPlay: winCond.map((w) => `${nameOf(w.name, 'en')} ${w.unit_star_level}★`),
    guide: [
      stageGuide(c.strategy, 'en'),
      `Item priority: ${(c.carousel_priority || []).map((i) => items.find((x) => x.apiName === canonicalItemId(i))?.nameEn || i).join(', ')}`,
    ].filter(Boolean),
  };
}

// Unlock-only openers/signals out, leveling guides long enough for the board (see set19-comp-sanity.mjs)
for (let i = 0; i < metaComps.length; i++) {
  const r = sanitizeSet19Comp(metaComps[i], champByKey, coachingEn[metaComps[i].id]);
  metaComps[i] = r.comp;
  if (r.coachingEn) coachingEn[metaComps[i].id] = r.coachingEn;
}

// Reviewed icons from Riot's TFT client (CommunityDragon), see scripts/sync-set19-cdragon-icons.mjs
const cdragonIconCounts = applySet19CdragonIcons(dataset, readSet19IconManifest(ROOT));
console.log(`  CDragon TFT icons applied: ${JSON.stringify(cdragonIconCounts)}`);
// Riot Data Dragon wins over the PBE snapshot where they disagree, see scripts/fix-set19-from-riot.mjs.
// PBE augment codes Riot ships under another code are renamed first, so they get Riot's text instead of being dropped.
const riotCorrections = readSet19RiotCorrections(ROOT);
const aliasCounts = { ...applySet19AugmentAliases(dataset, riotCorrections), ...addSet19Augments(dataset, readSet19TextCorrections(ROOT)) };
const riotCounts = applySet19RiotCorrections(dataset, riotCorrections);
console.log(`  Riot Data Dragon corrections applied: ${JSON.stringify({ ...aliasCounts, ...riotCounts })}`);
// Riot's recommended items per role, as the game shows them (scripts/sync-riot-role-items.mjs)
const roleItemCounts = applySet19RoleItems(dataset, readRiotRoleItems(ROOT));
console.log(`  Riot role item lists applied: ${JSON.stringify(roleItemCounts)}`);
// Reviewed text corrections: 19.1 mid-patch balance changes and "?" placeholders (scripts/data/set19-*.json)
const textCounts = applySet19TextCorrections(dataset, readSet19TextCorrections(ROOT));
console.log(`  Mid-patch and placeholder corrections applied: ${JSON.stringify(textCounts)}`);
fs.writeFileSync(OUT_DATASET, JSON.stringify(dataset, null, 2));
fs.writeFileSync(OUT_COMPS, JSON.stringify(metaComps, null, 2));
fs.writeFileSync(OUT_COMPS.replace('.json', '-coaching-en.json'), JSON.stringify(coachingEn, null, 2));

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
console.log(`Set 19 provisional dataset -> ${path.relative(ROOT, OUT_DATASET)}`);
console.log('  champions ' + champions.length + ' (art comes from the shared registry)');
console.log(`  ability icons (wiki): ${abilityIconByKey.size}`);
console.log(`  traits ${traits.length} (icons: ${JSON.stringify(traitIconSources)})`);
console.log(`  items ${items.length} (icons: ${JSON.stringify(itemIconSources)}), aliases ${Object.keys(itemAliases).length}`);
console.log(`  augments ${augments.length} (icons: ${JSON.stringify(augIconSources)}), skipped ${augSkipped} non-standard`);
console.log(`  wisps ${wisps.length}, unlockable champs ${champions.filter((c) => c.unlockCondition).length}`);
console.log(`  meta comps ${metaComps.length} -> ${path.relative(ROOT, OUT_COMPS)}`);
console.log(`  Riot vs Blitz breakpoint mismatches (Riot used): ${riotMismatches.length ? '\n    ' + riotMismatches.join('\n    ') : 'none'}`);
const riotTraitsUnmatched = [...riotEn.keys()].filter((k) => !traits.some((t) => normKey(t.nameEn) === k));
console.log(`  Riot traits not matched to data: ${riotTraitsUnmatched.join(', ') || 'none'}`);
