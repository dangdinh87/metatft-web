#!/usr/bin/env node
// Bundles dev/local.ts (or the script named first) and runs it: node dev/run.mjs [--once]
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const admin = join(dirname(fileURLToPath(import.meta.url)), '..');
const outfile = join(admin, '.data/local.mjs');
await build({ entryPoints: [join(admin, 'dev/local.ts')], outfile, bundle: true, platform: 'node', format: 'esm', target: 'node24', logLevel: 'warning', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', outfile, ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, ADMIN_DIR: admin } });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 0));
