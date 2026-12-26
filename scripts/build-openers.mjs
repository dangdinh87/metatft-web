#!/usr/bin/env node
/**
 * Refreshes src/data/openers-set19.json: the cheap units players of the current patch hold early, whatever they play
 * later. The suggested level 4–6 boards use it for a comp whose traits give it no opener of its own
 * (comp-stage-boards.ts). Run it a few days into a patch, then npm run test:comp-stage-boards.
 *
 *   node scripts/build-openers.mjs [days=4]          stored ranked boards (D1, SELECT only, about a minute)
 *   node scripts/build-openers.mjs --from <file>     boards saved as [[region, place, level, label, [[champId, stars]]]]
 *
 * Counted: boards that ended at level 5 or lower, hold no 3★ (a reroll, not an opener) and carry a "live-" label, i.e.
 * match no listed comp. Units of 1–2 gold only.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/data/openers-set19.json');
const MIN_SHARE = 3;
const HOUR = 3_600_000;
const run = promisify(execFile);

/** Boards of (from, to]; a window too big for one D1 query is split in two */
async function boardsBetween(from, to, depth = 0) {
  const at = (i) => `json_extract(v.value,'$[${i}]')`;
  const sql =
    `SELECT m.region AS r, ${at(2)} AS p, ${at(3)} AS l, ${at(6)} AS c, ${at(9)} AS u FROM matches m ` +
    `JOIN match_boards b ON b.match_id=m.match_id, json_each(substr(b.boards_json,4)) v ` +
    `WHERE m.tft_set_number=19 AND m.queue_id=1100 AND m.game_datetime>${from} AND m.game_datetime<=${to} ` +
    `AND b.boards_json LIKE 'j2:%' AND ${at(3)}<=5`;
  try {
    const { stdout } = await run('npx', ['wrangler', 'd1', 'execute', 'metatft-db', '--remote', '--json', '--command', sql], { cwd: ROOT, maxBuffer: 1 << 28 });
    return JSON.parse(stdout)[0].results.map((x) => [x.r, x.p, x.l, x.c, JSON.parse(x.u).filter((u) => u[5] !== 1).map((u) => [u[0], u[2]])]);
  } catch (error) {
    if (depth === 2) throw error;
    const mid = Math.floor((from + to) / 2);
    return [...(await boardsBetween(from, mid, depth + 1)), ...(await boardsBetween(mid, to, depth + 1))];
  }
}

async function fetchBoards(days) {
  const now = Date.now();
  const windows = Array.from({ length: days * 24 }, (_, i) => [now - (i + 1) * HOUR, now - i * HOUR]);
  const out = [];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let w = windows.pop(); w; w = windows.pop()) out.push(...(await boardsBetween(...w)));
    })
  );
  return out;
}

const [first, file] = process.argv.slice(2);
const boards = first === '--from' ? JSON.parse(fs.readFileSync(file, 'utf8')) : await fetchBoards(Number(first ?? 4));
const cost = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/tft-set19.json'), 'utf8')).champions.map((c) => [c.apiName, c.cost]));

const count = new Map();
let used = 0;
for (const [, , level, label, units] of boards) {
  if (level > 5 || !String(label).startsWith('live-') || units.length < 4 || units.some((u) => u[1] === 3)) continue;
  used++;
  for (const id of new Set(units.map((u) => u[0]))) if (cost.get(id) <= 2) count.set(id, (count.get(id) ?? 0) + 1);
}
if (used < 500) throw new Error(`only ${used} boards: too few to say what players open with`);
const share = [...count]
  .map(([id, n]) => [id, Math.round((1000 * n) / used) / 10])
  .filter(([, s]) => s >= MIN_SHARE)
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
fs.writeFileSync(OUT, `${JSON.stringify({ set: 19, updated: new Date().toISOString().slice(0, 10), boards: used, share: Object.fromEntries(share) }, null, 2)}\n`);
console.log(`${used} boards, ${share.length} units -> ${path.relative(process.cwd(), OUT)}`);
