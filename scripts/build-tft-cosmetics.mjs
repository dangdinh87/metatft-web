#!/usr/bin/env node
/**
 * Builds src/data/tft-cosmetics.json: every tactician, arena, boom and portal in Riot's data, newest first, for the database page's
 * "Vũ trụ ĐTCL" tab (loaded with import() only when that tab opens).
 *
 *   node scripts/build-tft-cosmetics.mjs        (~1 min, re-run when a new set or patch ships)
 *
 * Two Riot sources, merged by item id (owner 21/12/2026: "data cũ qá", "số liệu ít z", "kiếm các sân chưa có bỏ vào"):
 *  - CommunityDragon's copy of the client game data (companions.json, tftmapskins.json, tftdamageskins.json,
 *    tftzoomskins.json): kind (Little Legend / Chibi / Unbound), TFT rarity, description, arena series; booms (Chưởng
 *    Lực) and portals (Cổng Dịch Chuyển) come only from here.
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
 * On top of Riot's data: scripts/data/cosmetics-additions.json (owner 31/12/2026: "cái nào ko có update cho web chính
 * luôn"), items players own that neither source has yet and pictures for items filed under another item's art.
 * Riot's data has no "Exalted" (Trác Việt) rarity, the item's name says it: see rarityOf().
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
const ADDITIONS = JSON.parse(fs.readFileSync(path.resolve('scripts/data/cosmetics-additions.json'), 'utf8'));

/**
 * Body of a URL, null when the server says it has no such file (404). A dropped connection is tried again, then stops
 * the build: read as "not there", it would silently date an item later than it came out.
 */
async function getBody(url, read) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await read(res);
    } catch (err) {
      if (attempt === 4) throw new Error(`${url}: ${err.message}`, { cause: err });
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
}
const getJson = async (url) => {
  const body = await getBody(url, (res) => res.json());
  if (!body) throw new Error(`404 ${url}`);
  return body;
};
/** fn over list, a few at a time, results in order */
async function mapLimit(list, limit, fn) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i]);
      }
    })
  );
  return out;
}
const cdIcon = (p) => (p ? `${CD}/default/${p.replace('/lol-game-data/assets/', '').toLowerCase()}` : '');

const KIND = { kLittleLegend: 'legend', kChibi: 'chibi', kStyle2: 'breakout' };
const RARITY = { kStandard: 'standard', kLegendary: 'legendary', kMythic: 'mythic', kPrestige: 'prestige' };
/** The game shows Exalted items with their own gem; the data files them as mythic (Gwen) or prestige (her boom) */
const rarityOf = (item, nameEn) => (/\bExalted\b/.test(nameEn || '') ? 'exalted' : RARITY[item.TFTRarity]);
/** Items only in Data Dragon carry no kind: the Vietnamese name says it */
const kindFromName = (name) => (/Tí Nị/.test(name) ? 'chibi' : /Đột Phá/.test(name) ? 'breakout' : 'legend');

/** Riot leaves some series names as raw keys ("tft_mapskins_group_name_set19"). */
const seriesName = (name, lang) => {
  const m = /^tft_mapskins_group_name_set(\d+)$/i.exec(name || '');
  if (m) return lang === 'vi' ? `Mùa ${m[1]}` : `Set ${m[1]}`;
  return name || '';
};

/* ---------- sources ---------- */

