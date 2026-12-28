/** /cheat-sheet: its own numbers add up, it matches the set's data, its pictures are of this patch, the page is served. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { tftData } from '../src/data/gameData';
import {
  AUGMENT_RUNS, AUGMENT_TIERS, CAROUSELS, CHEAT_SHEET_PATCH, CHEAT_SHEET_SET, ENCOUNTERS, ENCOUNTER_GROUPS, ORBS, PVE_DROPS, REWARD_ICONS, ROUNDS, TRAIT_REWARDS, augmentTierChance, pveSummary, rewardParts, rewardText,
} from '../src/lib/cheat-sheet/cheat-sheet-data';
import { buildLocaleSitemapXml, buildPageSeo } from '../src/lib/seo/page-seo';
import { SHOP_ODDS_BY_LEVEL } from '../src/lib/tft-shop';

const origin = 'https://metatft.cc';
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const near = (value: number, by: number, what: string) => assert.ok(Math.abs(value - 100) <= by, `${what}: ${value}%`);

test('every table of chances adds up to 100% (within the rounding of its source)', () => {
  for (const [level, odds] of Object.entries(SHOP_ODDS_BY_LEVEL)) assert.equal(sum(odds), 100, `level ${level}`);
  near(sum(AUGMENT_RUNS.map((r) => r.pct)), 0.05, 'augment runs');
  for (const slot of [0, 1, 2] as const) near(sum(AUGMENT_TIERS.map((t) => augmentTierChance(t, slot))), 0.05, `augment ${slot + 1}`);
  for (const o of ORBS) near(sum(o.rewards.map(([p]) => p)), 1, `${o.orb} orb ${o.when.en}`);
  for (const c of CAROUSELS) near(sum(c.offers.map(([p]) => p)), 0, c.rounds);
  for (const p of PVE_DROPS) near(sum(p.drops.map(([pct]) => pct)), 0.4, `PvE stage ${p.stage}`);
  near(sum(ENCOUNTERS.map((e) => e.pct)), 0.2, 'encounters');
});

test('rewards read in both languages, encounters are unique and their hosts are units of the set', () => {
  for (const lang of ['vi', 'en'] as const) {
    for (const [, reward] of [...ORBS.flatMap((o) => [...o.rewards]), ...TRAIT_REWARDS.flatMap((t) => [...t.rewards])]) assert.ok(rewardText(reward, lang));
    assert.equal(new Set(ENCOUNTERS.map((e) => e.name[lang])).size, 25);
  }
  assert.equal(rewardText('g4 u4x2 anvil', 'vi'), '4 vàng, 2 tướng 4 vàng, 1 đe mảnh');
  assert.equal(rewardText('g4 u4x2 anvilx2', 'en'), '4 gold, 2 4-costs, 2 component anvils');
  const units = new Set(tftData.champions.map((c) => c.nameEn));
  for (const e of ENCOUNTERS) assert.ok(units.has(e.host) || e.host === 'Scuttle Crab', e.host);
  for (const t of TRAIT_REWARDS) assert.ok(tftData.traits.some((x) => x.nameEn === t.traitEn), t.traitEn);
  assert.deepEqual(ROUNDS.map((r) => r.rounds.length), [4, 7, 7, 7, 7]);
});

test('every pair of components has a recipe for the grid', () => {
  const ids = tftData.items.filter((i) => i.category === 'component').map((i) => i.apiName);
  const made = new Set(tftData.items.filter((i) => i.composition.length === 2).map((i) => [...i.composition].sort().join('+')));
  for (const a of ids) for (const b of ids) assert.ok(made.has([a, b].sort().join('+')), `${a} + ${b}`);
});

test('the four pictures of the current patch exist (scripts/build-cheat-sheet-images.mjs)', () => {
  assert.equal(CHEAT_SHEET_SET, tftData.setNumber, 'new set: check the numbers in cheat-sheet-data.ts');
  for (const shape of ['wide', 'tall']) for (const lang of ['vi', 'en']) {
    const file = `public/cheat-sheet/tft-set-${CHEAT_SHEET_SET}-patch-${CHEAT_SHEET_PATCH.replace('.', '-')}-${shape}-${lang}.jpg`;
    assert.ok(existsSync(file), file);
  }
});

test('/cheat-sheet is served with its tables, indexed and listed in VI and EN only', () => {
  const vi = buildPageSeo({ pathname: '/cheat-sheet', origin });
  assert.equal(vi.status, 200);
  assert.match(vi.robots, /^index/);
  assert.match(vi.title, /Sổ Tay ĐTCL Mùa 19 \(Cheat Sheet/);
  for (const text of ['Khúc Cao Trào Nâng Cấp', '4,5%', 'từ 2 trận +1 vàng', 'giai đoạn 5: 10', 'Hỏi nhanh']) assert.ok(vi.bodyHtml.includes(text), text);
  assert.match(buildPageSeo({ pathname: '/en/cheat-sheet', origin }).bodyHtml, /Augment Crescendo/);
  assert.match(buildPageSeo({ pathname: '/ko/cheat-sheet', origin }).robots, /noindex/);
  assert.ok(buildLocaleSitemapXml(origin, 'vi')!.includes(`<loc>${origin}/cheat-sheet</loc>`));
  assert.ok(!(buildLocaleSitemapXml(origin, 'ko') ?? '').includes('/cheat-sheet<'));
  assert.ok(buildPageSeo({ pathname: '/', origin }).bodyHtml.includes('href="/cheat-sheet"'), 'linked from the home page HTML');
});

test('every reward and carousel has its picture', () => {
  const rewards = [...ORBS.flatMap((o) => [...o.rewards]), ...TRAIT_REWARDS.flatMap((t) => [...t.rewards])].map(([, r]) => r);
  const files = rewards.flatMap((r) => rewardParts(r, 'en')).flatMap((part) => { assert.ok(part.icons.length, part.text); return part.icons; });
  for (const file of [...files.filter((f) => f.endsWith('.webp')), ...ORBS.map((o) => `orb-${o.orb}.webp`)]) assert.ok(existsSync(`public/cheat-sheet/rewards/${file}`), file);
  for (const [, offer, icons] of CAROUSELS.flatMap((c) => [...c.offers])) for (const i of icons) assert.ok(i === 'components' || REWARD_ICONS[i], offer.en);
  for (const icon of Object.values(REWARD_ICONS).flat()) {
    assert.ok(icon.endsWith('.webp') ? existsSync(`public/cheat-sheet/rewards/${icon}`) : tftData.items.find((x) => x.apiName === icon)?.icon, icon);
  }
});

test('every encounter sits in exactly one group, and the PvE summary reads the drops right', () => {
  assert.deepEqual(Object.values(ENCOUNTER_GROUPS).flat().sort(), ENCOUNTERS.map((e) => e.host).sort());
  const first = pveSummary(PVE_DROPS[0].drops);
  assert.deepEqual([first.min, first.max, Math.round(first.orbs.silver), Math.round(first.orbs.blue), first.orbs.gold], [2, 5, 48, 64, 0]);
});
