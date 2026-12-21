#!/usr/bin/env node
/**
 * Builds src/data/tft-cosmetics.json: every tactician and arena in Riot's data, newest first, for the database page's
 * "Vũ trụ ĐTCL" tab (loaded with import() only when that tab opens).
 *
 *   node scripts/build-tft-cosmetics.mjs        (~1 min, re-run when a new set or patch ships)
 *
 * Two Riot sources, merged by item id (owner 21/12/2026: "data cũ qá", "số liệu ít z", "kiếm các sân chưa có bỏ vào"):
 *  - CommunityDragon's copy of the client game data (companions.json, tftmapskins.json, tftdamageskins.json): kind
 *    (Little Legend / Chibi / Unbound), TFT rarity, description, arena series; booms (Chưởng Lực) come only from here.
 *  - Data Dragon (Riot's CDN, tft-tactician.json, tft-arena.json): the pictures — square splash art, real even for the
 *    newest items where the client data only has an "FPO" placeholder (13 of the 16.23 items) — and a few items the
 *    client data lacks (DJ Yasuo Chibi, arena 1041 Ban Nhạc Jazz Ngẫu Hứng). Those come with no rarity or description.
 *
 * Release month: the first CommunityDragon patch folder (13.1 … latest) with the item, dated by the folder; items only
 * in Data Dragon: the first Data Dragon version with them. Not the item id: ids are species × 1000 + variant, so a new
 * skin of an old species (Pengu Lisa, 6073) sorted as ancient. Items already in 13.1 (Jan 2023) are "before 2023".
 * IsWIP is ignored: Riot sets it on long-sold items (Jinx Chibi), filtering on it dropped 452 real tacticians.
 * A Little Legend's three star levels are three items with one name: merged, with each level's picture.
 *
 * Other site languages: src/data/cosmetics-i18n/{locale}.json, Riot's own names and descriptions per item
 * (CommunityDragon per-locale client data, Data Dragon for the items only it has), loaded by the page for that
 * locale only, so /universe reads in ko, ja, zh-tw, th, id, pt-br and es like the rest of those pages.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const CD = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global';
const DD = 'https://ddragon.leagueoflegends.com';
const OUT = path.resolve('src/data/tft-cosmetics.json');
/** Placeholder art only shows up on the newest items: check that many of each */
const CHECK_NEWEST = 150;
const FIRST_PATCH = '13.1';

const getJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};
const cdIcon = (p) => (p ? `${CD}/default/${p.replace('/lol-game-data/assets/', '').toLowerCase()}` : '');

const KIND = { kLittleLegend: 'legend', kChibi: 'chibi', kStyle2: 'breakout' };
const RARITY = { kStandard: 'standard', kLegendary: 'legendary', kMythic: 'mythic', kPrestige: 'prestige' };
/** Items only in Data Dragon carry no kind: the Vietnamese name says it */
const kindFromName = (name) => (/Tí Nị/.test(name) ? 'chibi' : /Đột Phá/.test(name) ? 'breakout' : 'legend');

/** Riot leaves some series names as raw keys ("tft_mapskins_group_name_set19"). */
const seriesName = (name, lang) => {
  const m = /^tft_mapskins_group_name_set(\d+)$/i.exec(name || '');
  if (m) return lang === 'vi' ? `Mùa ${m[1]}` : `Set ${m[1]}`;
  return name || '';
};

/* ---------- sources ---------- */

const [compVi, compEn, mapVi, mapEn, boomVi, boomEn, ddVersions, cdListing] = await Promise.all([
  getJson(`${CD}/vi_vn/v1/companions.json`),
  getJson(`${CD}/default/v1/companions.json`),
  getJson(`${CD}/vi_vn/v1/tftmapskins.json`),
  getJson(`${CD}/default/v1/tftmapskins.json`),
  getJson(`${CD}/vi_vn/v1/tftdamageskins.json`),
  getJson(`${CD}/default/v1/tftdamageskins.json`),
  getJson(`${DD}/api/versions.json`),
  getJson('https://raw.communitydragon.org/json/'),
]);
const ddVer = ddVersions[0];
const ddData = (lang, file) => getJson(`${DD}/cdn/${ddVer}/data/${lang}/${file}.json`).then((j) => Object.values(j.data));
const [ddTactVi, ddTactEn, ddArenaVi, ddArenaEn] = await Promise.all([
  ddData('vi_VN', 'tft-tactician'),
  ddData('en_US', 'tft-tactician'),
  ddData('vi_VN', 'tft-arena'),
  ddData('en_US', 'tft-arena'),
]);
const byId = (list) => new Map(list.filter((e) => /^\d+$/.test(e.id)).map((e) => [Number(e.id), e]));
const dd = {
  companions: { vi: byId(ddTactVi), en: byId(ddTactEn), img: 'tft-tactician' },
  mapskins: { vi: byId(ddArenaVi), en: byId(ddArenaEn), img: 'tft-arena' },
};
const ddIcon = (kind, id) => {
  const e = dd[kind].vi.get(id);
  return e ? `${DD}/cdn/${ddVer}/img/${dd[kind].img}/${e.image.full}` : '';
};

