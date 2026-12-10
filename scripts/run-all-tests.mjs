#!/usr/bin/env node
/**
 * `npm run test:all`: every `test:*` script of package.json, one after the other, stopping at the first
 * failure. It is the CI gate before a deploy (audit P1-7, 10/12/2026: CI ran typecheck/lint/build only, and
 * two suites stayed red on main through 88 deploys). New `test:*` scripts are picked up without editing this.
 *
 *   node scripts/run-all-tests.mjs           run them all (what `npm run test:all` does)
 *   node scripts/run-all-tests.mjs --list    print the script names it would run
 *   node scripts/run-all-tests.mjs --root d  use d/package.json (tests of this runner)
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const rootArg = args.indexOf('--root');
const ROOT = rootArg >= 0 ? path.resolve(args[rootArg + 1]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
// package.json order (the order they were added); test:all itself is not a suite
const names = Object.keys(pkg.scripts ?? {}).filter((n) => n.startsWith('test:') && n !== 'test:all');

if (args.includes('--list')) {
  console.log(names.join('\n'));
  process.exit(0);
}
if (!names.length) {
  console.error('test:all: no test:* scripts in package.json');
  process.exit(1);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const started = Date.now();
for (const [i, name] of names.entries()) {
  console.log(`\n▶ [${i + 1}/${names.length}] ${name}`);
  const t0 = Date.now();
  const res = spawnSync(npm, ['run', '-s', name], { cwd: ROOT, stdio: 'inherit' });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (res.status !== 0) {
    const why = res.error ? res.error.message : res.signal ? `signal ${res.signal}` : `exit ${res.status}`;
    console.error(`\n✗ test:all stopped: ${name} failed (${why}, ${secs} s). ${names.length - i - 1} suite(s) not run.`);
    process.exit(res.status || 1);
  }
  console.log(`✓ ${name} (${secs} s)`);
}
console.log(`\n✓ test:all: ${names.length} suites passed in ${((Date.now() - started) / 1000).toFixed(1)} s`);
