/** A comp's carries stand at 2★ on its row (carry-star-floor.ts). Run: npm run test:carry-star-floor */
import test from 'node:test';
import assert from 'node:assert/strict';
import { carriesAtTwoStars } from '../src/lib/clustering/carry-star-floor';
import { headlineCarryId, realCarriesLine, shownCarryIds } from '../src/lib/clustering/comp-real-carry';
import { calculateBoardGoldCost } from '../src/utils/tftGold';
import type { MetaComp } from '../src/types/tft';

/** VN2 24/12/2026, as served: Lee Sin and Miss Fortune 1★ (51.6% / 57.8% of boards), board cost 77 */
const coPhong = {
  id: "s19-heavenscale19-xayah19-leona19",
  name: "Cổ Phong Xayah Dr. Mundo",
  nameEn: "Gu Feng Xayah Dr. Mundo",
  units: [
    {"champId": "DA_KSante19", "row": 0, "col": 1, "stars": 2, "items": []},
    {"champId": "DA_Alune19", "row": 3, "col": 4, "stars": 2, "items": []},
    {"champId": "DA_Leona19", "row": 0, "col": 5, "stars": 2, "items": []},
    {"champId": "DA_Wukong19", "row": 0, "col": 4, "stars": 2, "items": ["TFT_Item_GargoyleStoneplate", "TFT_Item_Redemption", "TFT_Item_WarmogsArmor"]},
    {"champId": "DA_Xayah19", "row": 3, "col": 6, "stars": 2, "items": ["TFT_Item_InfinityEdge", "TFT_Item_SpearOfShojin", "TFT_Item_LastWhisper"]},
    {"champId": "DA_DrMundo19", "row": 0, "col": 2, "stars": 1, "items": ["TFT_Item_WarmogsArmor", "TFT_Item_GargoyleStoneplate", "TFT_Item_Redemption"]},
    {"champId": "DA_Janna19", "row": 3, "col": 5, "stars": 1, "items": ["TFT_Item_Morellonomicon", "TFT_Item_BlueBuff", "DA_Heavenscale19_HeavenlyPrayer"]},
    {"champId": "DA_LeeSin19", "row": 0, "col": 3, "stars": 1, "items": ["DA_Heavenscale19_HeavenlyPrayer", "TFT_Item_SteraksGage", "TFT_Item_Bloodthirster"]},
    {"champId": "DA_MissFortune19", "row": 3, "col": 0, "stars": 1, "items": ["TFT_Item_InfinityEdge", "TFT_Item_LastWhisper", "TFT_Item_SpearOfShojin"]},
  ],
  starRates: {
    "DA_Xayah19": [{"stars": 1, "rate": 6.8, "avgPlace": 6.72}, {"stars": 2, "rate": 92.5, "avgPlace": 3.89}, {"stars": 3, "rate": 0.8, "avgPlace": 1}],
    "DA_Wukong19": [{"stars": 1, "rate": 10.6, "avgPlace": 6.39}, {"stars": 2, "rate": 89, "avgPlace": 3.77}, {"stars": 3, "rate": 0.4, "avgPlace": 1}],
    "DA_Janna19": [{"stars": 1, "rate": 54, "avgPlace": 5.06}, {"stars": 2, "rate": 46, "avgPlace": 2.5}],
    "DA_Leona19": [{"stars": 1, "rate": 38.8, "avgPlace": 5.16}, {"stars": 2, "rate": 61.2, "avgPlace": 3.18}],
    "DA_MissFortune19": [{"stars": 1, "rate": 57.8, "avgPlace": 4.81}, {"stars": 2, "rate": 41.7, "avgPlace": 2.52}, {"stars": 3, "rate": 0.5, "avgPlace": 1}],
    "DA_LeeSin19": [{"stars": 1, "rate": 51.6, "avgPlace": 4.25}, {"stars": 2, "rate": 48.4, "avgPlace": 2.44}],
    "DA_KSante19": [{"stars": 1, "rate": 17.6, "avgPlace": 4.65}, {"stars": 2, "rate": 82.4, "avgPlace": 3.88}],
    "DA_Alune19": [{"stars": 1, "rate": 34.5, "avgPlace": 4.46}, {"stars": 2, "rate": 65.5, "avgPlace": 3.71}],
    "DA_DrMundo19": [{"stars": 1, "rate": 56.3, "avgPlace": 4.6}, {"stars": 2, "rate": 43.7, "avgPlace": 2.4}],
    "DA_TwistedFate19": [{"stars": 1, "rate": 65.6, "avgPlace": 4.38}, {"stars": 2, "rate": 34.4, "avgPlace": 2.36}],
  },
  bisDeltas: {
    "DA_Xayah19": [{"items": ["TFT_Item_InfinityEdge", "TFT_Item_LastWhisper", "TFT_Item_SpearOfShojin"], "games": 42, "avgPlace": 4.21, "placeDelta": 0.16}],
    "DA_Wukong19": [{"items": ["TFT_Item_GargoyleStoneplate", "TFT_Item_Redemption", "TFT_Item_WarmogsArmor"], "games": 15, "avgPlace": 2.6, "placeDelta": -1.45}],
    "DA_Janna19": [{"items": ["TFT_Item_AdaptiveHelm", "TFT_Item_JeweledGauntlet", "TFT_Item_Morellonomicon"], "games": 3, "avgPlace": 2, "placeDelta": -2.05}],
    "DA_Leona19": [{"items": ["TFT_Item_Crownguard", "TFT_Item_SpectralGauntlet"], "games": 3, "avgPlace": 2.67, "placeDelta": -1.38}],
    "DA_MissFortune19": [{"items": ["TFT_Item_InfinityEdge", "TFT_Item_LastWhisper", "TFT_Item_SpearOfShojin"], "games": 5, "avgPlace": 3.6, "placeDelta": -0.45}],
    "DA_LeeSin19": [{"items": ["DA_Heavenscale19_HeavenlyPrayer", "TFT_Item_TitansResolve"], "games": 5, "avgPlace": 4, "placeDelta": -0.05}],
    "DA_KSante19": [{"items": ["TFT_Item_Crownguard", "TFT_Item_SpectralGauntlet"], "games": 2, "avgPlace": 5, "placeDelta": 0.95}],
    "DA_Alune19": [{"items": ["TFT_Item_Morellonomicon", "TFT_Item_SpearOfShojin"], "games": 3, "avgPlace": 5, "placeDelta": 0.95}],
    "DA_DrMundo19": [{"items": ["TFT_Item_GargoyleStoneplate", "TFT_Item_Redemption", "TFT_Item_WarmogsArmor"], "games": 4, "avgPlace": 2.5, "placeDelta": -1.55}],
    "DA_TwistedFate19": [{"items": ["TFT_Item_InfinityEdge", "TFT_Item_Morellonomicon", "TFT_Item_ThiefsGloves"], "games": 1, "avgPlace": 1, "placeDelta": -3.05}],
  },
} as unknown as MetaComp;