/* ---------- release month ---------- */

const num = (n) => n.split('.').map(Number);
/** CommunityDragon patch folder → its month ("16.23" → "2026-11") */
const folderMonth = (name) => {
  const dir = cdListing.find((x) => x.name === name);
  return dir ? new Date(dir.mtime).toISOString().slice(0, 7) : '';
};

/** itemId → { since: 'YYYY-MM', before } from CommunityDragon patch folders */
async function firstSeen() {
  const patches = cdListing
    .filter((x) => /^\d+\.\d+$/.test(x.name) && num(x.name)[0] >= 13)
    .sort((a, b) => num(a.name)[0] - num(b.name)[0] || num(a.name)[1] - num(b.name)[1]);
  const seen = { companions: new Map(), mapskins: new Map(), booms: new Map() };
  for (const p of patches) {
    const month = folderMonth(p.name);
    for (const [kind, file] of [['companions', 'companions.json'], ['mapskins', 'tftmapskins.json'], ['booms', 'tftdamageskins.json']]) {
      const res = await fetch(`https://raw.communitydragon.org/${p.name}/plugins/rcp-be-lol-game-data/global/default/v1/${file}`).catch(() => null);
      if (!res?.ok) continue; // a few early folders lack the file
      for (const e of await res.json()) {
        if (!seen[kind].has(e.itemId)) seen[kind].set(e.itemId, { since: month, before: p.name === FIRST_PATCH });
      }
    }
  }
  return seen;
}

/** Items only in Data Dragon: walk its versions back until the item is gone, dated by that patch's folder month. */
async function ddFirstSeen(kind, ids) {
  const out = new Map();
  let left = new Set(ids);
  let newer = ddVer;
  for (const ver of ddVersions.slice(1, 60)) {
    if (!left.size) break;
    const has = await getJson(`${DD}/cdn/${ver}/data/en_US/${dd[kind].img}.json`)
      .then((j) => new Set(Object.values(j.data).map((e) => Number(e.id))))
      .catch(() => new Set());
    for (const id of left) if (!has.has(id)) out.set(id, newer);
    left = new Set([...left].filter((id) => has.has(id)));
    newer = ver;
  }
  return new Map([...out].map(([id, ver]) => [id, { since: folderMonth(ver.split('.').slice(0, 2).join('.')), before: false }]));
}

const seen = await firstSeen();

/* ---------- placeholder art ---------- */

/** One picture behind several different files is a placeholder ("FPO" robot): no icon (the page says "no picture yet"). */
async function markPlaceholderArt(all) {
  const list = all.slice(0, CHECK_NEWEST);
  const hashes = [];
  for (let i = 0; i < list.length; i += 8) {
    hashes.push(
      ...(await Promise.all(
        list.slice(i, i + 8).map(async (e) => {
          const res = await fetch(e.icon).catch(() => null);
          return res?.ok ? createHash('sha1').update(Buffer.from(await res.arrayBuffer())).digest('hex') : null;
        })
      ))
    );
  }
  // Same bytes behind DIFFERENT files = placeholder; two items pointing at the same file share real art (the
  // booms Đoạt Mệnh and Ionic Spark Hiện Tượng Lạ Kỳ both use boom_chibi_yone.png)
  const urlsByHash = new Map();
  list.forEach((e, i) => hashes[i] && urlsByHash.set(hashes[i], new Set([...(urlsByHash.get(hashes[i]) ?? []), e.icon])));
  const noArt = new Set(list.filter((_, i) => !hashes[i] || urlsByHash.get(hashes[i]).size > 1));
  if (noArt.size) console.log(`placeholder / missing art (kept, no icon): ${[...noArt].map((e) => e.name).join(', ')}`);
  return all.map((e) => (noArt.has(e) ? { ...e, icon: '' } : e));
}

/* ---------- build ---------- */

const sinceOf = (s) => (s ? (s.before ? 'before-2023' : s.since) : '');
/** Newest month first ("before 2023" last), inside one month items with a picture first, then the higher id */
const monthKey = (e) => (e.since === 'before-2023' || !e.since ? '0000' : e.since);
const sortRelease = (list) =>
  [...list].sort((a, b) => monthKey(b).localeCompare(monthKey(a)) || Number(!!b.icon) - Number(!!a.icon) || b.id - a.id);

