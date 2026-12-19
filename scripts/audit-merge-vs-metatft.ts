/**
 * Replay the read-time tier-list pass (meta-engine finishTierListReadPass) on a STORED tier list with several rule
 * sets, and score each against MetaTFT's clusters (api-hc.metatft.com, same Riot unit ids as ours):
 *   - games-weighted mean absolute gap of avg place / top-4 % against the matched MetaTFT cluster
 *   - S / S+ rows above 60% top 4 while MetaTFT's cluster is not
 *   - comps listed twice (two rows with the same real carry and ≥ 60% shared lineup; two rows on one MetaTFT cluster)
 * It changes nothing: a constant in archetype-merge.ts / rare-comp.ts moves only after this says the list gets closer.
 *
 *   npm run audit:merge-vs-metatft -- <dataDir> <REGION> [--pairs]
 *
 * dataDir holds: stored-<REGION>.json (MetaComp[] = the parsed payloads of meta_clusters_by_rank '~all'),
 * splus.json (api_snapshots 'splus:daily' body), mt-data.json + mt-stats.json (MetaTFT comps_data / comps_stats,
 * Gold+, 3 days), and optionally live-<REGION>.json (GET /api/tft/comps) to check the replay reproduces the site.
 * --pairs prints every pair of stored rows with the same carry (how alike, how far apart, same MetaTFT cluster?).
 */
import fs from 'node:fs';
import path from 'node:path';
import { compareCompsForTierList, finishTierListReadPass, prepareStoredComp, type TierListReadRules } from '../src/lib/clustering/meta-engine';
import { rankCarries } from '../src/lib/clustering/comp-real-carry';
import { presenceCosine, presenceVector } from '../src/lib/clustering/discovered-seed-fold';
import { isRareComp } from '../src/lib/consensus/rare-comp';
import { itemHolders, lineupCosine } from '../src/lib/consensus/archetype-merge';
import type { MetaComp } from '../src/types/tft';

const [dataDir, region, ...flags] = process.argv.slice(2);
if (!dataDir || !region) {
  console.error('usage: audit-merge-vs-metatft <dataDir> <REGION> [--pairs]');
  process.exit(2);
}
const read = <T>(name: string): T => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8')) as T;

interface MtCluster {
  id: string;
  units: Set<string>;
  avg: number;
  top4: number;
  n: number;
  share: number;
}

function loadMetatft(): MtCluster[] {
  const data = read<{ results?: { data?: { cluster_details?: Record<string, { Cluster: number; units_string: string }> } } }>('mt-data.json');
  const stats = read<{ results?: Array<{ cluster: string; places: number[] }> }>('mt-stats.json');
  const byId = new Map((stats.results ?? []).filter((x) => x.cluster).map((x) => [String(x.cluster), x.places.slice(0, 8)]));
  const total = [...byId.values()].reduce((s, p) => s + p.reduce((a, b) => a + b, 0), 0);
  const out: MtCluster[] = [];
  for (const c of Object.values(data.results?.data?.cluster_details ?? {})) {
    const places = byId.get(String(c.Cluster));
    if (!places) continue;
    const n = places.reduce((a, b) => a + b, 0);
    if (!n) continue;
    out.push({
      id: String(c.Cluster),
      units: new Set(c.units_string.split(',').map((s) => s.trim()).filter(Boolean)),
      avg: places.reduce((a, v, k) => a + v * (k + 1), 0) / n,
      top4: (places.slice(0, 4).reduce((a, b) => a + b, 0) / n) * 100,
      n,
      share: (n / total) * 100,
    });
  }
  return out;
}

const shownUnits = (c: MetaComp) => new Set((c.units ?? []).map((u) => u.champId));
const carryOf = (c: MetaComp) => rankCarries(c)[0]?.champId;

/** Our row's MetaTFT cluster: most alike unit set (cosine ≥ minCos) that fields the row's carry */
function matchMt(c: MetaComp, mt: MtCluster[], minCos: number): { m: MtCluster; cos: number } | undefined {
  const units = shownUnits(c);
  const carry = carryOf(c);
  let best: { m: MtCluster; cos: number } | undefined;
  for (const m of mt) {
    if (carry && !m.units.has(carry)) continue;
    const cos = lineupCosine(units, m.units);
    if (cos >= minCos && (!best || cos > best.cos)) best = { m, cos };
  }
  return best;
}

/** Shared / smaller lineup, the archetype merge's notion of "same lineup" (consensus-splus-scoring lineupOverlap) */
function overlapMin(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const id of a) if (b.has(id)) shared += 1;
  return shared / Math.max(1, Math.min(a.size, b.size));
}