const starsOf = (comp: MetaComp, id: string) => comp.units.find((u) => u.champId === id)?.stars;

test('1★ carries of the "Chủ lực" line go 2★, the gold follows', () => {
  assert.equal(calculateBoardGoldCost(coPhong.units), 77);
  assert.deepEqual([...shownCarryIds(coPhong, headlineCarryId(coPhong))].sort(), ['DA_LeeSin19', 'DA_MissFortune19', 'DA_Xayah19']);
  const out = carriesAtTwoStars(coPhong);
  assert.equal(starsOf(out, 'DA_LeeSin19'), 2);
  assert.equal(starsOf(out, 'DA_MissFortune19'), 2);
  assert.equal(starsOf(out, 'DA_Xayah19'), 2);
  // Tanks holding armour are not carries: Dr. Mundo (Warmog / Gargoyle / Redemption) keeps 1★
  assert.equal(starsOf(out, 'DA_DrMundo19'), 1);
  assert.equal(calculateBoardGoldCost(out.units), 97);
});

test('a carry the comp rarely upgrades stays 1★; nothing to change returns the same object', () => {
  const rare = {
    ...coPhong,
    starRates: { ...coPhong.starRates, DA_LeeSin19: [{ stars: 1, rate: 86.2, avgPlace: 3.84 }, { stars: 2, rate: 13.8, avgPlace: 1.75 }] },
  } as MetaComp;
  assert.equal(starsOf(carriesAtTwoStars(rare), 'DA_LeeSin19'), 1);
  const done = carriesAtTwoStars(coPhong);
  assert.equal(carriesAtTwoStars(done), done);
  const curated = { ...coPhong, curated: true } as MetaComp;
  assert.equal(carriesAtTwoStars(curated), curated);
});

test('"Chủ lực" names only units holding items on the row (Illbeats Draven\'s Vayne, 30/12/2026)', () => {
  const bare = (id: string) => ({ ...coPhong, units: coPhong.units.map((u) => (u.champId === id ? { ...u, items: [] } : u)) }) as MetaComp;
  assert.deepEqual([...shownCarryIds(bare('DA_LeeSin19'), 'DA_Xayah19')].includes('DA_LeeSin19'), false);
  assert.ok(!realCarriesLine(bare('DA_MissFortune19'), 'DA_Xayah19')!.vi.includes('Miss Fortune'));
  // The lead goes too when it holds nothing and others do; with nobody holding items every ranked unit stays
  assert.ok(!shownCarryIds(bare('DA_Xayah19'), 'DA_Xayah19').includes('DA_Xayah19'));
  const none = { ...coPhong, units: coPhong.units.map((u) => ({ ...u, items: [] })) } as MetaComp;
  assert.equal(shownCarryIds(none, 'DA_Xayah19')[0], 'DA_Xayah19');
});
