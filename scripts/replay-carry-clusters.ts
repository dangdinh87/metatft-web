/**
 * Re-assign stored ranked boards with and without the carry-agreement rule (archetype-signature-match.ts)
 * and compare. Input: JSON files from
 *   npx wrangler d1 execute metatft-db --remote --json --command "SELECT b.boards_json FROM matches m
 *     JOIN match_boards b ON b.match_id = m.match_id ORDER BY m.ingested_at DESC LIMIT 1000 OFFSET 0"
 * Run: npm run replay:carry-clusters -- file1.json file2.json …
 */
import { readFileSync } from 'node:fs';
import { decodeBoards } from '../src/lib/db/board-codec';
import { getArchetypeSignatures, matchArchetype, MATCH_THRESHOLD, boardCarryIds } from '../src/lib/clustering/archetype-signature-match';

type B = { placement: number; units: { champId: string; stars: number; items: string[]; isSummon?: boolean }[]; traits: { apiName: string; style: number; numUnits: number }[]; cluster_id: string | null };
const boards: B[] = [];
for (const f of process.argv.slice(2)) {
  for (const r of JSON.parse(readFileSync(f, 'utf8'))[0].results as { boards_json: string }[]) boards.push(...(decodeBoards(r.boards_json) as unknown as B[]));
}
const sigs = getArchetypeSignatures();
const assign = (b: B, opts: { carryRule?: boolean; mismatchFactor?: number; mainMismatchFactor?: number }) => {
  const core = b.units.filter((u) => !u.isSummon);
  const traits = new Map(b.traits.filter((t) => t.style > 0).map((t) => [t.apiName, t.numUnits] as const));
  const { sig, sim } = matchArchetype(core, traits, sigs, opts);
  return sig && sim >= MATCH_THRESHOLD ? sig.comp.id : 'live';
};
const stats = (ids: string[]) => {
  const g = new Map<string, number[]>();
  ids.forEach((id, i) => (g.get(id) ?? g.set(id, []).get(id)!).push(boards[i].placement));
  const big = [...g].filter(([id, v]) => id !== 'live' && v.length >= 30);
  const n = big.reduce((s, [, v]) => s + v.length, 0);
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  // Between-comp spread (how much knowing the comp tells about placement) and within-comp spread
  const between = Math.sqrt(big.reduce((s, [, v]) => s + v.length * (mean(v) - 4.5) ** 2, 0) / n);
  const within = Math.sqrt(big.reduce((s, [, v]) => s + v.reduce((t, x) => t + (x - mean(v)) ** 2, 0), 0) / n);
  return { g, between, within, live: (g.get('live')?.length ?? 0) / ids.length };
};
const base = boards.map((b) => assign(b, { carryRule: false }));
const stored = boards.filter((b, i) => (b.cluster_id ?? '').startsWith('live') ? base[i] === 'live' : b.cluster_id === base[i]).length;
console.log(`boards ${boards.length} · base matches stored cluster_id on ${((100 * stored) / boards.length).toFixed(1)}%`);
const s0 = stats(base);
console.log(`old     between ${s0.between.toFixed(3)} within ${s0.within.toFixed(3)} live ${(100 * s0.live).toFixed(1)}%`);
for (const [f, mm] of [[0.9, 1], [0.8, 1], [0.8, 0.95], [0.8, 0.9], [0.7, 0.95]] as const) {
  const ids = boards.map((b) => assign(b, { mismatchFactor: f, mainMismatchFactor: mm }));
  const s = stats(ids);
  const moved = ids.filter((id, i) => id !== base[i]).length;
  console.log(`× ${f.toFixed(2)} main×${mm} between ${s.between.toFixed(3)} within ${s.within.toFixed(3)} live ${(100 * s.live).toFixed(1)}% moved ${((100 * moved) / boards.length).toFixed(1)}%`);
}
// Comps before → after at the shipped factors, and where Renekton-carry boards land
const now = boards.map((b) => assign(b, {}));
const s1 = stats(now);
const rows = [...new Set([...s0.g.keys(), ...s1.g.keys()])]
  .map((id) => { const a = s0.g.get(id) ?? [], b = s1.g.get(id) ?? []; const m = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN); return { id, a: a.length, ma: m(a), b: b.length, mb: m(b) }; })
  .filter((r) => Math.max(r.a, r.b) >= 60 && (Math.abs(r.a - r.b) >= 25 || Math.abs((r.ma || 0) - (r.mb || 0)) >= 0.1))
  .sort((x, y) => Math.abs(y.mb - y.ma) - Math.abs(x.mb - x.ma));
console.log('\ncomp                                       before        after');
for (const r of rows.slice(0, 18)) console.log(r.id.padEnd(42), `${String(r.a).padStart(5)} ${r.ma.toFixed(2)}`, '→', `${String(r.b).padStart(5)} ${r.mb.toFixed(2)}`);
const ren = new Map<string, number[]>();
boards.forEach((b, i) => { if (boardCarryIds(b.units.filter((u) => !u.isSummon)).some((id) => /Renekton/.test(id))) (ren.get(`${base[i]} → ${now[i]}`) ?? ren.set(`${base[i]} → ${now[i]}`, []).get(`${base[i]} → ${now[i]}`)!).push(b.placement); });
console.log('\nRenekton carry boards (old → new):');
for (const [k, v] of [...ren].sort((a, b) => b[1].length - a[1].length)) console.log(' ', k.padEnd(80), v.length, (v.reduce((s, x) => s + x, 0) / v.length).toFixed(2));