const [compVi, compEn, mapVi, mapEn, boomVi, boomEn, portalVi, portalEn, ddVersions, cdListing] = await Promise.all([
  getJson(`${CD}/vi_vn/v1/companions.json`),
  getJson(`${CD}/default/v1/companions.json`),
  getJson(`${CD}/vi_vn/v1/tftmapskins.json`),
  getJson(`${CD}/default/v1/tftmapskins.json`),
  getJson(`${CD}/vi_vn/v1/tftdamageskins.json`),
  getJson(`${CD}/default/v1/tftdamageskins.json`),
  getJson(`${CD}/vi_vn/v1/tftzoomskins.json`),
  getJson(`${CD}/default/v1/tftzoomskins.json`),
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
  const seen = { companions: new Map(), mapskins: new Map(), booms: new Map(), portals: new Map() };
  const files = [['companions', 'companions.json'], ['mapskins', 'tftmapskins.json'], ['booms', 'tftdamageskins.json'], ['portals', 'tftzoomskins.json']];
  const urls = patches.flatMap((p) => files.map(([, file]) => `https://raw.communitydragon.org/${p.name}/plugins/rcp-be-lol-game-data/global/default/v1/${file}`));
  // null: a few early folders lack the file
  const ids = await mapLimit(urls, 10, (url) => getBody(url, async (res) => (await res.json()).map((e) => e.itemId)));
  patches.forEach((p, n) => {
    const month = folderMonth(p.name);
    files.forEach(([kind], i) => {
      for (const id of ids[n * files.length + i] ?? []) {
        if (!seen[kind].has(id)) seen[kind].set(id, { since: month, before: p.name === FIRST_PATCH });
      }
    });
  });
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
  const hashes = await mapLimit(list, 10, (e) =>
    getBody(e.icon, async (res) => createHash('sha1').update(Buffer.from(await res.arrayBuffer())).digest('hex'))
  );
  // Same bytes behind DIFFERENT files = placeholder; two items pointing at the same file share real art (the
  // booms Đoạt Mệnh and Ionic Spark Hiện Tượng Lạ Kỳ both use boom_chibi_yone.png)
  const urlsByHash = new Map();
  list.forEach((e, i) => hashes[i] && urlsByHash.set(hashes[i], new Set([...(urlsByHash.get(hashes[i]) ?? []), e.icon])));
  const noArt = new Set(list.filter((_, i) => !hashes[i] || urlsByHash.get(hashes[i]).size > 1));
  if (noArt.size) console.log(`placeholder / missing art (kept, no icon): ${[...noArt].map((e) => e.name).join(', ')}`);
  return all.map((e) => (noArt.has(e) ? { ...e, icon: '' } : e));
}

/* ---------- additions ---------- */

/** The right picture for items filed under another item's art, then the items Riot's data lacks (newest, so first) */
function withAdditions(collection, list) {
  const pictures = ADDITIONS.pictures[collection] ?? {};
  const fixed = list.map((e) => {
    const p = pictures[e.id];
    if (!p) return e;
    if (e.icon.endsWith(`/${p.insteadOf}`)) return { ...e, icon: p.icon, ...(p.iconLarge && { iconLarge: p.iconLarge }) };
    console.log(`${e.name}: Riot's data has a new picture, drop ${e.id} from cosmetics-additions.json`);
    return e;
  });
  const missing = (ADDITIONS.items[collection] ?? []).filter((m) => {
    const known = list.some((e) => e.name === m.name);
    if (known) console.log(`${m.name}: now in Riot's data, drop it from cosmetics-additions.json`);
    return !known;
  });
  return [...missing.map(({ id, name, locales, ...m }) => ({ id, name, nameEn: '', desc: '', descEn: '', since: '', ...m })), ...fixed];
}

/** An added item's [name, description] in one locale, from cosmetics-additions.json */
const addedNames = (id, locale) => Object.values(ADDITIONS.items).flat().find((m) => m.id === id)?.locales?.[locale];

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
    rarity: rarityOf(base, enComp.get(base.itemId)?.name),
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
    rarity: rarityOf(m, enMap.get(m.itemId)?.name),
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
    rarity: rarityOf(base, enBoom.get(base.itemId)?.name),
    since: sinceOf(first),
    ...(levels.length > 1 ? { stars: levels.length, levelIcons: levels.map((b) => cdIcon(b.loadoutsIcon)) } : {}),
    icon: cdIcon(base.loadoutsIcon),
  };
});
booms = withAdditions('booms', sortRelease(await markPlaceholderArt(sortRelease(booms))));

