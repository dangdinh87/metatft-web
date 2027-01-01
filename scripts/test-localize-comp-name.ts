/** Comp names in the page's language: same text as the one-pattern-per-name pass, without running every pattern. Run: npm run test:localize-comp-name */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMP_COACHING_EN, META_COMPS, OFFBEAT_COMPS } from '../src/data/metaComps';
import { tftData } from '../src/data/gameData';
import { buildNameSwaps, swapNames, type NameSwaps } from '../src/lib/i18n/localize-comp-name';
import { getEntityLocaleTable } from '../src/lib/i18n/entity-locale-tables';
import type { TftSetDataset } from '../src/types/tft';

/** The pass until 01/01/2027: every name's pattern built up front, all ~140 run on every text */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function oldBuild(dataset: TftSetDataset, localized: (apiName: string) => string | undefined) {
  const pairs = new Map<string, string>();
  for (const e of [...dataset.traits, ...dataset.champions]) {
    const loc = localized(e.apiName);
    if (e.nameEn && loc && loc !== e.nameEn && !pairs.has(e.nameEn)) pairs.set(e.nameEn, loc);
  }
  return [...pairs.entries()]
    .sort((a, b) => b[0].length - a[0].length)
    .map(([en, loc]) => [new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(en)}(?![\\p{L}\\p{N}])`, 'gu'), loc] as const);
}
function oldSwap(text: string, swaps: ReturnType<typeof oldBuild>): string {
  let out = text;
  for (const [re, loc] of swaps) out = out.replace(re, (_m, before: string) => before + loc);
  return out;
}

const texts = [...META_COMPS, ...OFFBEAT_COMPS].flatMap((c) =>
  [c.name, c.nameEn, c.subtitleEn, ...(COMP_COACHING_EN[c.id]?.whenToPlay ?? [])].filter((t): t is string => Boolean(t))
);

for (const locale of ['ko', 'ja', 'zh-tw', 'es'] as const) {
  test(`${locale}: every comp name, subtitle and coaching line reads as before`, () => {
    const table = getEntityLocaleTable(locale, tftData.setNumber);
    const localized = (api: string) => table?.champions[api]?.name ?? table?.traits[api]?.name;
    const now = buildNameSwaps(tftData, localized);
    const old = oldBuild(tftData, localized);
    let changed = 0;
    for (const text of texts) {
      const want = oldSwap(text, old);
      assert.equal(swapNames(text, now), want);
      if (want !== text) changed++;
    }
    assert.ok(texts.length > 100, `${texts.length} texts`);
    if (locale === 'ko') assert.ok(changed > 50, `only ${changed} texts held a name to swap`);
  });
}

/** The engine writes the subtitle itself, in English and Vietnamese only (meta-engine.ts) */
for (const locale of ['ko', 'ja', 'zh-tw', 'th', 'id', 'pt-br', 'es'] as const) {
  test(`${locale}: the subtitle of a comp found in the matches has no English sentence left`, () => {
    const engine = readFileSync('src/lib/clustering/meta-engine.ts', 'utf8');
    const line = /subtitleEn: `\$\{carryNamesEn\.join\(' & '\)\}([^`]+)`/.exec(engine)?.[1];
    assert.ok(line, 'the engine still writes this subtitle');
    const table = getEntityLocaleTable(locale, tftData.setNumber);
    const swaps = buildNameSwaps(tftData, (api) => table?.champions[api]?.name ?? table?.traits[api]?.name, locale);
    const out = swapNames(`Jinx${line}`, swaps);
    assert.doesNotMatch(out, /Found in|ranked games/, out);
    assert.match(out, / • \S/, out);
  });
}

const jinx = (): NameSwaps => [{ en: 'Jinx', loc: '징크스' }];

test('whole words only, every occurrence', () => {
  assert.equal(swapNames('Jinxed', jinx()), 'Jinxed');
  assert.equal(swapNames('Jinx/Jinx', jinx()), '징크스/징크스');
  assert.equal(swapNames('', jinx()), '');
});

test('longest name first: a name inside a longer one is not swapped on its own', () => {
  const swaps = buildNameSwaps(
    { traits: [{ apiName: 't', nameEn: 'Twisted' }], champions: [{ apiName: 'c', nameEn: 'Twisted Fate' }] } as unknown as TftSetDataset,
    (api) => (api === 't' ? 'T' : 'TF')
  );
  assert.equal(swapNames('Twisted Fate Twisted', swaps), 'TF T');
});

test('a pattern is only built for a name the text holds, then kept', () => {
  const swaps = jinx();
  swapNames('Ahri', swaps);
  assert.equal(swaps[0].re, undefined);
  swapNames('Jinx Ahri', swaps);
  const built = swaps[0].re;
  assert.ok(built instanceof RegExp);
  swapNames('Jinx', swaps);
  assert.equal(swaps[0].re, built);
});
