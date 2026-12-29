/**
 * The admin on this computer: same pages and same collectors as the Worker, numbers in a local file, open to this
 * computer only. Started by dev/run.mjs. Needs CF_API_TOKEN and CF_ACCOUNT_ID in the environment.
 *   ADMIN_DATA  folder with admin.db and the files other scripts leave (google.json, wallet.json, patch.json, videos/)
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { createApp } from '../server/app';
import { collectDue } from '../server/collect';
import { importGoogle, importPatch, importVideos, importWallet } from '../server/import';
import { fileDb, liveSiteDb } from './node-db';
import { push } from './push';

const admin = process.env.ADMIN_DIR!;
const data = process.env.ADMIN_DATA ?? join(admin, '.data');
const port = Number(process.env.PORT ?? 5260);
const once = process.argv.includes('--once');
const pushing = process.argv.includes('--push');
const db = fileDb(join(data, 'admin.db'), admin);
const site = liveSiteDb(join(admin, '..'));
const cf = { token: process.env.CF_API_TOKEN ?? '', account: process.env.CF_ACCOUNT_ID ?? '' };

const seen = new Map<string, number>();
/** Reads a file only when it changed since the last look */
async function changed(path: string, load: (json: never) => Promise<unknown>) {
  if (!existsSync(path)) return;
  const { mtimeMs } = statSync(path);
  if (seen.get(path) === mtimeMs) return;
  await load(JSON.parse(readFileSync(path, 'utf8')) as never);
  seen.set(path, mtimeMs);
}
async function importFiles() {
  await changed(join(data, 'google.json'), (j) => importGoogle(db, j));
  await changed(join(data, 'wallet.json'), (j) => importWallet(db, j));
  await changed(join(data, 'patch.json'), (j) => importPatch(db, j));
  const videos = process.env.ADMIN_VIDEOS;
  if (videos && existsSync(videos)) {
    const files = readdirSync(videos).filter((f) => /^\d{4}-\d\d-\d\dT\d+\.json$/.test(f)).sort();
    if (files.length && seen.get('videos') !== files.length) {
      await importVideos(db, files.map((f) => JSON.parse(readFileSync(join(videos, f), 'utf8'))));
      seen.set('videos', files.length);
    }
  }
}
let busy = false;
async function refresh(force = false) {
  if (busy) return;
  busy = true;
  try {
    await importFiles();
    const done = await collectDue({ db, site, cf }, Date.now(), force);
    if (done.length) console.log(new Date().toLocaleTimeString('vi-VN'), 'đã đọc:', done.join(', '));
  } catch (e) {
    console.error('Không thu được số:', e instanceof Error ? e.message : e);
  } finally {
    busy = false;
  }
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
if (pushing) {
  await importFiles();
  console.log(`Đã gửi ${await push(db, admin, data)} lệnh lên admin.metatft.cc`);
} else if (once) {
  await refresh();
} else {
  const app = createApp({
    db: () => db,
    // Another site open in the same browser must not read this through a name that points at 127.0.0.1
    allow: async (req) => (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(new URL(req.url).host) ? null : 'Chỉ mở được trên máy này.'),
  });
  app.get('*', (c) => {
    const path = normalize(new URL(c.req.url).pathname);
    const file = join(admin, 'dist', path);
    const hit = extname(path) && existsSync(file) ? file : join(admin, 'dist/index.html');
    if (!existsSync(hit)) return c.text('Chưa dựng giao diện: chạy "npm run build" trong thư mục admin.', 503);
    return c.body(new Uint8Array(readFileSync(hit)), 200, { 'content-type': TYPES[extname(hit)] ?? 'application/octet-stream', 'cache-control': path.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' });
  });
  createServer(async (req, res) => {
    const answer = await app.fetch(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers as Record<string, string> }));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
  }).listen(port, '127.0.0.1', () => console.log(`Trang quản trị: http://localhost:${port}`));
  void refresh();
  setInterval(() => void refresh(), 5 * 60_000);
}
