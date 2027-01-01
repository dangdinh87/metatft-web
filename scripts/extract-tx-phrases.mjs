#!/usr/bin/env node
/**
 * Collects every tx('English', 'Tiếng Việt', …) call in src/ and maintains the phrasebooks.
 *
 *   node scripts/extract-tx-phrases.mjs --out phrases.json
 *       Writes { "<English>": "<Vietnamese>" } for all tx() calls (input for translators).
 *
 *   node scripts/extract-tx-phrases.mjs --build <dir-with-{locale}.json>
 *       Turns translated JSON files ({ "<English>": "<translation>" }) into
 *       src/lib/i18n/phrasebook/{locale}.ts (merged with what is already there; existing
 *       translations are never dropped) and checks that every {placeholder} survived translation.
 *
 *   node scripts/extract-tx-phrases.mjs --missing <locale>
 *       Lists English phrases that the locale's phrasebook does not translate yet.
 *
 *   node scripts/extract-tx-phrases.mjs --faq
 *       Copies the /faq phrases from the phrasebooks to src/data/i18n/home-faq.json, for the Worker (--build does it too).
 *
 * Besides tx() calls it reads the { en, vi } pairs of DATA_FILES: data shown through tx(entry.en, entry.vi).
 *
 * Uses the TypeScript AST, so quotes, escapes and multi-line strings are read exactly.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'src');
const BOOK_DIR = path.join(SRC, 'lib/i18n/phrasebook');
const LOCALES = ['ko', 'ja', 'zh-tw', 'th', 'id', 'pt-br', 'es'];

/** Data files whose entries the page shows with tx(entry.en, entry.vi) */
const DATA_FILES = ['src/data/roll-academy-realistic.ts', 'src/components/roll-academy/academy-loot-appearance.ts'];
const PAIRS = [['en', 'vi'], ['helpEn', 'helpVi'], ['labelEn', 'label']];
const FAQ_SOURCE = path.join(SRC, 'lib/seo/home-faq.ts');
const FAQ_FILE = path.join(SRC, 'data/i18n/home-faq.json');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?)$/.test(e.name) && !p.includes(`${path.sep}phrasebook${path.sep}`)) out.push(p);
  }
  return out;
}

function literalText(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  return null;
}

/** Map English → Vietnamese for every tx() call; warns about calls with non-literal arguments. */
export function collectPhrases(files = walk(SRC)) {
  const phrases = new Map();
  const warnings = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const isData = DATA_FILES.includes(path.relative(ROOT, file));
    if (!text.includes('tx(') && !isData) continue;
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'tx') {
        const [enNode, viNode] = node.arguments;
        const en = enNode && literalText(enNode);
        const vi = viNode && literalText(viNode);
        const where = `${path.relative(ROOT, file)}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
        if (en == null || vi == null) warnings.push(`non-literal tx() at ${where}`);
        else if (phrases.has(en) && phrases.get(en) !== vi) warnings.push(`same English, different Vietnamese at ${where}: "${en}"`);
        else phrases.set(en, vi);
      }
      if (isData && ts.isObjectLiteralExpression(node)) {
        const value = (key) => {
          const prop = node.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText(sf) === key);
          return prop ? literalText(prop.initializer) : null;
        };
        for (const [enKey, viKey] of PAIRS) if (value(enKey) && value(viKey) && !phrases.has(value(enKey))) phrases.set(value(enKey), value(viKey));
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return { phrases, warnings };
}

const placeholders = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');

function readBook(locale) {
  const f = path.join(BOOK_DIR, `${locale}.ts`);
  if (!fs.existsSync(f)) return {};
  const m = fs.readFileSync(f, 'utf8').match(/=\s*(\{[\s\S]*\});\s*$/);
  // Hand-edited books keep a trailing comma after the last entry (prettier style): JSON.parse rejects it
  return m ? JSON.parse(m[1].replace(/,(\s*\})\s*$/, '$1')) : {};
}

/** The Worker renders /faq too and cannot load whole phrasebooks (1.3 MB): it gets these phrases only */
export function faqPhrases() {
  const keys = [...collectPhrases([FAQ_SOURCE]).phrases.keys()];
  return Object.fromEntries(
    LOCALES.map((locale) => {
      const book = readBook(locale);
      return [locale, Object.fromEntries(keys.filter((en) => book[en]?.trim()).map((en) => [en, book[en]]))];
    })
  );
}
const writeFaq = () => fs.writeFileSync(FAQ_FILE, JSON.stringify(faqPhrases(), null, 1) + '\n');

const args = process.argv.slice(2);
const { phrases, warnings } = collectPhrases();
for (const w of warnings) console.warn(`warn: ${w}`);

if (args[0] === '--out') {
  fs.writeFileSync(args[1], JSON.stringify(Object.fromEntries(phrases), null, 1));
  console.log(`${phrases.size} phrases → ${args[1]}`);
} else if (args[0] === '--build') {
  fs.mkdirSync(BOOK_DIR, { recursive: true });
  for (const locale of LOCALES) {
    const f = path.join(args[1], `${locale}.json`);
    if (!fs.existsSync(f)) {
      console.warn(`skip ${locale}: ${f} not found`);
      continue;
    }
    const translated = { ...readBook(locale), ...JSON.parse(fs.readFileSync(f, 'utf8')) };
    const book = {};
    let bad = 0;
    // Keep translations of phrases not currently in the code too: other branches/sessions may be
    // mid-edit, and dropping them would silently lose work when the phrase comes back.
    for (const en of new Set([...phrases.keys(), ...Object.keys(translated)])) {
      const t = translated[en];
      if (typeof t !== 'string' || !t.trim()) continue;
      if (placeholders(t) !== placeholders(en)) {
        bad++;
        console.warn(`warn ${locale}: placeholder mismatch, skipped: "${en}" → "${t}"`);
        continue;
      }
      book[en] = t;
    }
    const body =
      `/** Phrasebook for locale "${locale}": English tx() text → translation. Generated by scripts/extract-tx-phrases.mjs. */\n` +
      `export const PHRASEBOOK: Record<string, string> = ${JSON.stringify(book, null, 2)};\n`;
    fs.writeFileSync(path.join(BOOK_DIR, `${locale}.ts`), body);
    console.log(`${locale}: ${Object.keys(book).length}/${phrases.size} phrases${bad ? `, ${bad} skipped` : ''}`);
  }
  writeFaq();
} else if (args[0] === '--faq') {
  writeFaq();
} else if (args[0] === '--missing') {
  const book = readBook(args[1]);
  const missing = [...phrases.keys()].filter((en) => !(en in book));
  console.log(JSON.stringify(missing, null, 1));
} else {
  console.log(`${phrases.size} tx() phrases found. Use --out <file>, --build <dir> or --missing <locale>.`);
}
