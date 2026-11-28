#!/usr/bin/env node
/**
 * Self-hosted, right-sized WebP copies of the CommunityDragon art the UI shows most.
 *
 * CommunityDragon serves full-size PNGs: ~300 KB champion splashes, ~18 KB portraits, ~16 KB item
 * icons, cached for one hour. The UI shows portraits and icons at 32–56 px and splashes faded at
 * ≤560 px, so a comp list page pulled ~3 MB of PNG for what fits in ~300 KB of WebP. Sources are
 * Riot's own art on CommunityDragon (the URLs the dataset already uses).
 *
 *   node scripts/build-art-thumbs.mjs          # missing files only
 *   node scripts/build-art-thumbs.mjs --force  # rebuild all
 *
 * Writes public/art/{splash,tiles,square,items}/<key>.webp and src/data/local-art.json (the keys that
 * exist). In the browser, gameData.ts points tileIcon / squareIcon / item icons at the local file when
 * the manifest lists it; splashes go through lib/champ-splash.ts (with a fallback to the original).
 * Needs macOS `sips` (resize) and `cwebp` (brew install webp).
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SETS = ['src/data/tft-set18.json', 'src/data/tft-set19.json'];
const MANIFEST = path.join(ROOT, 'src/data/local-art.json');
const force = process.argv.includes('--force');

/** File-safe key for an apiName (item ids can carry odd characters). */
export const artKey = (apiName) => apiName.replace(/[^A-Za-z0-9_-]/g, '_');

const KINDS = {
  splash: { dir: 'public/art/splash', width: 640, quality: 55 },
  tiles: { dir: 'public/art/tiles', width: 112, quality: 72 },
  square: { dir: 'public/art/square', width: 128, quality: 70 },
  items: { dir: 'public/art/items', width: 96, quality: 78 },
};

const jobs = [];
const seen = new Set();
const add = (kind, apiName, url) => {
  if (!apiName || !url || !/^https:\/\/raw\.communitydragon\.org\//.test(url)) return;
  const id = `${kind}:${apiName}`;
  if (seen.has(id)) return;
  seen.add(id);
  jobs.push({ kind, key: artKey(apiName), url });
};
for (const file of SETS) {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  for (const c of data.champions || []) {
    add('splash', c.apiName, c.splashIcon);
    add('tiles', c.apiName, c.tileIcon);
    add('square', c.apiName, c.squareIcon);
  }
  for (const it of data.items || []) add('items', it.apiName, it.icon);
}

for (const k of Object.values(KINDS)) fs.mkdirSync(path.join(ROOT, k.dir), { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'art-'));
let made = 0;
let kept = 0;
const failed = [];
const queue = [...jobs];

async function worker() {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const spec = KINDS[job.kind];
    const dest = path.join(ROOT, spec.dir, `${job.key}.webp`);
    if (!force && fs.existsSync(dest)) {
      kept++;
      continue;
    }
    try {
      const res = await fetch(job.url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const src = path.join(tmp, `${job.kind}-${job.key}.png`);
      const mid = path.join(tmp, `${job.kind}-${job.key}-${spec.width}.png`);
      fs.writeFileSync(src, Buffer.from(await res.arrayBuffer()));
      execFileSync('sips', ['-s', 'format', 'png', '--resampleWidth', String(spec.width), src, '--out', mid], { stdio: 'ignore' });
      execFileSync('cwebp', ['-quiet', '-q', String(spec.quality), '-alpha_q', '90', '-m', '6', mid, '-o', dest]);
      made++;
    } catch (err) {
      failed.push(`${job.kind}/${job.key}: ${err.message}`);
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
fs.rmSync(tmp, { recursive: true, force: true });

// Manifest: keys present on disk per kind (sorted, so the diff stays readable)
const manifest = {};
for (const [kind, spec] of Object.entries(KINDS)) {
  manifest[kind] = fs
    .readdirSync(path.join(ROOT, spec.dir))
    .filter((f) => f.endsWith('.webp'))
    .map((f) => f.slice(0, -5))
    .sort();
}
fs.writeFileSync(MANIFEST, JSON.stringify(manifest) + '\n');

for (const [kind, spec] of Object.entries(KINDS)) {
  const dir = path.join(ROOT, spec.dir);
  const bytes = fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
  console.log(`${kind.padEnd(7)} ${String(manifest[kind].length).padStart(4)} files ${(bytes / 1024).toFixed(0).padStart(6)} KB`);
}
console.log(`made ${made}, kept ${kept}, failed ${failed.length}`);
for (const f of failed) console.log('  failed', f);
