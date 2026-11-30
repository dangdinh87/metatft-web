/**
 * Offline sanity check for a live-set cutover (docs/set-cutover-runbook.md). No network, no Riot key.
 *
 *   npm run verify-set
 *
 * Checks the registry state, that match unit / trait / item ids resolve against the live dataset,
 * that the live comps are valid clustering archetypes, and runs ingest + clustering end to end on a
 * throw-away SQLite file (also proving a leftover match of the previous set is kept out of the live
 * analysis). Exits 1 when a check fails. Bundled by esbuild (see package.json), so it needs the
 * gitignored src/data files in place.
 */
import { decodeRawMatch } from '../src/lib/db/raw-match-codec';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ACTIVE_SET_NUMBER, LIVE_SET_NUMBER, PBE_SET, SETS } from '../src/data/set-registry';
import { tftData, champById, itemById } from '../src/data/gameData';
import { META_COMPS } from '../src/data/metaComps';
import { lookupMatchUnit, resolveMatchItemId, resolveMatchTraitId, resolveMatchUnitId } from '../src/lib/cdragon/sync';
import { getClusteredMetaComps, ingestRiotMatch } from '../src/lib/clustering/meta-engine';
import { NodeSqliteAdapter } from '../src/lib/db/nodeSqlite';

let failed = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}
function warn(name: string, detail: string): void {
  console.log(`WARN  ${name}  (${detail})`);
}

// 1. registry and active dataset
const live = SETS.filter((s) => s.status === 'live');
check('exactly one live set', live.length === 1, live.map((s) => s.setNumber).join(','));
check('at most one PBE set', SETS.filter((s) => s.status === 'pbe').length <= 1);
check('server/Worker active set is the live set', ACTIVE_SET_NUMBER === LIVE_SET_NUMBER, `active ${ACTIVE_SET_NUMBER}, live ${LIVE_SET_NUMBER}`);
check('loaded dataset is the live set', tftData.setNumber === LIVE_SET_NUMBER, `dataset ${tftData.setNumber}`);
check('dataset patch label matches the registry patch', tftData.patchLabel.includes(live[0].patch), `${tftData.patchLabel} vs ${live[0].patch}`);
check('live dataset labels carry no PBE wording', !/pbe|tạm|provisional/i.test(`${tftData.patchLabel} ${tftData.patchLabelEn ?? ''}`));
console.log(`PBE set: ${PBE_SET ? PBE_SET.setNumber : 'none (/pbe redirects to the tier list)'}`);
console.log(
  `live data: ${tftData.champions.length} champions, ${tftData.traits.length} traits, ${tftData.items.length} items, ${tftData.augments.length} augments, ${META_COMPS.length} comps`
);

// 2. id resolution, as the sync does it for match payloads
let bad = 0;
for (const c of tftData.champions) {
  if (resolveMatchUnitId(c.apiName) !== c.apiName || resolveMatchUnitId(c.apiName.toLowerCase()) !== c.apiName || !lookupMatchUnit(c.apiName).champion) bad++;
}
check('every champion apiName resolves to itself (exact and lowercase)', bad === 0, `${bad} bad`);
bad = 0;
for (const t of tftData.traits) {
  if (resolveMatchTraitId(t.apiName) !== t.apiName) bad++;
  if (resolveMatchTraitId(t.name) !== t.apiName && resolveMatchTraitId(t.nameEn || t.name) !== t.apiName) bad++;
}
check('every trait resolves from its apiName and its VI/EN name', bad === 0, `${bad} bad`);
bad = 0;
for (const i of tftData.items) if (!itemById.has(resolveMatchItemId(i.apiName))) bad++;
for (const [alias, canonical] of Object.entries(tftData.itemAliases ?? {})) if (resolveMatchItemId(alias) !== canonical) bad++;
check('every item and item alias resolves into the dataset', bad === 0, `${bad} bad`);

