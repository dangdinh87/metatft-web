/**
 * Photographs /cheat-sheet for its "Tải ảnh" buttons: public/cheat-sheet/tft-set-<set>-patch-<patch>-<wide|tall>-<vi|en>.jpg
 *
 *   npx vite --port 5199          (this worktree)
 *   node scripts/build-cheat-sheet-images.mjs [http://127.0.0.1:5199]
 *
 * Run after CHEAT_SHEET_PATCH changes in src/lib/cheat-sheet/cheat-sheet-data.ts; test:cheat-sheet fails while the
 * four pictures of the current patch are missing. Needs Google Chrome; talks to it over its DevTools port, no package.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.argv[2] ?? 'http://127.0.0.1:5199';
const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public/cheat-sheet');
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const data = fs.readFileSync(path.join(ROOT, 'src/lib/cheat-sheet/cheat-sheet-data.ts'), 'utf8');
const set = /CHEAT_SHEET_SET = (\d+)/.exec(data)[1];
const patch = /CHEAT_SHEET_PATCH = '([\d.]+)'/.exec(data)[1];
// Page width in CSS px and pixels per CSS px: about 2,000 px wide for a screen, 1,080 px for a phone
const SHAPES = { wide: { width: 1320, scale: 1.6 }, tall: { width: 540, scale: 2 } };

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cheat-sheet-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  const [target] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id); };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++id, (d) => (d.error ? reject(new Error(`${method}: ${d.error.message}`)) : resolve(d.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
  const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

  fs.mkdirSync(OUT, { recursive: true });
  for (const lang of ['vi', 'en']) {
    for (const [shape, { width, scale }] of Object.entries(SHAPES)) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 1400, deviceScaleFactor: scale, mobile: false });
      await send('Page.navigate', { url: `${BASE}${lang === 'vi' ? '' : '/en'}/cheat-sheet#all` });
      let box = null;
      for (let i = 0; i < 60 && !box; i++) {
        await sleep(300);
        box = await run(`(async () => {
          const el = document.querySelector('[data-cheat-sheet]');
          if (!el) return null;
          document.documentElement.dataset.capture = '';
          // The topic column is narrower than the picture: take the full page width while photographing
          Object.assign(el.style, { position: 'absolute', left: '0', top: '0', width: innerWidth > 700 ? '1160px' : '516px', zIndex: '9999' });
          document.body.append(el);
          // Floating controls (bottom bar, assistant, report button) would land on the picture
          for (const n of document.querySelectorAll('body *')) if (getComputedStyle(n).position === 'fixed') n.style.visibility = 'hidden';
          await document.fonts.ready;
          // A blocked font file (a worktree with linked node_modules) would photograph the fallback font
          if ([...document.fonts].some((f) => f.status === 'error')) return null;
          const imgs = [...el.querySelectorAll('img')].filter((i) => i.getClientRects().length);
          if (imgs.length < 60 || imgs.some((i) => !i.complete || !i.naturalWidth)) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
        })()`);
      }
      if (!box) throw new Error(`${lang} ${shape}: the sheet, a font or one of its icons did not load`);
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88, captureBeyondViewport: true, clip: { ...box, scale: 1 } });
      const file = path.join(OUT, `tft-set-${set}-patch-${patch.replace('.', '-')}-${shape}-${lang}.jpg`);
      fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
      console.log(path.relative(ROOT, file), Math.round(box.width * scale), '×', Math.round(box.height * scale), `${Math.round(fs.statSync(file).size / 1024)} KB`);
    }
  }
  ws.close();
} finally {
  chrome.kill();
  await sleep(500);
  fs.rmSync(profile, { recursive: true, force: true });
}
