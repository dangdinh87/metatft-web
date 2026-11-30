// Publishes the reviewed Set 19 PBE champion art (src/lib/champion-assets/pbe-manifest.json) as
// self-hosted WebP under public/art/champion-assets/, so production shows real Set 19 art until
// the live manifest takes over at launch. Sources are the pinned CommunityDragon PBE paths already
// reviewed in the manifest; nothing else is fetched.
//   node scripts/publish-pbe-champion-art.mjs          (downloads missing files, rewrites URLs)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const manifestPath = 'src/lib/champion-assets/pbe-manifest.json';
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'pbe-art-'));
const bySource = new Map();
let fetched = 0;

for (const entry of manifest.entries) {
  if (!entry.sourceUrl.startsWith('https://explore.communitydragon.org/tft/')) throw new Error(`unexpected source ${entry.sourceUrl}`);
  // sha256 names the published WebP (what the registry and assets:validate check); sourceSha256
  // keeps the digest of the reviewed source PNG
  const dir = `/art/champion-assets/${entry.setNumber}/${entry.patch}/${entry.channel}/${entry.sourceVersion}`;
  const current = entry.url?.startsWith(dir) ? join('public', entry.url) : '';
  if (!current || !existsSync(current)) {
    let png = bySource.get(entry.sourceUrl);
    if (!png) {
      const res = await fetch(entry.sourceUrl, { redirect: 'error', signal: AbortSignal.timeout(25_000) });
      if (!res.ok || !String(res.headers.get('content-type')).startsWith('image/')) throw new Error(`${res.status} ${entry.sourceUrl}`);
      png = join(tmp, `${bySource.size}.png`);
      writeFileSync(png, Buffer.from(await res.arrayBuffer()));
      bySource.set(entry.sourceUrl, png);
      fetched += 1;
    }
    const tmpOut = join(tmp, 'out.webp');
    execFileSync('cwebp', ['-quiet', '-q', '88', '-alpha_q', '100', png, '-o', tmpOut]);
    const bytes = readFileSync(tmpOut);
    entry.sha256 = createHash('sha256').update(bytes).digest('hex');
    entry.url = `${dir}/${entry.sha256}.webp`;
    mkdirSync(dirname(join('public', entry.url)), { recursive: true });
    writeFileSync(join('public', entry.url), bytes);
  }
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
rmSync(tmp, { recursive: true, force: true });
console.log(`✓ ${manifest.entries.length} entries, ${fetched} sources downloaded`);