// 3. the live comps are the clustering archetypes
let unknownUnits = 0;
const unknownItems = new Map<string, number>();
for (const comp of META_COMPS) {
  for (const u of comp.units) {
    if (!champById.has(u.champId)) unknownUnits++;
    for (const it of u.items) if (!itemById.has(it)) unknownItems.set(it, (unknownItems.get(it) ?? 0) + 1);
  }
}
check('comps: every unit exists in the dataset', unknownUnits === 0, `${unknownUnits} unknown`);
if (unknownItems.size > 0) {
  warn('comps: items missing from the dataset', [...unknownItems].map(([id, n]) => `${id} x${n}`).join(', '));
}
check('comps: no PBE marker in subtitles or tags', !META_COMPS.some((c) => /pbe/i.test(`${c.subtitle} ${c.subtitleEn} ${c.tags.join(' ')}`)));
// Seeds either carry the owner-approved PBE numbers (pbeStats) or none at all (UI shows a dash)
const pbe = tftData.pbeStats === true;
check(
  pbe ? 'comps: seeds carry PBE numbers (pbeStats on)' : 'comps: seeds are unobserved guides (gamesSampled 0, lowSample, no histogram, neutral numbers)',
  pbe
    ? META_COMPS.every((c) => (c.gamesSampled ?? 0) > 0 && c.avgPlace > 0 && c.avgPlace < 8)
    : META_COMPS.every(
        (c) =>
          (c.gamesSampled ?? 0) === 0 && c.lowSample === true && !c.placeHist && c.avgPlace === 4.5 && c.top4Rate === 0 && c.winRate === 0 && c.pickRate === 0
      )
);
check(
  'comps: no stat numbers in the guide text',
  !META_COMPS.some((c) => /hạng TB|avg place/i.test((c.whenToPlay ?? []).join(' ')))
);
check(
  pbe ? 'dataset entities carry PBE numbers (pbeStats on)' : 'dataset entities carry the neutral baseline, no third-party stats',
  pbe ||
  tftData.champions.every((c) => c.avgPlace === 4.5 && c.top4Rate === 0 && c.winRate === 0 && c.pickRate === 0) &&
    tftData.items.every((i) => i.avgPlace === 4.5 && i.winRate === 0 && i.pickRate === 0) &&
    tftData.augments.every((a) => a.avgPlace === 4.5 && a.pickRate === 0)
);

// 4. ingest + cluster on a throw-away DB
const tmp = path.join(os.tmpdir(), `verify-set-cutover-${process.pid}.sqlite`);
const cleanup = () => {
  for (const f of [tmp, `${tmp}-wal`, `${tmp}-shm`]) fs.rmSync(f, { force: true });
};
cleanup();
const db = new NodeSqliteAdapter(tmp);
// The node adapter only applies 0001_init.sql; D1 applies every migration, so do the same here
await db.ensureInitialized();
for (const f of fs.readdirSync('migrations').filter((n) => n.endsWith('.sql')).sort()) {
  if (f.startsWith('0001')) continue;
  (db as unknown as { db: { exec(sql: string): void } }).db.exec(fs.readFileSync(path.join('migrations', f), 'utf8'));
}

type Comp = (typeof META_COMPS)[number];
const boardFor = (comp: Comp) =>
  comp.units.map((u) => ({
    character_id: u.champId,
    tier: u.stars,
    rarity: Math.max(0, (champById.get(u.champId)?.cost ?? 1) - 1),
    itemNames: u.items,
  }));