const listed = (c: MetaComp) => !c.lowSample && (c.gamesSampled ?? 0) > 0 && (c.curated || !isRareComp(c));

interface Score {
  rows: number;
  top: number;
  matched: number;
  coverage: number;
  maeAvg: number;
  biasAvg: number;
  maeTop4: number;
  hotTop: string[];
  splitCarry: string[];
  splitMt: string[];
  tableAvg: number;
}

function score(out: MetaComp[], mt: MtCluster[]): Score {
  const rows = out.filter(listed);
  const games = (c: MetaComp) => c.gamesSampled ?? 0;
  const allGames = rows.reduce((s, c) => s + games(c), 0);
  let mg = 0;
  let sAvg = 0;
  let bAvg = 0;
  let sTop4 = 0;
  let matched = 0;
  const hotTop: string[] = [];
  const mtOf = new Map<string, string>();
  for (const c of rows) {
    const hit = matchMt(c, mt, 0.8);
    if (hit) {
      matched += 1;
      mg += games(c);
      sAvg += games(c) * Math.abs(c.avgPlace - hit.m.avg);
      bAvg += games(c) * (c.avgPlace - hit.m.avg);
      sTop4 += games(c) * Math.abs(c.top4Rate - hit.m.top4);
      mtOf.set(c.id, hit.m.id);
    }
    if ((c.tier === 'S' || c.tier === 'S+') && c.top4Rate > 60 && (!hit || hit.m.top4 <= 60)) {
      hotTop.push(`${c.name} ${c.avgPlace.toFixed(2)}/${c.top4Rate}%${hit ? ` (MT ${hit.m.top4.toFixed(1)}%)` : ' (no MT)'}`);
    }
  }
  const splitCarry: string[] = [];
  const splitMt: string[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      const a = rows[i];
      const b = rows[j];
      const ca = carryOf(a);
      if (ca && ca === carryOf(b) && overlapMin(shownUnits(a), shownUnits(b)) >= 0.6) {
        splitCarry.push(`${a.name} ${a.avgPlace.toFixed(2)} ~ ${b.name} ${b.avgPlace.toFixed(2)}`);
      }
      const ma = mtOf.get(a.id);
      if (ma && ma === mtOf.get(b.id)) splitMt.push(`${a.name} ${a.avgPlace.toFixed(2)} ~ ${b.name} ${b.avgPlace.toFixed(2)} [MT ${ma}]`);
    }
  }
  return {
    rows: rows.length,
    top: rows.filter((c) => c.tier === 'S' || c.tier === 'S+').length,
    matched,
    coverage: allGames ? mg / allGames : 0,
    maeAvg: mg ? sAvg / mg : NaN,
    biasAvg: mg ? bAvg / mg : NaN,
    maeTop4: mg ? sTop4 / mg : NaN,
    hotTop,
    splitCarry,
    splitMt,
    tableAvg: allGames ? rows.reduce((s, c) => s + c.avgPlace * games(c), 0) / allGames : NaN,
  };
}

function printTop(out: MetaComp[], mt: MtCluster[], n: number): void {
  for (const c of out.filter(listed).slice(0, n)) {
    const hit = matchMt(c, mt, 0.8);
    const ref = hit ? `MT ${hit.m.avg.toFixed(2)}/${hit.m.top4.toFixed(1)}% ${hit.m.share.toFixed(1)}% Δ${(c.avgPlace - hit.m.avg >= 0 ? '+' : '') + (c.avgPlace - hit.m.avg).toFixed(2)}` : 'MT —';
    const members = (c.mergedIds ?? []).map((id) => storedById.get(id)).filter((m): m is MetaComp => !!m);
    const merged = members.length ? ` ← ${members.map((m) => `${m.name} ${m.avgPlace.toFixed(2)}/${m.gamesSampled}`).join(' · ')}` : '';
    console.log(
      `  ${(c.tier ?? '').padEnd(2)} ${c.avgPlace.toFixed(2)} ${String(c.top4Rate).padStart(5)}% n=${String(c.gamesSampled).padStart(5)} ${(c.pickRate ?? 0).toFixed(2).padStart(5)}%  ${c.name.padEnd(30)} ${ref}${merged}`
    );
  }
}

const stored = read<MetaComp[]>(`stored-${region}.json`);
const storedById = new Map(stored.map((c) => [c.id, c]));
const splus = read<{ computedAt: number; picks: string[]; archetypes?: Array<{ title: string; units: string[]; board?: Record<string, number> }> }>('splus.json');
const overlay = { archetypes: splus.archetypes ?? [], picks: Date.now() - splus.computedAt < 3 * 86_400_000 ? splus.picks : [] };
const mt = loadMetatft();
const base = stored.map(prepareStoredComp).filter((c): c is MetaComp => !!c).sort(compareCompsForTierList);
console.log(`${region}: ${base.length} stored rows, ${mt.length} MetaTFT clusters, ${overlay.archetypes.length} Academy frames, S+ picks ${overlay.picks.join(',') || '—'}`);

