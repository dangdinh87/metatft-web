// Hero Augment units that turn ranged (src/lib/ranged-hero-positioning.ts): Olaf's marksman form stands in the back row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import set19 from '../src/data/tft-set19.json';
import { isDamageItem } from '../src/lib/hero-augment';
import { BACK_ROW, isRangedHero, keepRangedHeroesBack, RANGED_HERO_UNIT_IDS } from '../src/lib/ranged-hero-positioning';

const OLAF_CARRY = { champId: 'DA_Olaf19', stars: 2, items: ['TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper', 'TFT_Item_Bloodthirster'] };

test('RANGED_HERO_UNIT_IDS matches every Hero Augment that "becomes a ranged" unit in tft-set19.json', () => {
  const fromData = new Set(
    (set19 as { augments: Array<{ apiName: string; descEn?: string }> }).augments
      .filter((a) => a.apiName.endsWith('_HeroAugment') && /becomes a ranged/i.test(a.descEn ?? ''))
      .map((a) => a.apiName.replace(/_HeroAugment$/, ''))
  );
  assert.deepEqual([...RANGED_HERO_UNIT_IDS].sort(), [...fromData].sort());
});

test('isRangedHero: Olaf on damage items at 2★+, not a tank Olaf or a 1★ placeholder', () => {
  assert.equal(isRangedHero(OLAF_CARRY, isDamageItem), true);
  assert.equal(isRangedHero({ ...OLAF_CARRY, items: ['TFT_Item_WarmogsArmor', 'TFT_Item_BrambleVest'] }, isDamageItem), false);
  assert.equal(isRangedHero({ ...OLAF_CARRY, stars: 1 }, isDamageItem), false);
  assert.equal(isRangedHero({ ...OLAF_CARRY, champId: 'DA_Renekton19' }, isDamageItem), false);
});

test('keepRangedHeroesBack: a front-row marksman Olaf moves to a free back-row corner', () => {
  const board = [
    { ...OLAF_CARRY, row: 0, col: 3 },
    { champId: 'DA_Sett19', row: 0, col: 2, stars: 2, items: [] },
    { champId: 'DA_Ziggs19', row: 3, col: 6, stars: 2, items: [] },
  ];
  const out = keepRangedHeroesBack(board, isDamageItem);
  const olaf = out.find((u) => u.champId === 'DA_Olaf19')!;
  assert.equal(olaf.row, BACK_ROW);
  assert.equal(olaf.col, 0);
  assert.deepEqual(out.slice(1), board.slice(1));
});

test('keepRangedHeroesBack: full back row → trades places with the back-row unit holding the fewest items', () => {
  const back = Array.from({ length: 7 }, (_, col) => ({ champId: `U${col}`, row: BACK_ROW, col, stars: 2, items: col === 4 ? [] : ['a'] }));
  const out = keepRangedHeroesBack([{ ...OLAF_CARRY, row: 1, col: 2 }, ...back], isDamageItem);
  assert.deepEqual({ row: out[0].row, col: out[0].col }, { row: BACK_ROW, col: 4 });
  const u4 = out.find((u) => u.champId === 'U4')!;
  assert.deepEqual({ row: u4.row, col: u4.col }, { row: 1, col: 2 });
});

test('keepRangedHeroesBack: a board already right comes back unchanged', () => {
  const board = [{ ...OLAF_CARRY, row: 3, col: 6 }, { champId: 'DA_Olaf19', row: 0, col: 3, stars: 2, items: ['TFT_Item_WarmogsArmor'] }];
  const out = keepRangedHeroesBack(board, isDamageItem);
  assert.equal(out[0], board[0]);
  assert.equal(out[1], board[1]);
});

test('applyReferenceBoard: an Academy guide placing Olaf as a front-row tank still leaves the marksman Olaf in the back row', async () => {
  const { applyReferenceBoard } = await import('../src/lib/consensus/reference-board');
  const { championToken } = await import('../src/lib/consensus/external-tier-sources');
  const units = [
    { ...OLAF_CARRY, row: 3, col: 6, stars: 3 as const },
    { champId: 'DA_Braum19', row: 0, col: 1, stars: 2 as const, items: [] },
  ];
  // Guide: Olaf on the front row, col 0 (index 0)
  const out = applyReferenceBoard(units, { [championToken('DA_Olaf19')]: 0, [championToken('DA_Braum19')]: 1 });
  const olaf = out.find((u) => u.champId === 'DA_Olaf19')!;
  assert.equal(olaf.row, BACK_ROW);
});
