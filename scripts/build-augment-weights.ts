/**
 * src/data/augment-weights-set19.json: how often an augment is a good pick once its kind fits the board, one number per
 * augment family over ALL published guides (tftacademy.com's public guide API), never a list for one comp.
 * weight = (guides that pick it + 3 × its kind's rate) / (guides whose board it fits + 3).
 * Also prints how often a row names a kind the guide picked, each guide scored with weights learned without it, next to
 * rows drawn at random. Run after a set change or a big patch:
 *   npm run build:augment-weights
 */
import { writeFileSync } from 'node:fs';
import { augmentCandidates, augmentFamily, type AugmentCandidate } from '../src/lib/comp-augment-groups';
import { champById } from '../src/data/gameData';
import type { MetaComp } from '../src/types/tft';

interface Guide {
  id: string;
  mainChampion: { apiName: string };
  finalComp: Array<{ apiName: string }>;
  augments?: Array<{ apiName: string }>;
}
type Match = { comp: MetaComp; guide: Guide; fits: AugmentCandidate[]; picks: Set<string> };

const get = async <T>(url: string): Promise<T> => (await fetch(url)).json() as Promise<T>;
const [{ guides }, ...regions] = await Promise.all([
  get<{ guides: Guide[] }>('https://tftacademy.com/api/tierlist/comps?set=19'),
  ...['VN2', 'GLOBAL'].map((r) => get<{ comps: MetaComp[] }>(`https://metatft.cc/api/tft/comps?region=${r}&tier=AUTO&lang=vi`)),
]);
const withPicks = guides.filter((g) => g.augments?.length);

/** The guide of the same comp: shared units, and its carry holds items on ours */
function guideFor(comp: MetaComp): Guide | null {
  const ours = new Set(comp.units.map((u) => u.champId));
  const holders = new Set(comp.units.filter((u) => u.items.length >= 2).map((u) => u.champId));
  const scored = withPicks.map((guide) => {
    const theirs = new Set(guide.finalComp.map((u) => u.apiName));
    const both = [...ours].filter((id) => theirs.has(id)).length;
    return { guide, s: both / (ours.size + theirs.size - both) + (holders.has(guide.mainChampion.apiName) ? 0.15 : -0.3) };
  });
  const best = scored.sort((a, b) => b.s - a.s)[0];
  return best && best.s >= 0.55 ? best.guide : null;
}

const matches: Match[] = regions.flatMap((r) => r.comps).filter((c) => c.units.every((u) => champById.has(u.champId))).flatMap((comp) => {
  const guide = guideFor(comp);
  return guide ? [{ comp, guide, fits: augmentCandidates(comp), picks: new Set(guide.augments!.map((a) => augmentFamily(a.apiName))) }] : [];
});

function learn(train: Match[]): Record<string, number> {
  const perGuide = new Map<string, number>();
  for (const m of train) perGuide.set(m.guide.id, (perGuide.get(m.guide.id) ?? 0) + 1);
  const fit = new Map<string, number>(), hit = new Map<string, number>(), kindFit = new Map<string, number>(), kindHit = new Map<string, number>(), kindOf = new Map<string, string>();
  const add = (map: Map<string, number>, k: string, w: number) => map.set(k, (map.get(k) ?? 0) + w);
  for (const m of train) {
    const w = 1 / perGuide.get(m.guide.id)!;
    for (const [family, kind] of new Map(m.fits.map((c) => [augmentFamily(c.id), c.kind]))) {
      kindOf.set(family, kind);
      add(fit, family, w);
      add(kindFit, kind, w);
      if (!m.picks.has(family)) continue;
      add(hit, family, w);
      add(kindHit, kind, w);
    }
  }
  const out: Record<string, number> = {};
  for (const [family, kind] of [...kindOf].sort()) {
    const rate = ((kindHit.get(kind) ?? 0) + 0.1) / (kindFit.get(kind)! + 3);
    out[family] = Math.round((((hit.get(family) ?? 0) + 3 * rate) / (fit.get(family)! + 3)) * 1000) / 1000;
  }
  return out;
}

/** Rows as the page builds them, by best-first score; `weights` null = random order */
function rowKeys(m: Match, weights: Record<string, number> | null, n: number): string[] {
  const best = new Map<string, Map<string, number>>();
  for (const c of m.fits) best.set(c.key, (best.get(c.key) ?? new Map()).set(augmentFamily(c.id), weights ? (weights[augmentFamily(c.id)] ?? 0) * c.share : 0));
  const score = (fams: Map<string, number>) => 1 - [...fams.values()].sort((a, b) => b - a).slice(0, 3).reduce((p, w) => p * (1 - w), 1);
  return [...best].map(([key, f]) => [key, weights ? score(f) : Math.random()] as const).sort((a, b) => b[1] - a[1]).slice(0, n).map(([key]) => key);
}
for (const n of [2, 3]) {
  let right = 0, random = 0, total = 0;
  for (const m of matches) {
    const picked = new Set(m.fits.filter((c) => m.picks.has(augmentFamily(c.id))).map((c) => c.key));
    const keys = rowKeys(m, learn(matches.filter((x) => x.guide.id !== m.guide.id)), n);
    right += keys.filter((k) => picked.has(k)).length;
    total += keys.length;
    for (let i = 0; i < 20; i++) random += rowKeys(m, null, n).filter((k) => picked.has(k)).length / 20;
  }
  console.log(`${n} rows: ${Math.round((100 * right) / total)}% name a kind the guide picked · random rows ${Math.round((100 * random) / total)}%`);
}

const weights = learn(matches);
if (matches.length < 30) throw new Error(`only ${matches.length} comps match a guide: file left as it was`);
writeFileSync('src/data/augment-weights-set19.json', `${JSON.stringify(weights, null, 1)}\n`);
console.log(`${matches.length} comps · ${new Set(matches.map((m) => m.guide.id)).size} guides · ${Object.keys(weights).length} augment families`);