function traitsFor(comp: Comp) {
  const counts = new Map<string, number>();
  for (const u of comp.units) {
    for (const name of champById.get(u.champId)?.traits ?? []) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const out: Array<{ name: string; num_units: number; style: number; tier_current: number }> = [];
  for (const [name, n] of counts) {
    const t = tftData.traits.find((x) => x.name === name);
    if (!t) continue;
    let style = 0;
    for (const e of t.effects) if (n >= e.minUnits) style = e.style;
    out.push({ name: t.apiName, num_units: n, style, tier_current: style });
  }
  return out;
}

const comp = META_COMPS[0];
const N = 24;
const now = Date.now();
let ingested = 0;
for (let m = 0; m < N; m++) {
  const participants = Array.from({ length: 8 }, (_, i) => ({
    puuid: `p-${m}-${i}`,
    riotIdGameName: `Player${m}x${i}`,
    riotIdTagline: 'VN2',
    placement: i + 1,
    level: 9,
    gold_left: 3,
    total_damage_to_players: 100 - i * 8,
    augments: [] as string[],
    traits: i === 0 ? traitsFor(comp) : [],
    units: i === 0 ? boardFor(comp) : boardFor(META_COMPS[(i + 1) % META_COMPS.length]),
  }));
  const ok = await ingestRiotMatch(
    db,
    {
      metadata: { match_id: `VN2_${9000 + m}`, participants: participants.map((p) => p.puuid) },
      info: {
        game_datetime: now - m * 60_000,
        game_length: 1900,
        game_version: 'TFT Unreal Version ?.?.?.?', // what the UE5 client reports instead of a patch number
        queue_id: 1100,
        tft_set_number: LIVE_SET_NUMBER,
        participants,
      },
    },
    'VN2',
    8
  );
  if (ok) ingested++;
}
// A leftover match of the previous set, and one without a set number, must not count as live
await ingestRiotMatch(
  db,
  {
    metadata: { match_id: 'VN2_1', participants: ['old-0'] },
    info: {
      game_datetime: now,
      queue_id: 1100,
      tft_set_number: LIVE_SET_NUMBER - 1,
      participants: [{ puuid: 'old-0', placement: 1, level: 9, units: [{ character_id: 'DA_18_ElderDragon', tier: 2 }], traits: [] }],
    },
  },
  'VN2',
  8
);
await ingestRiotMatch(
  db,
  {
    metadata: { match_id: 'VN2_2', participants: ['nos-0'] },
    info: {
      game_datetime: now,
      queue_id: 1100,
      participants: [{ puuid: 'nos-0', placement: 1, level: 9, units: boardFor(comp), traits: [] }],
    },
  },
  'VN2',
  8
);
check(`ingested ${N} live-set matches`, ingested === N, String(ingested));

// Empty database: the bootstrap list is the seeds, still without numbers and in tier order
const empty = await getClusteredMetaComps(new NodeSqliteAdapter(path.join(os.tmpdir(), `verify-set-empty-${process.pid}.sqlite`)), { region: 'VN2' });
check(
  pbe ? 'bootstrap comps (no matches yet) are the PBE seeds' : 'bootstrap comps (no matches yet) carry no numbers and follow the tier order',
  empty.comps.length === META_COMPS.length &&
    (pbe || empty.comps.every((c) => (c.gamesSampled ?? 0) === 0 && c.lowSample === true && !c.placeHist)) &&
    empty.comps.every((c, i, arr) => i === 0 || 'SABCD'.indexOf(arr[i - 1].tier) <= 'SABCD'.indexOf(c.tier))
);

const { comps, sync } = await getClusteredMetaComps(db, { region: 'VN2' });
console.log(`sync: matchesSampled=${sync.matchesSampled} source=${sync.source} patch=${sync.patchLabel} set=${sync.setNumber}`);
check('analysis counts only live-set matches', sync.matchesSampled === N, `${sync.matchesSampled} of ${N}`);
check('sync reports the live set', sync.setNumber === LIVE_SET_NUMBER);
check('a seeded archetype is matched by live-set boards', comps.some((c) => c.id === comp.id && c.isLiveClustered && (c.gamesSampled ?? 0) > 0));
// Once real boards exist the live clustering takes over: observed comps carry real numbers and a histogram
const observed = comps.find((c) => c.id === comp.id);
check(
  'observed comp shows real numbers from the boards',
  Boolean(observed) && (observed!.gamesSampled ?? 0) > 0 && observed!.avgPlace !== 4.5 && (observed!.placeHist?.length ?? 0) === 8,
  observed ? `games ${observed.gamesSampled}, avg ${observed.avgPlace}` : 'missing'
);

// PBE-rate sets bridge launch day: live rates are blended with the seed's PBE rates, not shown raw
if (pbe && observed) {
  const seed = META_COMPS.find((c) => c.id === comp.id)!;
  check(
    'PBE-rate set blends early live rates with the PBE seed',
    observed.pbeBlended === true && observed.lowSample === false && observed.avgPlace !== seed.avgPlace,
    `seed ${seed.avgPlace} → blended ${observed.avgPlace}`
  );
}

// Stored payloads are gzip-encoded and still decode to the original match
const stored = await db.queryFirst<{ raw_json: string }>('SELECT raw_json FROM matches WHERE match_id = ?', ['VN2_9000']);
const decoded = stored ? await decodeRawMatch<{ metadata?: { match_id?: string } }>(stored.raw_json) : null;
check(
  'match payload is stored compressed and decodes back',
  Boolean(stored?.raw_json.startsWith('gz:')) && decoded?.metadata?.match_id === 'VN2_9000',
  stored ? `${stored.raw_json.length} chars` : 'missing'
);

cleanup();
fs.rmSync(path.join(os.tmpdir(), `verify-set-empty-${process.pid}.sqlite`), { force: true });
console.log(failed === 0 ? '\nALL CHECKS PASSED' : `\n${failed} CHECK(S) FAILED`);
process.exit(failed === 0 ? 0 : 1);
