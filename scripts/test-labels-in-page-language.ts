/**
 * Labels and tips that were picked as "English or Vietnamese" inside a component, so Korean, Japanese... pages
 * showed them in English (01/01/2027: base stats, augment categories, the tips on a player's profile).
 * Run: npm run test:labels-in-page-language
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tftData } from '../src/data/gameData';
import { leakText } from '../src/components/players/player-profile/leak-text';
import { augmentCategory, augmentCategoryLabel } from '../src/lib/augment-category';
import { setActiveLocale } from '../src/lib/i18n/tx';
import { computeLeakHeuristic } from '../src/lib/players/leak-heuristic';
import type { PlayerProfile } from '../src/types/tft';

/** Ten bottom-4 games with one comp, 31 gold left and no utility item: every weakness at once */
const weak = {
  riotId: 'A#B', region: 'VN2', avgPlace: 6, top4Rate: 0, winRate: 0, recentPlacements: [],
  matches: Array.from({ length: 10 }, () => ({ placement: 6, goldLeft: 31, compName: 'X', level: 7, units: [{ items: [] }] })),
} as unknown as PlayerProfile;

for (const lang of ['vi', 'en'] as const) {
  test(`${lang}: the profile tips read exactly as the server wrote them`, () => {
    setActiveLocale(lang);
    const tips = computeLeakHeuristic(weak, lang).leaks.filter((l) => l.severity !== 'TỐT');
    assert.deepEqual(tips.map((l) => l.kind).sort(), ['gold', 'pool', 'utility']);
    for (const tip of tips) assert.deepEqual(leakText(tip), { title: tip.title, evidence: tip.evidence, fix: tip.fix });
  });
}

test('a tip without a kind (an answer kept by an open tab) is shown as it came', () => {
  assert.deepEqual(leakText({ severity: 'CAO', title: 'a', evidence: 'b', fix: 'c' }), { title: 'a', evidence: 'b', fix: 'c' });
});

test('an augment category is read from the data and named as the page does', () => {
  setActiveLocale('vi');
  for (const a of tftData.augments) assert.equal(augmentCategoryLabel(a), a.category, a.apiName);
  setActiveLocale('en');
  for (const a of tftData.augments) assert.equal(augmentCategoryLabel(a), a.categoryEn, a.apiName);
  assert.equal(new Set(tftData.augments.map(augmentCategory)).size, 4);
});

/** `lang` is only 'vi' | 'en': on a Korean page it is 'en', so a label picked by it skips the phrasebook */
const PICKED_BY_HAND = [/=== 'en' \? (\w+)\.en : \1\.vi\b/, /=== 'en' \? \w+\.categoryEn/, /=== 'en'\) \{\s*(?:if \([^)]*\)+ )?return '[A-Z]/,
  // "A, B, and C": the sentence builders join names in the language they are given
  /Text\(\w+, locName, lang\)/];
test('no component picks an English or Vietnamese label by itself', () => {
  const files = (readdirSync('src/components', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
  assert.ok(files.length > 100);
  const found = files.filter((f) => PICKED_BY_HAND.some((re) => re.test(readFileSync(join('src/components', f), 'utf8'))));
  assert.deepEqual(found, []);
});
