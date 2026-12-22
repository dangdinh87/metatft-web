/**
 * Freezes a comps payload (`/api/tft/comps?region=…`) into the "Tự xếp đội" benchmark fixture: the fields the
 * generator (src/lib/emblem-lab/emblem-autobuild.ts) and the page's comp filter read, so the fixture stays small:
 * the board and its items, the real lineups per level (two per level, the evidence and the seed lineups), unit
 * presence, item and emblem use, the carry builds rankCarries reads (top 2 per unit), the numbers the seed's
 * strength comes from.
 *
 *   npm run -s build:autobuild-fixture -- <comps.json | url> scripts/fixtures/emblem-autobuild-VN2.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { isThinComp } from '../src/lib/consensus/rare-comp';
import { canonicalEmblemId, getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import type { MetaComp } from '../src/types/tft';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: build-autobuild-fixture <comps.json | url> <out.json>');
  process.exit(1);
}
const payload = (input.startsWith('http') ? await (await fetch(input)).json() : JSON.parse(readFileSync(input, 'utf8'))) as {
  comps: MetaComp[];
  sync?: { region?: string; lastSyncAt?: string; patchLabel?: string };
};

const rules = getEmblemRules(LIVE_SET_NUMBER);
if (!rules) throw new Error(`Set ${LIVE_SET_NUMBER} has no emblem rules`);
const isEmblem = (id: string) => canonicalEmblemId(rules, id) !== undefined;

// The page never ranks a comp the tier list hides (emblemLabPool): those are left out, owner picks kept
const comps = payload.comps.filter((comp) => !isThinComp(comp)).map((comp) => ({
  id: comp.id,
  name: comp.name,
  nameEn: comp.nameEn,
  tier: comp.tier,
  playstyle: comp.playstyle,
  difficulty: comp.difficulty,
  avgPlace: comp.avgPlace,
  top4Rate: comp.top4Rate,
  winRate: comp.winRate,
  pickRate: comp.pickRate,
  tags: comp.tags,
  gamesSampled: comp.gamesSampled,
  ...(comp.analysedBoards !== undefined ? { analysedBoards: comp.analysedBoards } : {}),
  // Written when false too: the merge with the bundled guides would otherwise keep their `lowSample: true`
  lowSample: comp.lowSample === true,
  ...(comp.curated ? { curated: true } : {}),
  units: comp.units.map(({ champId, row, col, stars, items }) => ({ champId, row, col, stars, items })),
  ...(comp.levelBoards ? {
    levelBoards: comp.levelBoards.map(({ level, share, games, avgPlace, variants }) => ({
      level, share, games, avgPlace,
      variants: (variants ?? []).slice(0, 2).map(({ units, stars, games: n, avgPlace: a, share: s }) => ({ units, stars, games: n, avgPlace: a, share: s })),
    })),
  } : {}),
  ...(comp.coreUnits ? { coreUnits: comp.coreUnits.map(({ champId, share }) => ({ champId, share })) } : {}),
  ...(comp.flexUnits ? { flexUnits: comp.flexUnits.map(({ champId, share }) => ({ champId, share })) } : {}),
  ...(comp.optionUnits ? { optionUnits: comp.optionUnits.map(({ champId, share }) => ({ champId, share })) } : {}),
  // Every row (compItemUsage tells counted comps by it), holders on the emblem rows only: the generator reads which
  // emblems players wear on the comp, and on whom
  ...(comp.itemDeltas ? {
    itemDeltas: comp.itemDeltas.map(({ itemId, games, avgPlace, placeDelta, holders }) =>
      (isEmblem(itemId) && holders ? { itemId, games, avgPlace, placeDelta, holders } : { itemId, games, avgPlace, placeDelta })),
  } : {}),
  ...(comp.emblemUse ? {
    emblemUse: comp.emblemUse.map(({ holders, ...row }) => ({ ...row, holders: (holders ?? []).map(({ unitId, copies }) => ({ unitId, copies })) })),
  } : {}),
  // Carry builds of the units built with items (rankCarries), two each
  ...(comp.bisDeltas ? {
    bisDeltas: Object.fromEntries(Object.entries(comp.bisDeltas)
      .filter(([unit]) => comp.units.some((u) => u.champId === unit && u.items.length >= 2))
      .map(([unit, builds]) => [unit, builds.slice(0, 2).map(({ items, games }) => ({ items, games }))])),
  } : {}),
}));

const source = { region: payload.sync?.region, lastSyncAt: payload.sync?.lastSyncAt, patchLabel: payload.sync?.patchLabel, setNumber: 19 };
writeFileSync(output, `{"source":${JSON.stringify(source)},"comps":[\n${comps.map((comp) => JSON.stringify(comp)).join(',\n')}\n]}\n`);
console.log(`${comps.length} comps → ${output}`);
