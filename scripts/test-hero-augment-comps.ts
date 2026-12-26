/**
 * Hero Augment comps ("Lõi Anh Hùng") are their own tier-list rows (hero-comp-id.ts, 21/12/2026).
 * Run: npm run test:hero-augment-comps
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { championToken } from '../src/lib/consensus/external-tier-sources';
import {
  capRareTopTiers,
  isRareComp,
  mergeArchetypeVariants,
  mergeSameLineupComps,
  type ArchetypeFrame,
} from '../src/lib/consensus/archetype-merge';
import { disambiguateCompNames } from '../src/lib/clustering/comp-name-dedupe';
import { normalizeBoardParticipant } from '../src/lib/clustering/meta-engine';
import { heroBoardClusterId } from '../src/lib/hero-augment';
import { boardMainTrait, heroCompBaseId, heroCompIdOf, isHeroCompId, traitKeyOf } from '../src/lib/hero-comp-id';
import type { MetaComp, TierRank } from '../src/types/tft';

const AP = ['TFT_Item_JeweledGauntlet', 'TFT_Item_UnstableConcoction', 'TFT_Item_RabadonsDeathcap'];
const TANK = ['TFT_Item_GargoyleStoneplate', 'TFT_Item_WarmogsArmor', 'TFT_Item_DragonsClaw'];
const AD = ['TFT_Item_GuinsoosRageblade', 'TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper'];
const IONIC = ['Jinx', 'Aurora', 'Shyvana', 'Gwen', 'Elise', 'Annie', 'Tibbers', 'Leona', 'MissFortune'];

test('a hero unit at 2★+ holding two damage items is a Hero Augment board', () => {
  assert.equal(heroCompIdOf('DA_Elise19'), 'live-hero-elise');
  assert.equal(heroBoardClusterId([{ champId: 'DA_Elise19', stars: 3, items: AP }]), 'live-hero-elise');
  assert.equal(heroBoardClusterId([{ champId: 'DA_Sett19', stars: 2, items: AD.slice(0, 2) }]), 'live-hero-sett');
  // Built as a tank, a 1★ placeholder, Thief's Gloves (random items) or not a hero unit: no
  assert.equal(heroBoardClusterId([{ champId: 'DA_Elise19', stars: 3, items: TANK }]), null);
  assert.equal(heroBoardClusterId([{ champId: 'DA_Elise19', stars: 1, items: AP }]), null);
  assert.equal(heroBoardClusterId([{ champId: 'DA_Elise19', stars: 3, items: ['TFT_Item_ThiefsGloves', ...AP.slice(0, 2)] }]), null);
  assert.equal(heroBoardClusterId([{ champId: 'DA_Jinx19', stars: 2, items: AD }]), null);
  // Steadfast Heart is a durability item: two of them on a tank Annie are not a damage build
  const steadfast = ['TFT_Item_NightHarvester', 'TFT_Item_NightHarvester', 'TFT_Item_GargoyleStoneplate'];
  assert.equal(heroBoardClusterId([{ champId: 'DA_Annie19', stars: 2, items: steadfast }]), null);
});

test('a stored match puts the Elise carry board in live-hero-elise, not in the Ionic Spark comp it resembles', () => {
  const units = IONIC.map((c) => ({
    character_id: `DA_${c}19`,
    tier: c === 'Elise' ? 3 : 2,
    rarity: 1,
    itemNames: c === 'Elise' ? AP : c === 'Jinx' ? AD : c === 'Shyvana' ? TANK : [],
  }));
  const traits = [{ name: 'DA_IonicSpark19', num_units: 5, style: 2, tier_current: 2 }];
  const withHero = normalizeBoardParticipant({ puuid: 'p', placement: 2, level: 8, units, traits } as never, 'm');
  // the branch: the board's main trait (Ionic Spark)
  assert.equal(withHero.clusterId, 'live-hero-elise--ionicspark');
  assert.equal(heroCompBaseId(withHero.clusterId), 'live-hero-elise');
  const tankElise = units.map((u) => (u.character_id === 'DA_Elise19' ? { ...u, itemNames: TANK } : u));
  const without = normalizeBoardParticipant({ puuid: 'p', placement: 2, level: 8, units: tankElise, traits } as never, 'm');
  assert.equal(isHeroCompId(without.clusterId), false);
});

function comp(id: string, champs: string[], carry: string, over: Partial<MetaComp> = {}): MetaComp {
  return {
    id,
    name: id,
    subtitle: '',
    tier: 'B',
    playstyle: 'Fast 8',
    difficulty: 'Trung bình',
    avgPlace: 4.4,
    top4Rate: 52,
    winRate: 12,
    pickRate: 1,
    gamesSampled: 1000,
    placeHist: [12, 13, 12, 13, 12, 13, 12, 13],
    units: champs.map((c, i) => ({ champId: `DA_${c}19`, row: 0, col: i % 7, stars: c === carry ? 3 : 2, items: c === carry ? AP : [] })),
    ...over,
  } as MetaComp;
}
const rankTier = (avg: number): TierRank => (avg <= 4.2 ? 'A' : avg <= 4.5 ? 'B' : 'C');

test('a hero comp and the trait comp with the same units and carry stay two rows', () => {
  const trait = comp('s19-ionicspark19-gwen19', IONIC, 'Annie', { name: 'Ionic Spark Annie', gamesSampled: 900 });
  const hero = comp('live-hero-annie', IONIC, 'Annie', { name: 'Ionic Spark Annie', gamesSampled: 300, pickRate: 0.4 });
  const frames: ArchetypeFrame[] = [{ title: 'Ionic Spark', units: IONIC.map(championToken) }];
  assert.equal(mergeArchetypeVariants([trait, hero], frames, rankTier).length, 2);
  assert.equal(mergeSameLineupComps([trait, hero], rankTier).length, 2);
  // …and the same name is told apart instead of one row being dropped as a copy
  const named = disambiguateCompNames([trait, hero]);
  assert.equal(named.length, 2);
  // Two trait rows of one comp still fold (the guard only splits hero from non-hero)
  const twin = comp('live-ionicspark-annie', IONIC, 'Annie', { gamesSampled: 200 });
  assert.equal(mergeSameLineupComps([trait, twin], rankTier).length, 1);
});

test('a hero comp named like its trait comp says so, instead of naming a bare unit (Frontman Renekton, 26/12/2026)', () => {
  const FRONT = ['Illaoi', 'Renekton', 'RenataGlasc', 'Galio', 'Swain', 'Shyvana', 'Syndra'];
  const both = { name: 'Hát Chính Renekton', nameEn: 'Frontman Renekton' };
  const trait = comp('s19-frontman19-renekton19', [...FRONT, 'Sett'], 'Renekton', both);
  const hero = comp('live-hero-renekton--frontman', [...FRONT, 'Thresh', 'Taric'], 'Renekton', { ...both, gamesSampled: 830 });
  const names = (xs: MetaComp[]) => xs.map((c) => [c.name, c.nameEn]);
  const want = [
    ['Hát Chính Renekton', 'Frontman Renekton'],
    ['Hát Chính Renekton (Lõi)', 'Frontman Renekton (Hero)'],
  ];
  const named = disambiguateCompNames([trait, hero]);
  assert.deepEqual(names(named), want);
  assert.deepEqual(names(disambiguateCompNames(named)), want, 'running it twice changes nothing');
  // Stored rows still carrying the old names read the same
  const stored = [
    { ...trait, name: 'Hát Chính Renekton Sett', nameEn: 'Frontman Renekton Sett' },
    { ...hero, name: 'Hát Chính Renekton Thresh', nameEn: 'Frontman Renekton Thresh' },
  ];
  assert.deepEqual(names(disambiguateCompNames(stored)), want);
  // A hero comp whose name nobody shares keeps it
  assert.deepEqual(names(disambiguateCompNames([hero])), [want[0]]);
});

test('two trait comps beside a hero comp of the same name are still told apart by their own units', () => {
  const same = { name: 'Hát Chính Renekton', nameEn: 'Frontman Renekton' };
  const a = comp('s19-a', ['Illaoi', 'Renekton', 'Sett', 'Braum', 'Galio'], 'Renekton', same);
  const b = comp('s19-b', ['Zac', 'Renekton', 'Ashe', 'Taric', 'Syndra'], 'Renekton', same);
  const hero = comp('live-hero-renekton', ['Illaoi', 'Renekton', 'Thresh', 'Swain', 'Jinx'], 'Renekton', same);
  const named = disambiguateCompNames([a, b, hero]).map((c) => c.name);
  assert.equal(new Set(named).size, 3);
  assert.equal(named[2], 'Hát Chính Renekton (Lõi)');
  assert.ok(named.slice(0, 2).every((n) => /^Hát Chính Renekton .+/.test(n) && !n.includes('(')), named.join(' | '));
});

test('hero comps are listed from 0.1% of boards; S / A still need 1%', () => {
  const hero = comp('live-hero-elise', IONIC, 'Elise', { pickRate: 0.23, tier: 'S' });
  const trait = comp('live-ionicspark-jinx', IONIC, 'Jinx', { pickRate: 0.23 });
  assert.equal(isRareComp(hero), false);
  assert.equal(isRareComp(trait), true);
  assert.equal(isRareComp(comp('live-hero-kennen', IONIC, 'Elise', { pickRate: 0.05 })), true);
  assert.equal(capRareTopTiers([hero])[0].tier, 'B');
});

test('a hero board names its branch after the main trait (Renekton in Beach Pop, Swiftstriker, Frontman)', () => {
  const renekton = [{ champId: 'DA_Renekton19', stars: 3, items: AD }];
  const beachPop = [
    { apiName: 'DA_OceanSong19', style: 3, numUnits: 4 },
    { apiName: 'DA_Frontman19', style: 1, numUnits: 2 },
    { apiName: 'DA_Nunu19_UniqueTrait', style: 4, numUnits: 1 },
  ];
  assert.equal(boardMainTrait(beachPop), 'DA_OceanSong19');
  assert.equal(heroBoardClusterId(renekton, beachPop), 'live-hero-renekton--oceansong');
  assert.equal(heroBoardClusterId(renekton, [{ apiName: 'DA_Frontman19', style: 2, numUnits: 4 }]), 'live-hero-renekton--frontman');
  // no active trait, or no traits given: the base id
  assert.equal(heroBoardClusterId(renekton, []), 'live-hero-renekton');
  assert.equal(heroBoardClusterId(renekton), 'live-hero-renekton');
  assert.equal(traitKeyOf('DA_Swiftstriker19'), 'swiftstriker');
  assert.equal(isHeroCompId('live-hero-renekton--oceansong'), true);
  assert.equal(heroCompBaseId('live-hero-sett'), 'live-hero-sett');
});
