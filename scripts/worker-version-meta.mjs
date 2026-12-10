#!/usr/bin/env node
/**
 * Annotations for `wrangler deploy --tag … --message …` (CI and scripts/deploy.sh), so
 * `npx wrangler versions list` tells which commit each Worker version is (audit P3-27: matching a version
 * to a SHA was only possible through the Telegram deploy ping).
 *
 *   node scripts/worker-version-meta.mjs tag        12-character commit SHA, "-dirty" when the tree has changes
 *   node scripts/worker-version-meta.mjs message    commit subject, cut to 100 bytes on a character boundary
 *   … message --subject "text"                      the same for a given subject (tests)
 *
 * Cloudflare caps a version tag at 25 characters and its message at 100; a longer one would fail the deploy.
 */
import { execFileSync } from 'node:child_process';

const MAX_MESSAGE_BYTES = 100;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

/** Whole characters only: a Vietnamese subject must not end in half a UTF-8 sequence. */
function clipBytes(text, max) {
  const chars = Array.from(text.replace(/\s+/g, ' ').trim());
  while (chars.length && Buffer.byteLength(chars.join('')) > max) chars.pop();
  return chars.join('').trim();
}

const [what, flag, value] = process.argv.slice(2);
if (what === 'tag') {
  const dirty = git('status', '--porcelain', '--untracked-files=normal') !== '';
  process.stdout.write(`${git('rev-parse', '--short=12', 'HEAD')}${dirty ? '-dirty' : ''}`);
} else if (what === 'message') {
  const subject = flag === '--subject' ? value ?? '' : git('log', '-1', '--format=%s');
  process.stdout.write(clipBytes(subject, MAX_MESSAGE_BYTES));
} else {
  console.error('usage: worker-version-meta.mjs tag | message [--subject text]');
  process.exit(2);
}
