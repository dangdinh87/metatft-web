/**
 * How many of the 50 wordings in eval-comp-search.cases.ts the comp search answers as the player meant, on the list the
 * site serves now. Not a test (the list changes by the hour): run it after touching comp-query*.ts.
 *
 *   npm run eval:comp-search                 VN2 and GLOBAL
 *   npm run eval:comp-search -- file.json    a saved /api/tft/comps answer
 *
 * A wording passes when a comp is found if one fits, the first three rows fit, at most a quarter of the rows are strays,
 * and the first row is built around the unit asked for. Wordings no listed comp fits are left out of the count.
 */
import { readFileSync } from 'node:fs';
import { parseCompQuery } from '../src/components/comps/comp-query';
import { compLexicon, findComps } from '../src/components/comps/comp-query-index';
import { tierThenAvgPlace } from '../src/components/comps/comp-list-order';
import type { MetaComp } from '../src/types/tft';
import { SEARCH_CASES, type SearchCase } from './eval-comp-search.cases';

const fits = (k: SearchCase, comps: readonly MetaComp[]) => comps.filter((c) => !c.lowSample && k.want(c));

function problem(k: SearchCase, comps: readonly MetaComp[], found: readonly MetaComp[]): string | null {
  const fitting = fits(k, comps);
  if (found.length === 0) return `nothing found, ${fitting.length} comps fit`;
  const strayTop = found.slice(0, 3).filter((c) => !k.want(c));
  if (strayTop.length > 0) return `in the first rows: ${strayTop.map((c) => c.name).join(', ')}`;
  const strays = found.filter((c) => !k.want(c)).length;
  if (strays / found.length > 0.25) return `${strays} of ${found.length} rows do not fit`;
  if (k.first && found.some(k.first) && !k.first(found[0])) return `${found[0].name} on top is not built around it`;
  return null;
}

async function lists(): Promise<Array<[string, MetaComp[]]>> {
  const files = process.argv.slice(2);
  if (files.length > 0) return files.map((f) => [f, JSON.parse(readFileSync(f, 'utf8')).comps]);
  return Promise.all(
    ['VN2', 'GLOBAL'].map(async (region): Promise<[string, MetaComp[]]> => {
      const res = await fetch(`https://metatft.cc/api/tft/comps?region=${region}&lang=vi`);
      return [region, ((await res.json()) as { comps: MetaComp[] }).comps];
    })
  );
}

for (const [name, comps] of await lists()) {
  const sorted = [...comps].sort(tierThenAvgPlace);
  const lexicon = compLexicon(comps);
  const failed: string[] = [];
  const asked = SEARCH_CASES.filter((k) => fits(k, comps).length > 0);
  for (const k of asked) {
    const { needs, unknown } = parseCompQuery(k.q, lexicon);
    const found = needs.length > 0 ? findComps(sorted, needs) : unknown.length > 0 ? [] : sorted.filter((c) => !c.lowSample);
    const why = problem(k, comps, found);
    if (why) failed.push(`  "${k.q}": ${why}`);
  }
  console.log(`${name}: ${asked.length - failed.length}/${asked.length} as meant`);
  if (failed.length > 0) console.log(failed.join('\n'));
}
