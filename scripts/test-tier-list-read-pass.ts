/**
 * The read-time pass that turns a stored tier list into the served one (meta-engine finishTierListReadPass):
 * what getClusteredMetaComps runs, with the production rules. Run: npm run test:tier-list-read-pass
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { finishTierListReadPass, prepareStoredComp } from '../src/lib/clustering/meta-engine';
import { championToken } from '../src/lib/consensus/external-tier-sources';
import type { ArchetypeFrame } from '../src/lib/consensus/archetype-merge';
import type { MetaComp } from '../src/types/tft';

const AHRI = ['Ahri', 'Alune', 'Garen', 'Leona', 'KSante', 'Malzahar', 'Viego', 'Yone'];
const JINX = ['Jinx', 'Aurora', 'Shyvana', 'Gwen', 'Elise', 'Annie', 'Tibbers', 'Leona', 'MissFortune'];
const DAMAGE = ['TFT_Item_GuinsoosRageblade', 'TFT_Item_InfinityEdge', 'TFT_Item_LastWhisper'];

function comp(id: string, champs: string[], carry: string, over: Partial<MetaComp> = {}): MetaComp {
  return {
    id,
    name: id,
    subtitle: '',
    tier: 'B',
    playstyle: 'Fast 8',
    difficulty: 'Trung bình',
    avgPlace: 4.5,
    top4Rate: 50,
    winRate: 12,
    pickRate: 2,
    gamesSampled: 1000,
    placeHist: [12, 13, 12, 13, 12, 13, 12, 13],
    units: champs.map((c, i) => ({ champId: `DA_${c}19`, row: 0, col: i % 7, stars: 2, items: c === carry ? DAMAGE : [] })),
    ...over,
  } as MetaComp;
}
const frame = (title: string, champs: string[]): ArchetypeFrame => ({ title, units: champs.map(championToken) });
const overlay = { archetypes: [frame('Ahri Alune', AHRI), frame('Ionic Spark', JINX)], picks: [] as string[] };

test('the finished and the half-built rows of one comp are served as one row, numbers games-weighted (GLOBAL 19/12/2026)', () => {
  const finished = comp('malzahar-ahri', AHRI, 'Ahri', { tier: 'S', avgPlace: 3.74, top4Rate: 62, pickRate: 0.76, gamesSampled: 2102 });
  const short = comp('heartsteel-ahri', [...AHRI.slice(0, 7), 'DrMundo'], 'Ahri', { tier: 'D', avgPlace: 4.93, top4Rate: 41.6, pickRate: 1.91, gamesSampled: 5572 });
  const jinx = comp('jinx', JINX, 'Jinx', { tier: 'S', avgPlace: 4.07, top4Rate: 58.5, pickRate: 4.9, gamesSampled: 12243 });
  const out = finishTierListReadPass([finished, short, jinx], overlay);
  assert.deepEqual(out.map((c) => c.id), ['jinx', 'heartsteel-ahri']);
  const ahri = out[1];
  assert.equal(ahri.avgPlace, 4.6);
  assert.equal(ahri.top4Rate, 47.2);
  assert.equal(ahri.gamesSampled, 7674);
  assert.equal(ahri.pickRate, 2.67);
  assert.equal(ahri.tier, 'B');
  assert.deepEqual(ahri.mergedIds, ['malzahar-ahri']);
});

test('a listed comp under 1% of boards cannot hold S or A, and the A refill does not lift it back', () => {
  const thin = comp('thin', JINX, 'Jinx', { tier: 'S', avgPlace: 4.0, pickRate: 0.7, gamesSampled: 1000 });
  const played = comp('played', AHRI, 'Ahri', { tier: 'S', avgPlace: 4.0, pickRate: 1.2, gamesSampled: 1000 });
  const out = finishTierListReadPass([thin, played], overlay);
  assert.deepEqual(
    out.map((c) => `${c.id}:${c.tier}`),
    ['played:S', 'thin:B']
  );
});

test('prepareStoredComp keeps the id and fills the English name', () => {
  const stored = comp('s19-ionicspark19-jinx19-aurora19', JINX, 'Jinx', { name: 'Ionic Spark Jinx', nameEn: undefined });
  const prepared = prepareStoredComp(stored);
  assert.ok(prepared);
  assert.equal(prepared.id, stored.id);
  assert.equal(typeof prepared.nameEn, 'string');
});

test('every served unit holds a full 3-item build or none — a swappable Smeech with 2 items is shown bare (21/12/2026)', () => {
  const jinx = comp('jinx', JINX, 'Jinx');
  jinx.units = jinx.units.map((u) =>
    u.champId === 'DA_Aurora19' ? { ...u, items: ['TFT_Item_Deathblade', 'TFT_Item_UnstableConcoction'] } : u
  );
  const out = finishTierListReadPass([jinx], overlay);
  const units = out[0].units;
  assert.deepEqual(units.find((u) => u.champId === 'DA_Aurora19')?.items, []);
  assert.deepEqual(units.find((u) => u.champId === 'DA_Jinx19')?.items, DAMAGE);
  assert.ok(units.every((u) => u.items.length === 0 || u.items.length === 3));
});
