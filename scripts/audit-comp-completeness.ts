/**
 * Every live comp (VN2 + GLOBAL, default rank) against the completeness checks of comp-completeness.ts.
 * Run: npx esbuild scripts/audit-comp-completeness.ts --bundle --platform=node --format=esm --define:import.meta.glob=Object \
 *        --outfile=.cache/audit-comp-completeness.mjs && node .cache/audit-comp-completeness.mjs [base url]
 */
import { missingCompSections } from '../src/components/comps/comp-completeness';
import { alignLineupWithPresence } from '../src/lib/clustering/lineup-presence-align';
import { dropForeignLevelLineups } from '../src/lib/clustering/level-boards';
import type { MetaComp } from '../src/types/tft';

const base = process.argv[2] ?? 'https://metatft.cc';
let total = 0;
let bad = 0;
let liveBad = 0;
for (const region of ['VN2', 'GLOBAL']) {
  const res = await fetch(`${base}/api/tft/comps?region=${region}&tier=AUTO&lang=vi`);
  const { comps = [] } = (await res.json()) as { comps?: MetaComp[] };
  for (const c of comps) {
    if (c.offbeat) continue;
    total++;
    // As served today, and after this build's read-time lineup pass
    const live = missingCompSections(c);
    const aligned = alignLineupWithPresence(c);
    const fixed = missingCompSections({ ...aligned, levelBoards: dropForeignLevelLineups(aligned.levelBoards, aligned.units) });
    if (live.length) liveBad++;
    if (fixed.length) {
      bad++;
      console.log(`${region}\t${c.name}\t${c.playstyle}\tlv[${(c.levelBoards ?? []).map((l) => l.level).join(',')}]\t${fixed.join(', ')}`);
    } else if (live.length) console.log(`fixed\t${region}\t${c.name}\t${live.join(', ')}`);
  }
}
console.log(`\nserved now: ${liveBad}/${total} miss a section · with this build: ${bad}/${total}`);
