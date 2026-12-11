/**
 * Diagnostic (read-only): how clean is one comp's cluster? Reads match_boards pages exported with
 * `wrangler d1 execute --json` (rows: match_id, region, patch, game_datetime, boards_json), re-scores every
 * board with the live archetype matcher and splits the comp's boards by how "finished" they are.
 *
 *   node .cache/analyze-comp-cluster.mjs <comp id> <carry champId> <page.json>...
 */
import fs from 'node:fs';
import { decodeBoards, type DecodedBoard } from '../src/lib/db/board-codec';
import { getArchetypeSignatures, matchArchetype, MATCH_THRESHOLD } from '../src/lib/clustering/archetype-signature-match';
import { META_COMPS } from '../src/data/metaComps';

const [compId, carryId, ...files] = process.argv.slice(2);
const comp = META_COMPS.find((c) => c.id === compId);
if (!comp) throw new Error(`unknown comp ${compId}`);
const templateCarries = comp.units.filter((u) => u.items.length >= 2).map((u) => u.champId);

const sigs = getArchetypeSignatures();
type Row = { placement: number; board: DecodedBoard; sim: number; best: string | null };
const inCluster: Row[] = [];
const carryElsewhere: Row[] = [];
let boardsTotal = 0;

const core = (b: DecodedBoard) => b.units.filter((u) => !u.isSummon);
const traitsOf = (b: DecodedBoard) => new Map(b.traits.filter((t) => t.style > 0).map((t) => [t.apiName, t.numUnits]));

for (const f of files) {
  const rows = JSON.parse(fs.readFileSync(f, 'utf8'))[0].results as Array<{ boards_json: string }>;
  for (const r of rows) {
    for (const b of decodeBoards(r.boards_json)) {
      boardsTotal += 1;
      const units = core(b);
      const { sig, sim } = matchArchetype(units, traitsOf(b), sigs);
      const row = { placement: b.placement, board: b, sim, best: sim >= MATCH_THRESHOLD ? sig?.comp.id ?? null : null };
      if (b.cluster_id === compId) inCluster.push(row);
      else {
        const c = units.find((u) => u.champId === carryId);
        if (c && c.stars === 3 && c.items.length === 3) carryElsewhere.push(row);
      }
    }
  }
}

const avg = (rs: Row[]) => (rs.length ? rs.reduce((s, r) => s + r.placement, 0) / rs.length : NaN);
const top4 = (rs: Row[]) => (rs.length ? (100 * rs.filter((r) => r.placement <= 4).length) / rs.length : NaN);
const line = (label: string, rs: Row[]) =>
  console.log(`${label.padEnd(46)} ${String(rs.length).padStart(5)} ván  ${((100 * rs.length) / Math.max(1, inCluster.length)).toFixed(0).padStart(3)}%  TB ${avg(rs).toFixed(2)}  top4 ${top4(rs).toFixed(1)}%`);

console.log(`${comp.name} (${compId}) · carry ${carryId} · khuôn mẫu cầm đồ: ${templateCarries.join(', ')}`);
console.log(`${boardsTotal} ván, ${inCluster.length} trong cụm (${((100 * inCluster.length) / boardsTotal).toFixed(2)}%)\n`);
line('Cả cụm', inCluster);

const carryOf = (r: Row) => core(r.board).find((u) => u.champId === carryId);
const finished = (r: Row) => {
  const c = carryOf(r);
  return Boolean(c && c.stars === 3 && c.items.length === 3);
};
line(`${carryId} 3★ + 3 đồ (đã ráp xong)`, inCluster.filter(finished));
line(`${carryId} 2★ + 3 đồ`, inCluster.filter((r) => carryOf(r)?.stars === 2 && carryOf(r)?.items.length === 3));
line(`${carryId} có mặt nhưng < 3 đồ`, inCluster.filter((r) => carryOf(r) && (carryOf(r)!.items.length < 3)));
line(`không có ${carryId}`, inCluster.filter((r) => !carryOf(r)));

console.log('\nTheo độ giống khuôn (chấm lại bằng code hiện tại):');
for (const [lo, hi] of [[0, 0.43], [0.43, 0.5], [0.5, 0.6], [0.6, 0.7], [0.7, 1.01]] as const)
  line(`  sim ${lo.toFixed(2)}–${hi.toFixed(2)}`, inCluster.filter((r) => r.sim >= lo && r.sim < hi));
const moved = inCluster.filter((r) => r.best !== compId);
line('  code hiện tại gán sang đội khác / live', moved);

console.log('\nTheo cấp lúc bị loại:');
for (const lv of [5, 6, 7, 8, 9]) line(`  cấp ${lv}${lv === 9 ? '+' : ''}`, inCluster.filter((r) => (lv === 9 ? (r.board.level ?? 0) >= 9 : r.board.level === lv)));

console.log('\nAi cầm 3 đồ trong cụm (đơn vị chính):');
const holders = new Map<string, Row[]>();
for (const r of inCluster) {
  const main = core(r.board).filter((u) => u.items.length >= 3).map((u) => u.champId).sort().join('+') || '(không ai 3 đồ)';
  holders.set(main, [...(holders.get(main) ?? []), r]);
}
[...holders.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 8).forEach(([k, rs]) => line(`  ${k.replace(/DA_|19/g, '')}`, rs));

console.log(`\n${carryId} 3★ + 3 đồ nằm NGOÀI cụm: ${carryElsewhere.length} ván, TB ${avg(carryElsewhere).toFixed(2)}`);
const where = new Map<string, Row[]>();
for (const r of carryElsewhere) where.set(r.board.cluster_id ?? '?', [...(where.get(r.board.cluster_id ?? '?') ?? []), r]);
[...where.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 6).forEach(([k, rs]) => console.log(`  ${k.padEnd(44)} ${rs.length} ván TB ${avg(rs).toFixed(2)}`));

// Unit presence: whole cluster vs finished boards (carry 3★ + 3 items), core = ≥ 80% of boards
const presence = (rs: Row[]) => {
  const m = new Map<string, number>();
  for (const r of rs) for (const id of new Set(core(r.board).map((u) => u.champId))) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
};
const all = presence(inCluster);
const done = presence(inCluster.filter(finished));
const nDone = inCluster.filter(finished).length;
console.log(`\nTỉ lệ có mặt (cả cụm ${inCluster.length} ván | ván ${carryId} đã ráp xong ${nDone} ván):`);
[...all.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([id, n]) => {
  const d = done.get(id) ?? 0;
  console.log(`  ${id.replace(/DA_|19/g, '').padEnd(16)} ${((100 * n) / inCluster.length).toFixed(0).padStart(3)}%   | ${((100 * d) / Math.max(1, nDone)).toFixed(0).padStart(3)}%`);
});