// Does the replay with production rules reproduce the served list?
const livePath = path.join(dataDir, `live-${region}.json`);
if (fs.existsSync(livePath)) {
  const live = (JSON.parse(fs.readFileSync(livePath, 'utf8')) as { comps: MetaComp[] }).comps;
  const replay = finishTierListReadPass(base, overlay);
  const byId = new Map(replay.map((c) => [c.id, c]));
  const diffs = live
    .filter(listed)
    .map((l) => {
      const r = byId.get(l.id);
      if (!r) return `${l.name}: missing in replay`;
      const d: string[] = [];
      if (Math.abs(r.avgPlace - l.avgPlace) > 0.005) d.push(`avg ${r.avgPlace} vs live ${l.avgPlace}`);
      if ((r.gamesSampled ?? 0) !== (l.gamesSampled ?? 0)) d.push(`games ${r.gamesSampled} vs live ${l.gamesSampled}`);
      if (r.tier !== l.tier) d.push(`tier ${r.tier} vs live ${l.tier}`);
      return d.length ? `${l.name}: ${d.join(', ')}` : '';
    })
    .filter(Boolean);
  console.log(`replay vs live API: ${diffs.length ? diffs.length + ' rows differ' : 'identical headline numbers'}${diffs.length ? '\n  ' + diffs.slice(0, 8).join('\n  ') : ''}`);
}

if (flags.includes('--rows')) {
  console.log('\nEvery stored row (before any merge): tier avg top4 n pick% listed? carry MT');
  for (const c of base) {
    const hit = matchMt(c, mt, 0.8);
    const carry = carryOf(c)?.replace(/^DA_|19$/g, '') ?? '—';
    console.log(
      `  ${(c.tier ?? '').padEnd(2)} ${c.avgPlace.toFixed(2)} ${String(c.top4Rate).padStart(5)}% n=${String(c.gamesSampled ?? 0).padStart(5)} ${(c.pickRate ?? 0).toFixed(2).padStart(5)}% ${listed(c) ? 'list' : 'hide'} ${carry.padEnd(11)} ${c.name.padEnd(32)} ${c.id.padEnd(48)} ${hit ? `MT ${hit.m.id} ${hit.m.avg.toFixed(2)}/${hit.m.top4.toFixed(1)}% cos ${hit.cos.toFixed(2)}` : 'MT —'}`
    );
  }
}

if (flags.includes('--pairs')) {
  console.log('\nPairs of stored rows with the same real carry (before any merge):');
  const rows = base.filter((c) => (c.gamesSampled ?? 0) > 0 && !c.curated);
  const lines: Array<{ k: number; s: string }> = [];
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      const a = rows[i];
      const b = rows[j];
      const ca = carryOf(a);
      if (!ca || ca !== carryOf(b)) continue;
      const ua = shownUnits(a);
      const ub = shownUnits(b);
      const ha = itemHolders(a);
      const hb = itemHolders(b);
      let sharedH = 0;
      for (const id of ha) if (hb.has(id)) sharedH += 1;
      const jac = ha.size + hb.size - sharedH > 0 ? sharedH / (ha.size + hb.size - sharedH) : 0;
      const pres = presenceCosine(presenceVector(a), presenceVector(b));
      const ma = matchMt(a, mt, 0.8)?.m.id ?? '—';
      const mb = matchMt(b, mt, 0.8)?.m.id ?? '—';
      lines.push({
        k: pres,
        s: `  ${ca.replace(/^DA_|19$/g, '').padEnd(10)} cos ${lineupCosine(ua, ub).toFixed(2)} pres ${pres.toFixed(2)} over ${overlapMin(ua, ub).toFixed(2)} holders ${sharedH}/${jac.toFixed(2)} gap ${Math.abs(a.avgPlace - b.avgPlace).toFixed(2)} | ${a.name} ${a.avgPlace.toFixed(2)} n=${a.gamesSampled} [${ma}] ~ ${b.name} ${b.avgPlace.toFixed(2)} n=${b.gamesSampled} [${mb}]${ma !== '—' && ma === mb ? '  <= SAME MT' : ''}`,
      });
    }
  }
  for (const l of lines.sort((x, y) => y.k - x.k)) console.log(l.s);
}

