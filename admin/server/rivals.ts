/**
 * Where the other TFT sites put the comps we list, and the strong comps they list that we do not. Reads the same
 * public pages the site's own daily consensus reads (src/lib/consensus), once a day.
 */
import { assignVotes, compTokens, lineupOverlap } from '../../src/lib/consensus/consensus-splus-scoring';
import { fetchAllExternalTiers, type ExternalSourceId, type SourceFetchResult } from '../../src/lib/consensus/external-tier-sources';
import type { MetaComp } from '../../src/types/tft';
import { getJson, SITE, unitOrder } from './site';

export const RIVAL_NAMES: Record<ExternalSourceId, string> = {
  tftacademy: 'TFT Academy', tacticstools: 'tactics.tools', blitz: 'Blitz', opgg: 'OP.GG', tftactics: 'TFTactics',
  tftflow: 'TFT Flow', tencent: 'Tencent', lolchess: 'LoLCHESS', tftcoach: 'TFT Coach',
};
export type Votes = Partial<Record<ExternalSourceId, string>>;
export interface RivalState {
  sources: Array<{ id: ExternalSourceId; name: string; comps: number; error: string | null }>;
  ours: Array<{ id: string; name: string; tier: string; units: string[]; votes: Votes; score: number | null }>;
  /** `near`: the comp of ours with the same carry, when theirs fields different units around it */
  missing: Array<{ title: string; units: string[]; votes: Votes; near?: string }>;
}

/** Strong on at least two sites and matching no comp of ours */
export function missingComps(comps: MetaComp[], sources: SourceFetchResult[]): RivalState['missing'] {
  const ours = comps.map(compTokens);
  const carries = comps.map((c) => ({ name: c.name, lead: unitOrder(c)[0].replace(/^DA_|\d+$/g, '').toLowerCase(), units: compTokens(c) }));
  const groups: RivalState['missing'] = [];
  for (const s of sources) {
    for (const c of s.comps) {
      if (c.score < 0.6 || c.units.length < 5 || ours.some((t) => lineupOverlap(t, c.units) > 0)) continue;
      const same = groups.find((g) => lineupOverlap(g.units, c.units) > 0);
      if (same) same.votes[s.source] ??= c.tierLabel;
      else groups.push({ title: c.title, units: c.units, votes: { [s.source]: c.tierLabel } });
    }
  }
  const near = (g: { units: string[] }) => carries.find((o) => o.lead === g.units[0] && o.units.filter((u) => g.units.includes(u)).length >= 4)?.name;
  return groups.filter((g) => Object.keys(g.votes).length >= 2).map((g) => ({ ...g, near: near(g) }))
    .sort((a, b) => Number(!!a.near) - Number(!!b.near) || Object.keys(b.votes).length - Object.keys(a.votes).length).slice(0, 12);
}

export async function readRivals(): Promise<RivalState> {
  const [{ comps }, sources] = await Promise.all([getJson<{ comps: MetaComp[] }>(`${SITE}/api/tft/comps`), fetchAllExternalTiers()]);
  if (!sources.some((s) => s.comps.length)) throw new Error('Không web nào trả lời');
  const votes = assignVotes(comps, sources);
  return {
    sources: sources.map((s) => ({ id: s.source, name: RIVAL_NAMES[s.source], comps: s.comps.length, error: s.error ?? null })),
    ours: comps.map((c) => {
      const v = Object.entries(votes.get(c.id) ?? {}) as Array<[ExternalSourceId, { tier: string; score: number }]>;
      return {
        id: c.id, name: c.name, tier: c.tier, units: unitOrder(c).slice(0, 5),
        votes: Object.fromEntries(v.map(([id, x]) => [id, x.tier])),
        score: v.length ? Number((v.reduce((s, [, x]) => s + x.score, 0) / v.length).toFixed(2)) : null,
      };
    }),
    missing: missingComps(comps, sources),
  };
}