// Portals (what a player's board opens with on a trip to another arena): 256px art for the cards, 512px for the dialog
const enPortal = new Map(portalEn.map((p) => [p.itemId, p]));
let portals = portalVi
  .filter((p) => RARITY[p.TFTRarity] && p.loadoutsIcon)
  .map((p) => ({
    id: p.itemId,
    name: p.name,
    nameEn: enPortal.get(p.itemId)?.name || p.name,
    desc: p.description || '',
    descEn: enPortal.get(p.itemId)?.description || '',
    rarity: rarityOf(p, enPortal.get(p.itemId)?.name),
    since: sinceOf(seen.portals.get(p.itemId)),
    icon: cdIcon(p.loadoutsIcon),
    iconLarge: cdIcon(p.largeLoadoutsIcon),
  }));
portals = withAdditions('portals', sortRelease(await markPlaceholderArt(sortRelease(portals))));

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
  const [comp, map, boom, portal, ddT, ddA] = await Promise.all([
    getJson(`${CD}/${cfg.cd}/v1/companions.json`),
    getJson(`${CD}/${cfg.cd}/v1/tftmapskins.json`),
    getJson(`${CD}/${cfg.cd}/v1/tftdamageskins.json`),
    getJson(`${CD}/${cfg.cd}/v1/tftzoomskins.json`),
    ddTry(cfg.dd, 'tft-tactician'),
    ddTry(cfg.dd, 'tft-arena'),
  ]);
  const cdBy = (list) => new Map(list.map((e) => [e.itemId, e]));
  const [cdComp, cdMap, cdBoom, cdPortal] = [cdBy(comp), cdBy(map), cdBy(boom), cdBy(portal)];
  const series = (name) => {
    const m = /^tft_mapskins_group_name_set(\d+)$/i.exec(name || '');
    return m ? cfg.set(m[1]) : name || '';
  };
  /** id → [name, description(, series)]; items the locale has no name for keep the English one on the page */
  const pick = (list, cd, dd, withSeries) => {
    const out = {};
    for (const e of list) {
      const added = addedNames(e.id, locale);
      const c = added ? { name: added[0], description: added[1] } : cd.get(e.id);
      const name = c?.name || dd?.get(e.id)?.name;
      if (!name) continue;
      const row = [name, c?.description || ''];
      if (withSeries) row.push(series(c?.groupName));
      out[e.id] = row;
    }
    return out;
  };
  const data = { t: pick(tacticians, cdComp, ddT, false), a: pick(arenas, cdMap, ddA, true), b: pick(booms, cdBoom, null, false), p: pick(portals, cdPortal, null, false) };
  fs.writeFileSync(path.join(I18N_DIR, `${locale}.json`), `${JSON.stringify(data)}\n`);
  console.log(`cosmetics-i18n/${locale}.json: ${Object.keys(data.t).length} tacticians, ${Object.keys(data.a).length} arenas, ${Object.keys(data.b).length} booms, ${Object.keys(data.p).length} portals`);
}

const lines = (list) => list.map((e) => `  ${JSON.stringify(e)}`).join(',\n');
fs.writeFileSync(
  OUT,
  `{"builtAt":"${new Date().toISOString().slice(0, 10)}",\n"tacticians":[\n${lines(tacticians)}\n],\n"arenas":[\n${lines(arenas)}\n],\n"booms":[\n${lines(booms)}\n],\n"portals":[\n${lines(portals)}\n]}\n`
);
console.log(
  `tft-cosmetics.json: ${tacticians.length} tacticians (${ddOnlyTact.length} only in Data Dragon), ${arenas.length} arenas (${ddOnlyArena.length} only in Data Dragon), ${booms.length} booms, ${portals.length} portals; Data Dragon ${ddVer}`
);