// Tacticians: one entry per name within a species (the star levels), the 1-star one, with every level's picture
const enComp = new Map(compEn.map((c) => [c.itemId, c]));
const groups = new Map();
for (const c of compVi.filter((c) => KIND[c.companionType] && RARITY[c.TFTRarity])) {
  const key = `${c.speciesId}|${c.name}`;
  groups.set(key, [...(groups.get(key) ?? []), c]);
}
let tacticians = [...groups.values()].map((g) => {
  const levels = [...g].sort((a, b) => a.level - b.level || a.itemId - b.itemId);
  const base = levels[0];
  const first = levels
    .map((c) => seen.companions.get(c.itemId))
    .filter(Boolean)
    .sort((a, b) => a.since.localeCompare(b.since))[0];
  const levelIcons = levels.length > 1 ? levels.map((c) => ddIcon('companions', c.itemId) || cdIcon(c.loadoutsIcon)) : null;
  return {
    id: base.itemId,
    name: base.name,
    nameEn: enComp.get(base.itemId)?.name || base.name,
    desc: base.description || '',
    descEn: enComp.get(base.itemId)?.description || '',
    kind: KIND[base.companionType],
    rarity: RARITY[base.TFTRarity],
    since: sinceOf(first),
    ...(levelIcons ? { stars: levelIcons.length, levelIcons } : {}),
    icon: ddIcon('companions', base.itemId) || cdIcon(base.loadoutsIcon),
  };
});
const cdCompIds = new Set(compVi.map((c) => c.itemId));
const ddOnlyTact = [...dd.companions.vi.keys()].filter((id) => !cdCompIds.has(id));
const ddTactSince = await ddFirstSeen('companions', ddOnlyTact);
for (const id of ddOnlyTact) {
  const vi = dd.companions.vi.get(id);
  tacticians.push({
    id,
    name: vi.name,
    nameEn: dd.companions.en.get(id)?.name || vi.name,
    desc: '',
    descEn: '',
    kind: kindFromName(vi.name),
    rarity: '',
    since: sinceOf(ddTactSince.get(id)),
    icon: ddIcon('companions', id),
  });
}
tacticians = sortRelease(await markPlaceholderArt(sortRelease(tacticians)));

// Arenas
const enMap = new Map(mapEn.map((m) => [m.itemId, m]));
let arenas = mapVi
  .filter((m) => RARITY[m.TFTRarity])
  .map((m) => ({
    id: m.itemId,
    name: m.name,
    nameEn: enMap.get(m.itemId)?.name || m.name,
    desc: m.description || '',
    descEn: enMap.get(m.itemId)?.description || '',
    series: seriesName(m.groupName, 'vi'),
    seriesEn: seriesName(enMap.get(m.itemId)?.groupName || m.groupName, 'en'),
    rarity: RARITY[m.TFTRarity],
    since: sinceOf(seen.mapskins.get(m.itemId)),
    icon: ddIcon('mapskins', m.itemId) || cdIcon(m.loadoutsIcon),
  }));
const cdMapIds = new Set(mapVi.map((m) => m.itemId));
const ddOnlyArena = [...dd.mapskins.vi.keys()].filter((id) => !cdMapIds.has(id) && !/test|baseline/i.test(dd.mapskins.vi.get(id).name));
const ddArenaSince = await ddFirstSeen('mapskins', ddOnlyArena);
for (const id of ddOnlyArena) {
  const vi = dd.mapskins.vi.get(id);
  arenas.push({
    id,
    name: vi.name,
    nameEn: dd.mapskins.en.get(id)?.name || vi.name,
    desc: '',
    descEn: '',
    series: '',
    seriesEn: '',
    rarity: '',
    since: sinceOf(ddArenaSince.get(id)),
    icon: ddIcon('mapskins', id),
  });
}
arenas = sortRelease(await markPlaceholderArt(sortRelease(arenas)));

