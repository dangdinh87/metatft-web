// Release gates (audit 10/12/2026 P1-7, P1-5, P2-8, P3-27, P3-29): test:all runner, manual-deploy guard,
// CI migration gate, Worker version annotations, post-deploy smoke test, static asset cache headers.
// Shell scripts run against a fake `git` on PATH, the smoke test against a local HTTP server: nothing here
// touches the real repository state or the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const script = (name: string) => path.join(ROOT, 'scripts', name);
assert.ok(fs.existsSync(script('run-all-tests.mjs')), 'run from the repo root');

const tmp = (prefix: string) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

/**
 * A `git` that answers from env: FAKE_STATUS (porcelain text), FAKE_HEAD / FAKE_MAIN (rev-parse),
 * FAKE_FETCH_FAIL=1, FAKE_HAS_BEFORE=1 (cat-file), FAKE_FETCH_OK=1 (fetch makes the commit appear),
 * FAKE_DIFF (diff --name-only output), FAKE_DIFF_FAIL=1. FAKE_DIR holds its state.
 */
function fakeGitDir(): string {
  const dir = tmp('fake-git-');
  fs.writeFileSync(
    path.join(dir, 'git'),
    `#!/bin/bash
case "$1" in
  status) printf '%s' "\${FAKE_STATUS:-}" ;;
  fetch)
    [ -n "\${FAKE_FETCH_FAIL:-}" ] && exit 128
    [ -n "\${FAKE_FETCH_OK:-}" ] && touch "\${FAKE_DIR}/fetched"
    exit 0 ;;
  rev-parse)
    if [ "$2" = "HEAD" ]; then echo "\${FAKE_HEAD:-}"; else echo "\${FAKE_MAIN:-}"; fi ;;
  cat-file)
    [ -n "\${FAKE_HAS_BEFORE:-}" ] || [ -f "\${FAKE_DIR}/fetched" ] ;;
  diff)
    [ -n "\${FAKE_DIFF_FAIL:-}" ] && exit 128
    printf '%s' "\${FAKE_DIFF:-}" ;;
  *) exit 0 ;;
esac
`,
    { mode: 0o755 }
  );
  return dir;
}

function runBash(file: string, args: string[], env: Record<string, string>) {
  const bin = fakeGitDir();
  const res = spawnSync('bash', [file, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env, FAKE_DIR: bin, PATH: `${bin}:${process.env.PATH}` },
  });
  fs.rmSync(bin, { recursive: true, force: true });
  return { status: res.status, stdout: res.stdout.trim(), stderr: res.stderr };
}

// ---------------------------------------------------------------------------
// test:all
// ---------------------------------------------------------------------------

test('test:all lists every test:* script of package.json but itself', () => {
  const res = spawnSync(process.execPath, [script('run-all-tests.mjs'), '--list'], { encoding: 'utf8' });
  assert.equal(res.status, 0);
  const listed = res.stdout.trim().split('\n');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['test:all'], 'node scripts/run-all-tests.mjs');
  assert.deepEqual(listed, Object.keys(pkg.scripts).filter((n) => n.startsWith('test:') && n !== 'test:all'));
  // The phrasebook coverage gate (P2-8) and this file are part of it
  assert.ok(listed.includes('test:phrasebook'));
  assert.ok(listed.includes('test:release-gates'));
});

