/**
 * Layout faults found by the 01/01/2027 sweep (30 page types, 9 languages, 360 to 1440px), kept from coming back.
 * Run: npm run test:narrow-layout
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(path, 'utf8');

test('Japanese keeps its menu on the second row: in one row it ran 57px over the search box at 1280px and up', () => {
  const inline = read('src/components/Navbar.tsx').match(/INLINE_NAV_LOCALES[^=]*= new Set<SiteLang>\(\[([^\]]*)\]/)?.[1];
  assert.ok(inline, 'the list of one-row languages');
  assert.ok(inline.includes("'vi'"));
  assert.ok(!inline.includes("'ja'"));
});

test("an augment page's comp buttons wrap: in Japanese and English they pushed a 360px screen sideways", () => {
  const source = read('src/components/details/AugmentDetailPage.tsx');
  const row = source.slice(0, source.indexOf('place="augment"')).match(/<div className="([^"]*)">\s*<CopyTeamCodeButton[^<]*$/)?.[1];
  assert.match(row ?? '', /\bflex-wrap\b/);
});

test('the blocks of a comp page stay inside a phone: every one-column grid may shrink under its content', () => {
  for (const name of ['comp-stage-section', 'comp-play-section', 'comp-units-section', 'comp-pivot-section']) {
    const source = read(`src/components/details/${name}.tsx`);
    const grids = [...source.matchAll(/className=(?:"|\{`)((?:grid )[^"`]*)/g)].map((m) => m[1]).filter((c) => /\b(md|lg|xl):grid-cols-/.test(c) || /\$\{/.test(c));
    assert.ok(grids.length > 0, name);
    for (const g of grids) assert.match(g, /(^|\s)grid-cols-1(\s|$)/, `${name}: ${g}`);
  }
});

test("a profile's numbers wrap on a phone: Spanish labels made the page 2px too wide at 360px", () => {
  const block = read('src/components/players/player-profile/ProfileHero.tsx').match(/className="(flex[^"]*max-lg:order-3[^"]*max-lg:basis-full[^"]*)"/)?.[1];
  assert.match(block ?? '', /\bflex-wrap\b/);
});
