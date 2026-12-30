#!/usr/bin/env node
/**
 * Refreshes src/data/comp-match-lineups-set19.json: the lineups boards are matched against when a seeded comp
 * (meta-comps-set19.json) is no longer what players field under that id (archetype-signature-match.ts).
 *
 *   node scripts/build-comp-match-lineups.mjs                    list every comp's overlap with its seed, write nothing
 *   node scripts/build-comp-match-lineups.mjs <id> [<id> ...]    write the live lineups of these comps, keep the others
 *   --drop <id>[,<id>]                                           seeds that take no boards (default: keep the file's list)
 *   --from <file.json>                                           a saved /api/tft/comps response instead of the site
 *
 * Do not refresh every comp at once: replay stored boards first and keep only the ids that help (26/12/2026: all of
 * them made it worse, Pentakill Mordekaiser alone took half of the Kayle boards).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/data');
const OUT = path.join(DATA, 'comp-match-lineups-set19.json');
const args = process.argv.slice(2);
const at = args.indexOf('--from');
const from = at >= 0 ? args.splice(at, 2)[1] : null;
const dropAt = args.indexOf('--drop');
const drop = dropAt >= 0 ? args.splice(dropAt, 2)[1].split(',') : null;

const body = from
  ? JSON.parse(fs.readFileSync(from, 'utf8'))
  : await fetch('https://metatft.cc/api/tft/comps?region=GLOBAL').then((r) => {
      if (!r.ok) throw new Error(`comps API: HTTP ${r.status}`);
      return r.json();
    });
const live = Array.isArray(body) ? body : body.comps;
const seeds = new Map(JSON.parse(fs.readFileSync(path.join(DATA, 'meta-comps-set19.json'), 'utf8')).map((c) => [c.id, c]));

if (args.length === 0) {
  for (const c of [...live].sort((a, b) => b.pickRate - a.pickRate)) {
    const seed = seeds.get(c.id);
    const own = new Set((seed?.units ?? []).map((u) => u.champId));
    const same = c.units.filter((u) => own.has(u.champId)).length;
    console.log(`${seed ? `${same}/${c.units.length}` : 'none'}\t${c.pickRate}%\t${c.name}\t${c.id}`);
  }
  process.exit(0);
}

const old = JSON.parse(fs.readFileSync(OUT, 'utf8'));
const comps = { ...old.comps };
for (const id of args) {
  const c = live.find((x) => x.id === id);
  if (!c) throw new Error(`${id} is not on the live list`);
  // No emblem: a template holding one only takes boards that hold one
  comps[id] = c.units.map(({ champId, row, col, stars, items }) => ({
    champId,
    row,
    col,
    stars,
    items: (items ?? []).filter((i) => !/_Emblem/i.test(i)),
  }));
}
const dropped = drop ?? old.dropped;
const day = new Date().toISOString().slice(0, 10);
fs.writeFileSync(OUT, `${JSON.stringify({ set: 19, updated: day, dropped, apart: old.apart, requires: old.requires, leads: old.leads, comps }, null, 2)}\n`);
console.log(`${Object.keys(comps).length} lineups -> ${path.relative(process.cwd(), OUT)}`);