// Booms: like tacticians, a boom's three levels are three items with one name (Vực Thẳm Hư Không 33001-33003)
const enBoom = new Map(boomEn.map((b) => [b.itemId, b]));
const boomGroups = new Map();
for (const b of boomVi.filter((b) => RARITY[b.TFTRarity] && b.loadoutsIcon)) {
  const key = `${Math.floor(b.itemId / 1000)}|${b.name}`;
  boomGroups.set(key, [...(boomGroups.get(key) ?? []), b]);
}
let booms = [...boomGroups.values()].map((g) => {
  const levels = [...g].sort((a, b) => a.level - b.level || a.itemId - b.itemId);
  const base = levels[0];
  const first = levels
    .map((b) => seen.booms.get(b.itemId))
    .filter(Boolean)
    .sort((a, b) => a.since.localeCompare(b.since))[0];
  return {
    id: base.itemId,
    name: base.name,
    nameEn: enBoom.get(base.itemId)?.name || base.name,
    desc: base.description || '',
    descEn: enBoom.get(base.itemId)?.description || '',
    rarity: RARITY[base.TFTRarity],
    since: sinceOf(first),
    ...(levels.length > 1 ? { stars: levels.length, levelIcons: levels.map((b) => cdIcon(b.loadoutsIcon)) } : {}),
    icon: cdIcon(base.loadoutsIcon),
  };
});
booms = sortRelease(await markPlaceholderArt(sortRelease(booms)));

/* ---------- other languages ---------- */

/** Site locale → CommunityDragon / Data Dragon locale (Spanish follows the Latin American client, as the set data does) */
const LOCALES = {
  ko: { cd: 'ko_kr', dd: 'ko_KR', set: (n) => `시즌 ${n}` },
  ja: { cd: 'ja_jp', dd: 'ja_JP', set: (n) => `セット${n}` },
  'zh-tw': { cd: 'zh_tw', dd: 'zh_TW', set: (n) => `第${n}季` },
  th: { cd: 'th_th', dd: 'th_TH', set: (n) => `เซ็ต ${n}` },
  id: { cd: 'id_id', dd: 'id_ID', set: (n) => `Set ${n}` },
  'pt-br': { cd: 'pt_br', dd: 'pt_BR', set: (n) => `Set ${n}` },
  es: { cd: 'es_mx', dd: 'es_MX', set: (n) => `Set ${n}` },
};
const I18N_DIR = path.resolve('src/data/cosmetics-i18n');
fs.mkdirSync(I18N_DIR, { recursive: true });
const ddTry = (loc, file) => getJson(`${DD}/cdn/${ddVer}/data/${loc}/${file}.json`).then((j) => byId(Object.values(j.data))).catch(() => new Map());
for (const [locale, cfg] of Object.entries(LOCALES)) {
  const [comp, map, boom, ddT, ddA] = await Promise.all([
    getJson(`${CD}/${cfg.cd}/v1/companions.json`),
    getJson(`${CD}/${cfg.cd}/v1/tftmapskins.json`),
    getJson(`${CD}/${cfg.cd}/v1/tftdamageskins.json`),
    ddTry(cfg.dd, 'tft-tactician'),
    ddTry(cfg.dd, 'tft-arena'),
  ]);
  const cdBy = (list) => new Map(list.map((e) => [e.itemId, e]));
  const [cdComp, cdMap, cdBoom] = [cdBy(comp), cdBy(map), cdBy(boom)];
  const series = (name) => {
    const m = /^tft_mapskins_group_name_set(\d+)$/i.exec(name || '');
    return m ? cfg.set(m[1]) : name || '';
  };
  /** id → [name, description(, series)]; items the locale has no name for keep the English one on the page */
  const pick = (list, cd, dd, withSeries) => {
    const out = {};
    for (const e of list) {
      const c = cd.get(e.id);
      const name = c?.name || dd?.get(e.id)?.name;
      if (!name) continue;
      const row = [name, c?.description || ''];
      if (withSeries) row.push(series(c?.groupName));
      out[e.id] = row;
    }
    return out;
  };
  const data = { t: pick(tacticians, cdComp, ddT, false), a: pick(arenas, cdMap, ddA, true), b: pick(booms, cdBoom, null, false) };
  fs.writeFileSync(path.join(I18N_DIR, `${locale}.json`), `${JSON.stringify(data)}\n`);
  console.log(`cosmetics-i18n/${locale}.json: ${Object.keys(data.t).length} tacticians, ${Object.keys(data.a).length} arenas, ${Object.keys(data.b).length} booms`);
}

const lines = (list) => list.map((e) => `  ${JSON.stringify(e)}`).join(',\n');
fs.writeFileSync(
  OUT,
  `{"builtAt":"${new Date().toISOString().slice(0, 10)}",\n"tacticians":[\n${lines(tacticians)}\n],\n"arenas":[\n${lines(arenas)}\n],\n"booms":[\n${lines(booms)}\n]}\n`
);
console.log(
  `tft-cosmetics.json: ${tacticians.length} tacticians (${ddOnlyTact.length} only in Data Dragon), ${arenas.length} arenas (${ddOnlyArena.length} only in Data Dragon), ${booms.length} booms; Data Dragon ${ddVer}`
);
