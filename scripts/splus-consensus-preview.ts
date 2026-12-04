/**
 * Dry run of the daily S+ pick on live data: our comps from metatft.cc (GLOBAL) + the public tier lists.
 * Prints the candidate table; writes nothing. Run: npm run splus:preview
 */
import { fetchAllExternalTiers } from '../src/lib/consensus/external-tier-sources';
import { scoreSplus } from '../src/lib/consensus/consensus-splus-scoring';
import type { MetaComp } from '../src/types/tft';

const site = process.env.SITE_URL || 'https://metatft.cc';
const [compsRes, sources] = await Promise.all([
  fetch(`${site}/api/tft/comps?region=GLOBAL`).then((r) => r.json() as Promise<{ comps: MetaComp[] }>),
  fetchAllExternalTiers(),
]);

for (const s of sources) console.log(`source ${s.source.padEnd(10)} ${String(s.comps.length).padStart(3)} comps ${s.error ?? ''}`);
const result = scoreSplus(compsRes.comps, sources, []);
console.log(`\nS+ picks: ${result.picks.join(', ') || '(none)'}\n`);
for (const c of result.candidates) {
  const votes = Object.entries(c.votes).map(([k, v]) => `${k}:${v!.tier}`).join(' ');
  console.log(
    `${c.splus ? 'S+' : '  '} ${c.name.slice(0, 30).padEnd(30)} n=${String(c.games).padStart(4)} avg=${c.avgPlace.toFixed(2)} sh=${c.shrunkAvg.toFixed(2)} t4=${c.top4Rate} | ours=${c.ours.toFixed(2)} cons=${c.consensus.toFixed(2)} comb=${c.combined.toFixed(2)} ${c.reason ?? ''} | ${votes}`
  );
}

// Tier nudges from the site consensus (70% ours / 30% theirs)
const listed = Object.entries(result.consensus ?? {});
console.log(`\nconsensus: ${listed.length} comps listed by >= 3 sites`);
for (const c of compsRes.comps.slice(0, 25)) {
  const v = result.consensus?.[c.id];
  if (v) console.log(`  ${c.tier.padEnd(2)} ${c.name.slice(0, 30).padEnd(30)} sites=${v.n} c=${v.c.toFixed(2)}`);
}
