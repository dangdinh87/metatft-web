// Every English tx() phrase needs a translation in each locale phrasebook: tx() falls back to the English
// text, so a gap shows English UI copy on ko/ja/zh-tw/th/id/pt-br/es pages (SEO audit finding #4).
// Phrases come from scripts/extract-tx-phrases.mjs, the same collector the books are built with, so this
// test and `--build` / `--missing` always agree on what counts as a phrase.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PHRASEBOOK as ko } from '../src/lib/i18n/phrasebook/ko';
import { PHRASEBOOK as ja } from '../src/lib/i18n/phrasebook/ja';
import { PHRASEBOOK as zhTw } from '../src/lib/i18n/phrasebook/zh-tw';
import { PHRASEBOOK as th } from '../src/lib/i18n/phrasebook/th';
import { PHRASEBOOK as id } from '../src/lib/i18n/phrasebook/id';
import { PHRASEBOOK as ptBr } from '../src/lib/i18n/phrasebook/pt-br';
import { PHRASEBOOK as es } from '../src/lib/i18n/phrasebook/es';

const BOOKS: Record<string, Record<string, string>> = { ko, ja, 'zh-tw': zhTw, th, id, 'pt-br': ptBr, es };

/** English text of every tx() call in src/, via the extractor's `--out` mode (run from the repo root). */
function collectPhrases(): string[] {
  const script = path.resolve('scripts/extract-tx-phrases.mjs');
  assert.ok(fs.existsSync(script), `run from the repo root: ${script} not found`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tx-phrases-'));
  try {
    const out = path.join(dir, 'phrases.json');
    execFileSync(process.execPath, [script, '--out', out], { stdio: ['ignore', 'ignore', 'pipe'] });
    return Object.keys(JSON.parse(fs.readFileSync(out, 'utf8')) as Record<string, string>);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');

const phrases = collectPhrases();

test('the extractor finds the tx() phrases', () => {
  assert.ok(phrases.length > 100, `only ${phrases.length} phrases found`);
});

for (const [locale, book] of Object.entries(BOOKS)) {
  test(`phrasebook ${locale} translates every tx() phrase`, () => {
    // A blank entry is as bad as a missing one: tx() would render an empty string instead of English.
    const missing = phrases.filter((en) => !Object.hasOwn(book, en) || !book[en].trim());
    // A lost or renamed {placeholder} prints the raw braces or drops the value.
    const broken = phrases.filter((en) => Object.hasOwn(book, en) && book[en].trim() && placeholders(book[en]) !== placeholders(en));
    console.log(`${locale}: ${missing.length} missing, ${broken.length} placeholder mismatches (of ${phrases.length} phrases)`);
    assert.deepEqual(missing.slice(0, 10), [], `${locale}: ${missing.length} phrases without a translation (first 10 shown)`);
    assert.deepEqual(broken, [], `${locale}: translations with different {placeholders}`);
  });
}

test('the Worker renders /faq with the phrasebook translations (npm run i18n:phrases -- --faq)', () => {
  const faq = JSON.parse(fs.readFileSync(path.resolve('src/data/i18n/home-faq.json'), 'utf8')) as Record<string, Record<string, string>>;
  const source = fs.readFileSync(path.resolve('src/lib/seo/home-faq.ts'), 'utf8');
  for (const [locale, book] of Object.entries(BOOKS)) {
    const keys = Object.keys(faq[locale] ?? {});
    assert.ok(keys.length >= 25, `${locale}: ${keys.length} phrases`);
    for (const en of keys) {
      assert.equal(faq[locale][en], book[en], `${locale}: ${en}`);
      assert.ok(source.includes(en.slice(0, 40).replace(/'/g, "'")), `${en} is no longer on /faq`);
    }
  }
});