// Are rows under 1% of boards flattering? Signed gap to MetaTFT by pick bucket, production rules
{
  const out = finishTierListReadPass(base, overlay);
  for (const [label, lo, hi] of [['< 1%', 0, 1], ['1–3%', 1, 3], ['≥ 3%', 3, 1e9]] as const) {
    const rows = out.filter(listed).filter((c) => (c.pickRate ?? 0) >= lo && (c.pickRate ?? 0) < hi);
    let g = 0;
    let bias = 0;
    let n = 0;
    for (const c of rows) {
      const hit = matchMt(c, mt, 0.8);
      if (!hit) continue;
      n += 1;
      g += c.gamesSampled ?? 0;
      bias += (c.gamesSampled ?? 0) * (c.avgPlace - hit.m.avg);
    }
    console.log(`pick ${label}: ${rows.length} rows, ${n} MT-matched, games-weighted bias ${g ? (bias / g >= 0 ? '+' : '') + (bias / g).toFixed(2) : '—'}`);
  }
  const shares = mt.map((m) => m.share).sort((a, b) => a - b);
  console.log(`MetaTFT: ${mt.length} clusters, ${mt.filter((m) => m.share >= 1).length} at ≥ 1% of boards, smallest ${shares[0].toFixed(2)}%, median ${shares[Math.floor(shares.length / 2)].toFixed(2)}%; top-4 max among ≥ 1%: ${Math.max(...mt.filter((m) => m.share >= 1).map((m) => m.top4)).toFixed(1)}%`);
  // Oracle: every stored row folded by the MetaTFT cluster it matches (what a merge can reach at best)
  const groups = new Map<string, MetaComp[]>();
  for (const c of base.filter((c) => (c.gamesSampled ?? 0) > 0 && !c.curated)) {
    const hit = matchMt(c, mt, 0.8);
    const key = hit ? hit.m.id : `own:${c.id}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  let g = 0;
  let mae = 0;
  for (const [key, members] of groups) {
    if (key.startsWith('own:')) continue;
    const games = members.reduce((s, c) => s + (c.gamesSampled ?? 0), 0);
    const avg = members.reduce((s, c) => s + c.avgPlace * (c.gamesSampled ?? 0), 0) / games;
    const m = mt.find((x) => x.id === key)!;
    g += games;
    mae += games * Math.abs(avg - m.avg);
  }
  console.log(`oracle (rows folded exactly by MetaTFT cluster): MAE avg ${(mae / g).toFixed(3)} over ${g} games`);
}

const INF = Number.POSITIVE_INFINITY;
const OFF = 1.01;
const RULE_SETS: Array<[string, TierListReadRules]> = [
  ['P production (after 19/12/2026): no gap, presence 0.85, S/A from 1%', {}],
  ['A before 19/12/2026: gap 1, no presence, S/A from 0.5%', { variantPlaceGap: 1, corePlaceGap: 1, samePresence: OFF, rareMinPick: 0.5 }],
  ['B A + no gap', { variantPlaceGap: INF, corePlaceGap: INF, samePresence: OFF, rareMinPick: 0.5 }],
  ['C B + presence 0.85', { variantPlaceGap: INF, corePlaceGap: INF, samePresence: 0.85, rareMinPick: 0.5 }],
  ['D B + presence 0.9', { variantPlaceGap: INF, corePlaceGap: INF, samePresence: 0.9, rareMinPick: 0.5 }],
  ['E A + S/A from 1%', { variantPlaceGap: 1, corePlaceGap: 1, samePresence: OFF, rareMinPick: 1 }],
  ['G A + presence 0.85', { variantPlaceGap: 1, corePlaceGap: 1, samePresence: 0.85, rareMinPick: 0.5 }],
];

for (const [label, rules] of RULE_SETS) {
  const out = finishTierListReadPass(base, overlay, rules);
  const s = score(out, mt);
  console.log(`\n== ${label}: ${s.rows} rows listed, ${s.top} S/S+, MT-matched ${s.matched} rows (${(s.coverage * 100).toFixed(0)}% of games), table avg ${s.tableAvg.toFixed(2)}`);
  console.log(`   MAE avg ${s.maeAvg.toFixed(3)} (bias ${s.biasAvg >= 0 ? '+' : ''}${s.biasAvg.toFixed(3)}) · MAE top4 ${s.maeTop4.toFixed(2)} pts · hot S/S+ >60%: ${s.hotTop.length} · split pairs: carry ${s.splitCarry.length}, same MT ${s.splitMt.length}`);
  for (const h of s.hotTop) console.log(`   hot: ${h}`);
  for (const p of s.splitCarry) console.log(`   split(carry): ${p}`);
  for (const p of s.splitMt) console.log(`   split(MT): ${p}`);
  printTop(out, mt, flags.includes('--full') ? 99 : 10);
}
