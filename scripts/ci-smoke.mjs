#!/usr/bin/env node
/**
 * Post-deploy smoke test (CI deploy job). Plain Node, no dependencies.
 *
 *   node scripts/ci-smoke.mjs [base-url]         default https://metatft.cc
 *
 * - Pages and /api/status must answer 200 (5 tries, 5 s apart: right after a deploy the first requests can
 *   hit a cold or half-rolled-out Worker).
 * - /api/health must answer 200 with JSON carrying a boolean `ok` (audit P1-5: the old smoke test only read
 *   status codes, and /api/status is always ok:true). `ok: false` means stale data or a stuck cron, not a
 *   broken deploy: it becomes a GitHub warning annotation on the run and the deploy stays green.
 *
 * Env: SMOKE_TRIES (5), SMOKE_RETRY_MS (5000), SMOKE_TIMEOUT_MS (15000).
 */
const BASE = (process.argv[2] || process.env.SMOKE_BASE_URL || 'https://metatft.cc').replace(/\/+$/, '');
const TRIES = Number(process.env.SMOKE_TRIES) || 5;
const RETRY_MS = Number(process.env.SMOKE_RETRY_MS ?? 5000);
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS) || 15000;
const PAGES = ['/', '/champions', '/api/status'];
const HEALTH = '/api/health';

/** GitHub workflow-command text: %, CR and LF must be escaped or the annotation is cut. */
const annotation = (s) => String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path) {
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { 'user-agent': 'metatft-ci-smoke', accept: path.startsWith('/api/') ? 'application/json' : 'text/html' },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: res.status, text: await res.text() };
  } catch (err) {
    return { status: 0, text: '', error: err instanceof Error ? err.message : String(err) };
  }
}

/** First 200 within TRIES attempts, else the last answer. */
async function getWithRetries(path, accept = (r) => r.status === 200) {
  let last;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    last = await get(path);
    console.log(`${path} ${last.status || last.error} (attempt ${attempt})`);
    if (accept(last)) return last;
    if (attempt < TRIES) await sleep(RETRY_MS);
  }
  return last;
}

function parseHealth(text) {
  try {
    const body = JSON.parse(text);
    return body && typeof body === 'object' && typeof body.ok === 'boolean' ? body : null;
  } catch {
    return null;
  }
}

let failed = false;
for (const path of PAGES) {
  const res = await getWithRetries(path);
  if (res.status !== 200) {
    console.log(`::error title=Smoke test::${annotation(`${BASE}${path} answered ${res.status || res.error}`)}`);
    failed = true;
  }
}

const health = await getWithRetries(HEALTH, (r) => r.status === 200 && parseHealth(r.text) !== null);
const body = health.status === 200 ? parseHealth(health.text) : null;
if (!body) {
  const why = health.status !== 200 ? `answered ${health.status || health.error}` : 'is not JSON with a boolean "ok"';
  console.log(`::error title=Health check::${annotation(`${BASE}${HEALTH} ${why}`)}`);
  failed = true;
} else {
  const summary = JSON.stringify(body);
  console.log(`health: ${summary.slice(0, 1500)}`);
  if (!body.ok) {
    console.log(`::warning title=metatft.cc health ok:false::${annotation(`Deploy is up, but /api/health reports a problem: ${summary.slice(0, 600)}`)}`);
  }
}

process.exit(failed ? 1 : 0);