test('test:all runs in order and stops at the first failing suite with its exit code', () => {
  const dir = tmp('test-all-');
  try {
    const mark = (name: string) => `node -e "require('fs').writeFileSync('${name}.ran', '')"`;
    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({ scripts: { 'test:a': mark('a'), build: mark('build'), 'test:b': 'node -e "process.exit(3)"', 'test:c': mark('c'), 'test:all': 'x' } })
    );
    const res = spawnSync(process.execPath, [script('run-all-tests.mjs'), '--root', dir], { encoding: 'utf8' });
    assert.equal(res.status, 3);
    assert.ok(fs.existsSync(path.join(dir, 'a.ran')));
    assert.ok(!fs.existsSync(path.join(dir, 'c.ran')), 'nothing runs after a failure');
    assert.ok(!fs.existsSync(path.join(dir, 'build.ran')), 'only test:* scripts');
    assert.match(res.stderr, /test:b failed \(exit 3/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Manual deploy guard (scripts/deploy.sh)
// ---------------------------------------------------------------------------

/** deploy-guard.sh cds to its parent folder: run a copy inside a temp "repo". */
function guard(env: Record<string, string>) {
  const repo = tmp('deploy-guard-');
  fs.mkdirSync(path.join(repo, 'scripts'));
  fs.copyFileSync(script('deploy-guard.sh'), path.join(repo, 'scripts', 'deploy-guard.sh'));
  try {
    return runBash(path.join(repo, 'scripts', 'deploy-guard.sh'), [], env);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
}

const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);

test('deploy guard: a clean tree at origin/main passes', () => {
  const res = guard({ FAKE_HEAD: SHA_A, FAKE_MAIN: SHA_A });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /clean tree at origin\/main aaaaaaaaaaaa/);
});

test('deploy guard: refuses a dirty tree, another commit, or no way to check', () => {
  const dirty = guard({ FAKE_STATUS: ' M src/a.ts\n?? src/new.ts', FAKE_HEAD: SHA_A, FAKE_MAIN: SHA_A });
  assert.equal(dirty.status, 1);
  assert.match(dirty.stderr, /2 uncommitted or untracked file/);
  assert.match(dirty.stderr, /ALLOW_UNSAFE_DEPLOY=1/);
  const behind = guard({ FAKE_HEAD: SHA_A, FAKE_MAIN: SHA_B });
  assert.equal(behind.status, 1);
  assert.match(behind.stderr, /HEAD aaaaaaaaaaaa is not origin\/main bbbbbbbbbbbb/);
  const offline = guard({ FAKE_FETCH_FAIL: '1', FAKE_HEAD: SHA_A, FAKE_MAIN: SHA_A });
  assert.equal(offline.status, 1);
  assert.match(offline.stderr, /could not fetch origin\/main/);
});

test('deploy guard: ALLOW_UNSAFE_DEPLOY=1 is the explicit way around it', () => {
  const res = guard({ ALLOW_UNSAFE_DEPLOY: '1', FAKE_STATUS: ' M src/a.ts', FAKE_HEAD: SHA_A, FAKE_MAIN: SHA_B });
  assert.equal(res.status, 0);
  assert.match(res.stderr, /skipping/);
});

test('deploy.sh: guard before the build, version tagged with the commit', () => {
  const sh = fs.readFileSync(script('deploy.sh'), 'utf8');
  const at = (s: string) => sh.indexOf(s);
  assert.ok(at('bash scripts/deploy-guard.sh') > 0);
  assert.ok(at('bash scripts/deploy-guard.sh') < at('npm run build'), 'guard runs before anything is built');
  assert.match(sh, /npx wrangler deploy --tag "\$TAG" --message "\$MESSAGE"/);
});

// ---------------------------------------------------------------------------
// Worker version annotations
// ---------------------------------------------------------------------------

test('version message: commit subject cut to 100 bytes on whole characters; tag is the short SHA', () => {
  const meta = (...args: string[]) => spawnSync(process.execPath, [script('worker-version-meta.mjs'), ...args], { encoding: 'utf8' });
  assert.equal(meta('message', '--subject', 'fix(news):   short\n subject').stdout, 'fix(news): short subject');
  assert.equal(meta('message', '--subject', 'x'.repeat(150)).stdout, 'x'.repeat(100));
  const vi = 'fix(news): bài vá nhỏ giữ bản cũ tới khi viết xong, Telegram chỉ báo khi có bài mới thật sự';
  const out = meta('message', '--subject', vi).stdout;
  assert.ok(Buffer.byteLength(out) <= 100, `${Buffer.byteLength(out)} bytes`);
  assert.ok(vi.startsWith(out) && out.length > 40);
  assert.doesNotMatch(out, /�/);
  assert.match(meta('tag').stdout, /^[0-9a-f]{12}(-dirty)?$/);
  assert.equal(meta('nope').status, 2);
});

// ---------------------------------------------------------------------------
// CI: D1 migrations only when migrations/ changed
// ---------------------------------------------------------------------------

test('migrations gate: skips only when the pushed range provably has no migration change', () => {
  const run = (before: string, env: Record<string, string> = {}) => runBash(script('ci-migrations-needed.sh'), [before, 'HEAD'], env);
  // Manual run / new branch: no range
  assert.equal(run('').stdout, 'true');
  assert.equal(run('0'.repeat(40)).stdout, 'true');
  // Known commit, nothing under migrations/
  const skip = run(SHA_A, { FAKE_HAS_BEFORE: '1' });
  assert.equal(skip.stdout, 'false');
  assert.match(skip.stderr, /no change under migrations\/ since aaaaaaaaaaaa: skip/);
  // A new migration file
  const changed = run(SHA_A, { FAKE_HAS_BEFORE: '1', FAKE_DIFF: 'migrations/0016_new.sql\n' });
  assert.equal(changed.stdout, 'true');
  assert.match(changed.stderr, /0016_new\.sql/);
  // Shallow checkout: fetched on demand; a force push (commit gone) or a git error applies
  assert.equal(run(SHA_A, { FAKE_FETCH_OK: '1' }).stdout, 'false');
  assert.equal(run(SHA_A, { FAKE_FETCH_FAIL: '1' }).stdout, 'true');
  assert.equal(run(SHA_A, { FAKE_HAS_BEFORE: '1', FAKE_DIFF_FAIL: '1' }).stdout, 'true');
});

// ---------------------------------------------------------------------------
// CI workflow wiring
// ---------------------------------------------------------------------------

test('CI: tests gate the deploy; migrations, tag and smoke use the scripts above', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/ci-cd.yml'), 'utf8');
  const [check, deploy] = yml.split(/\n {2}deploy:\n/);
  assert.ok(deploy, 'deploy job found');
  assert.match(check, /run: npm run test:all/);
  assert.ok(check.indexOf('npm run test:all') < check.indexOf('npx vite build'));
  assert.match(deploy, /needs: check/);
  assert.match(deploy, /bash scripts\/ci-migrations-needed\.sh "\$BEFORE" HEAD/);
  // Only an explicit "false" skips: an empty output (script missing) still applies
  assert.match(deploy, /if: steps\.migrations\.outputs\.needed != 'false'\n\s+run: npx wrangler d1 migrations apply metatft-db --remote/);
  assert.match(deploy, /npx wrangler deploy --tag "\$TAG" --message "\$MESSAGE"/);
  assert.match(deploy, /run: node scripts\/ci-smoke\.mjs https:\/\/metatft\.cc/);
  // The migration range starts at what is live (last successful run on main), not the previous push:
  // a migration from a failed or cancelled run must still be applied
  assert.match(deploy, /BEFORE: \$\{\{ steps\.live\.outputs\.sha \}\}/);
  assert.doesNotMatch(yml, /\$\{\{ github\.event\.before \}\}/);
  assert.match(deploy, /actions\/workflows\/ci-cd\.yml\/runs\?branch=main&status=success/);
  // The Telegram ping is its own job after both, so a failed test gate (deploy skipped) is reported too
  const [deployJob, notify] = deploy.split(/\n {2}notify:\n/);
  assert.ok(notify, 'notify job found');
  assert.doesNotMatch(deployJob, /api\.telegram\.org/);
  assert.match(notify, /needs: \[check, deploy\]/);
  assert.match(notify, /if: always\(\) && /);
  assert.match(notify, /CHECK_RESULT: \$\{\{ needs\.check\.result \}\}/);
  assert.match(notify, /api\.telegram\.org/);
});

// ---------------------------------------------------------------------------
// Post-deploy smoke test
// ---------------------------------------------------------------------------

type Route = { status: number; body: string; type?: string };

/** Serves `routes` (a function of path and hit count); runs the smoke script against it. */
async function smoke(routes: (p: string, hit: number) => Route) {
  const hits = new Map<string, number>();
  const server = http.createServer((req, res) => {
    const p = (req.url ?? '/').split('?')[0];
    const hit = (hits.get(p) ?? 0) + 1;
    hits.set(p, hit);
    const r = routes(p, hit);
    res.writeHead(r.status, { 'content-type': r.type ?? (p.startsWith('/api/') ? 'application/json' : 'text/html') });
    res.end(r.body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await new Promise<{ code: number; stdout: string; hits: Map<string, number> }>((resolve) => {
      execFile(
        process.execPath,
        [script('ci-smoke.mjs'), `http://127.0.0.1:${port}`],
        { env: { ...process.env, SMOKE_TRIES: '2', SMOKE_RETRY_MS: '0', SMOKE_TIMEOUT_MS: '5000' } },
        (err, stdout) => resolve({ code: err ? Number((err as { code?: number }).code ?? 1) : 0, stdout, hits })
      );
    });
  } finally {
    server.close();
  }
}

const page = (p: string): Route | null => (['/', '/champions'].includes(p) ? { status: 200, body: '<!doctype html>' } : p === '/api/status' ? { status: 200, body: '{"ok":true}' } : null);

test('smoke: pages 200 and a healthy /api/health pass quietly', async () => {
  const r = await smoke((p) => page(p) ?? (p === '/api/health' ? { status: 200, body: '{"ok":true,"newestMatchAgeMin":4}' } : { status: 404, body: '' }));
  assert.equal(r.code, 0, r.stdout);
  assert.match(r.stdout, /health: \{"ok":true,"newestMatchAgeMin":4\}/);
  assert.doesNotMatch(r.stdout, /::(warning|error)/);
});

test('smoke: ok:false is a warning annotation, not a failed deploy', async () => {
  const r = await smoke((p) => page(p) ?? { status: 200, body: JSON.stringify({ ok: false, problems: ['newest match 7 h old\n100% stale'] }) });
  assert.equal(r.code, 0, r.stdout);
  const warning = r.stdout.split('\n').find((l) => l.startsWith('::warning'));
  assert.ok(warning, r.stdout);
  assert.match(warning!, /^::warning title=metatft\.cc health ok:false::Deploy is up, but \/api\/health reports a problem: /);
  // % is escaped (%25) so GitHub does not read it as an escape of its own; the summary is one line
  assert.match(warning!, /7 h old\\n100%25 stale/);
});

test('smoke: /api/health must be 200 JSON with a boolean ok', async () => {
  const html = await smoke((p) => page(p) ?? { status: 200, body: '<!doctype html>', type: 'text/html' });
  assert.equal(html.code, 1);
  assert.match(html.stdout, /::error title=Health check::.*\/api\/health is not JSON with a boolean "ok"/);
  const missing = await smoke((p) => page(p) ?? { status: 404, body: '{"error":"not found"}' });
  assert.equal(missing.code, 1);
  assert.match(missing.stdout, /::error title=Health check::.*\/api\/health answered 404/);
  assert.equal(missing.hits.get('/api/health'), 2, 'retried before failing');
  const noOk = await smoke((p) => page(p) ?? { status: 200, body: '{"status":"fine"}' });
  assert.equal(noOk.code, 1);
});

test('smoke: a broken page fails; a cold first answer is retried', async () => {
  const broken = await smoke((p) => (p === '/champions' ? { status: 500, body: 'x' } : page(p) ?? { status: 200, body: '{"ok":true}' }));
  assert.equal(broken.code, 1);
  assert.match(broken.stdout, /::error title=Smoke test::.*\/champions answered 500/);
  const cold = await smoke((p, hit) => (hit === 1 ? { status: 503, body: '' } : page(p) ?? { status: 200, body: '{"ok":true}' }));
  assert.equal(cold.code, 0, cold.stdout);
});

// ---------------------------------------------------------------------------
// Static asset cache headers (public/_headers)
// ---------------------------------------------------------------------------

/** _headers as ordered rules: path pattern → header lines. */
function headerRules(): Array<{ pattern: string; lines: string[] }> {
  const rules: Array<{ pattern: string; lines: string[] }> = [];
  for (const raw of fs.readFileSync(path.join(ROOT, 'public/_headers'), 'utf8').split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (/^\S/.test(raw)) rules.push({ pattern: raw.trim(), lines: [] });
    else rules[rules.length - 1].lines.push(raw.trim());
  }
  return rules;
}

test('_headers: hashed champion art is immutable for a year, /tft icons cached a day', () => {
  const rules = headerRules();
  const idx = (p: string) => rules.findIndex((r) => r.pattern === p);
  const art = idx('/art/*');
  const champ = idx('/art/champion-assets/*');
  assert.ok(art >= 0 && champ > art, 'champion art rule comes after /art/* (later rules can detach earlier values)');
  assert.deepEqual(rules[champ].lines, ['! Cache-Control', 'Cache-Control: public, max-age=31536000, immutable']);
  // Immutable is only safe because every file there is named by its content hash
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(d, e.name));
      else files.push(e.name);
    }
  };
  walk(path.join(ROOT, 'public/art/champion-assets'));
  assert.ok(files.length > 0);
  for (const f of files) assert.match(f, /^[a-f0-9]{64}\.(webp|png|jpe?g)$/, `public/art/champion-assets/…/${f} is not content-addressed`);
  // /tft names carry no hash: cached, never immutable
  const tft = rules[idx('/tft/*')];
  assert.ok(tft, '/tft/* rule');
  assert.equal(tft.lines[0], 'Cache-Control: public, max-age=86400, stale-while-revalidate=604800');
  // Served without the Worker, so its security headers are written here
  assert.match(fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8'), /"!\/tft\/\*"/);
  for (const h of ['X-Frame-Options: DENY', 'Referrer-Policy: ', "Content-Security-Policy: frame-ancestors 'none'"]) {
    assert.ok(tft.lines.some((l) => l.startsWith(h)), `/tft/* ${h}`);
  }
  // Vite's hashed bundle keeps its year
  assert.deepEqual(rules[idx('/assets/*')].lines, ['Cache-Control: public, max-age=31536000, immutable']);
});
