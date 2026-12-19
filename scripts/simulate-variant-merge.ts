/**
 * Diagnostic: replay the read-time variant merge on a stored tier list and print every fold with its
 * placement gap, for several placement-gap bounds (production has none since 19/12/2026; the bound stays a
 * parameter of mergeArchetypeVariants). For the full before/after against MetaTFT see audit-merge-vs-metatft.ts.
 *
 *   node .cache/simulate-variant-merge.mjs <comps.json (MetaComp[])> <splus-snapshot body.json>
 */
import fs from 'node:fs';
import { mergeArchetypeVariants } from '../src/lib/consensus/archetype-merge';
import { tierFromAvgPlace } from '../src/lib/stats/place-tier';
import type { MetaComp } from '../src/types/tft';

const [compsFile, splusFile] = process.argv.slice(2);
const comps = JSON.parse(fs.readFileSync(compsFile, 'utf8')) as MetaComp[];
const frames = JSON.parse(fs.readFileSync(splusFile, 'utf8')).archetypes ?? [];
const rankTier = (avg: number, games: number) => tierFromAvgPlace((avg * games + 4.5 * 40) / (games + 40), 4.5);
const byId = new Map(comps.map((c) => [c.id, c]));

for (const gap of [Number.POSITIVE_INFINITY, 1.5, 1, 0.75, 0.5]) {
  const merged = mergeArchetypeVariants(comps, frames, rankTier, gap);
  const folds = merged.filter((c) => c.mergedIds?.length);
  console.log(`\n== gap ≤ ${gap === Number.POSITIVE_INFINITY ? '∞ (hiện tại)' : gap}: ${folds.length} đội gộp, ${comps.length - merged.length} biến thể bị nhập`);
  for (const c of folds) {
    const home = byId.get(c.id)!;
    const parts = c.mergedIds!.map((id) => {
      const v = byId.get(id)!;
      return `${id} ${v.gamesSampled}v ${v.avgPlace.toFixed(2)} (${(v.avgPlace - home.avgPlace >= 0 ? '+' : '') + (v.avgPlace - home.avgPlace).toFixed(2)})`;
    });
    console.log(`  ${c.name} ${home.avgPlace.toFixed(2)} ${home.tier} → ${c.avgPlace.toFixed(2)} ${c.tier} ← ${parts.join(' · ')}`);
  }
}
