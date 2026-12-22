/**
 * Freezes a comps payload (`/api/tft/comps?region=…`) into an Emblem Lab test fixture: only the fields the
 * finder reads (its usage comes from the tier list's compItemUsage: `itemDeltas`, `analysedBoards`, `emblemUse`),
 * what the page's comp filter reads (`isThinComp`: pick rate, `gamesSampled`, `lowSample`, `curated`) and what a
 * result row shows (tier, Top 4), so the fixture stays small and does not churn when other payload fields change.
 *
 *   npx esbuild scripts/build-emblem-fixture.ts --bundle --platform=node --format=esm --target=es2022 \
 *     --outfile=.cache/build-emblem-fixture.mjs
 *   node .cache/build-emblem-fixture.mjs <comps.json | https://metatft.cc/api/tft/comps?region=VN2> <out.json>
 *
 * A payload that carries `emblemUse` keeps it as served. Payloads built before 21/12/2026 have none, and the
 * fixtures in scripts/fixtures/ come from such payloads (21/12/2026 15:08, VN2 and GLOBAL, rank ALL), so this
 * script approximates it from each comp's `itemDeltas` emblem rows:
 * - `boards` = `copies` = the row's `games` (boards with the emblem on the newest-boards path; the copy count
 *   is unknown there, so it is the lower bound), `countedBy: 'board'`, `share` = games / analysedBoards;
 * - `holders` = the row's holders, which already passed the drawer's floor (≥ 25% of the boards, ≥ 5, at most
 *   2) where the real field keeps the top 4 with no floor;
 * - a holder's `items` = its most played `bisDeltas` build holding the emblem (bisDeltas keeps 4 builds a unit,
 *   so many holders get none);
 * - only rows with ≥ 15 boards, as the server writes them. `itemDeltas` keeps the top 12 items (+ boosts), so
 *   emblems outside it are missing: the fixture under-reports (Ấn Pentakill on Pentakill Kayle is absent).
 * Replace the fixtures with payloads carrying real emblemUse once the server change is live (docs/emblem-lab.md).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { LIVE_SET_NUMBER } from '../src/data/set-registry';
import { canonicalEmblemId, getEmblemRules } from '../src/lib/emblem-lab/emblem-rules';
import type { EmblemUse, MetaComp } from '../src/types/tft';

/** The server writes an emblem row from this many copies (spec 21/12/2026) */
const MIN_COPIES = 15;

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: build-emblem-fixture <comps.json | url> <out.json>');
  process.exit(1);
}
const rules = getEmblemRules(LIVE_SET_NUMBER);
if (!rules) throw new Error(`Set ${LIVE_SET_NUMBER} has no emblem rules`);

const payload = (input.startsWith('http') ? await (await fetch(input)).json() : JSON.parse(readFileSync(input, 'utf8'))) as {
  comps: MetaComp[];
  sync?: { region?: string; lastSyncAt?: string; patchLabel?: string; setNumber?: number };
};

let approximated = 0;
const comps = payload.comps.map((comp) => {
  const emblemUse = comp.emblemUse ?? (approximated++, approximateEmblemUse(comp));
  return {
    id: comp.id,
    name: comp.name,
    nameEn: comp.nameEn,
    tier: comp.tier,
    avgPlace: comp.avgPlace,
    top4Rate: comp.top4Rate,
    pickRate: comp.pickRate,
    tags: comp.tags,
    gamesSampled: comp.gamesSampled,
    ...(comp.analysedBoards !== undefined ? { analysedBoards: comp.analysedBoards } : {}),
    ...(comp.lowSample ? { lowSample: true } : {}),
    ...(comp.curated ? { curated: true } : {}),
    ...(comp.detailScope ? { detailScope: comp.detailScope } : {}),
    ...(comp.offbeat ? { offbeat: comp.offbeat } : {}),
    units: comp.units.map(({ champId, row, col, stars, items }) => ({ champId, row, col, stars, items })),
    ...(comp.itemDeltas ? {
      itemDeltas: comp.itemDeltas.map(({ itemId, games, avgPlace, placeDelta, holders }) => ({
        itemId, games, avgPlace, placeDelta, ...(holders ? { holders: holders.map(({ champId, games: n }) => ({ champId, games: n })) } : {}),
      })),
    } : {}),
    emblemUse,
  };
});

const sync = payload.sync;
// The tests resolve the fixture's units and emblems with this set's rules
const source = { setNumber: sync?.setNumber ?? LIVE_SET_NUMBER, region: sync?.region, builtAt: sync?.lastSyncAt, patchLabel: sync?.patchLabel, approximated };
// One comp per line: small diffs when a fixture is refreshed
writeFileSync(output, `{"source":${JSON.stringify(source)},"comps":[\n${comps.map((comp) => JSON.stringify(comp)).join(',\n')}\n]}\n`);
console.log(`${output}: ${comps.length} comps, emblemUse approximated on ${approximated}`);

function approximateEmblemUse(comp: MetaComp): EmblemUse[] {
  const boards = comp.analysedBoards ?? 0;
  if (!boards) return [];
  return (comp.itemDeltas ?? []).flatMap((row): EmblemUse[] => {
    const itemId = canonicalEmblemId(rules!, row.itemId);
    if (!itemId || row.games < MIN_COPIES) return [];
    return [{
      itemId,
      boards: row.games,
      copies: row.games,
      countedBy: 'board',
      share: Math.round((row.games / boards) * 10_000) / 10_000,
      holders: (row.holders ?? []).map((holder) => {
        const build = (comp.bisDeltas?.[holder.champId] ?? [])
          .filter((combo) => combo.items.includes(itemId))
          .sort((a, b) => b.games - a.games)[0];
        return { unitId: holder.champId, copies: holder.games, ...(build ? { items: build.items.slice(0, 3) } : {}) };
      }),
    }];
  }).sort((a, b) => b.boards - a.boards);
}
