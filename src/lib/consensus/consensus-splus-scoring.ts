/**
 * Daily S+ pick: our own ranked numbers + the consensus of public tier lists.
 *
 *   ours      = how far the comp's sample-shrunk avg placement sits below the lobby mean (0..1)
 *   consensus = mean of every reachable source's tier score for the comp (0 when a source doesn't list it)
 *   combined  = 0.5 × ours + 0.5 × consensus
 *
 * A comp becomes S+ when it has a trusted sample, enough boards (not tooRareForTopTier), top-4 ≥ 55%, ours ≥ 0.4, consensus ≥ 0.4 and
 * combined ≥ ENTER; one that was S+
 * yesterday stays while combined ≥ STAY (no daily flicker). At most MAX_PICKS. Owner-curated comps are
 * S+ regardless and are not counted here.
 */
import type { MetaComp } from '../../types/tft';
import { championToken, type ExternalComp, type ExternalSourceId, type SourceFetchResult } from './external-tier-sources';

export const SPLUS_RULES = {
  /** Pseudo-games at the lobby mean (4.5) added before ranking: stricter than the S tier's 15 */
  priorGames: 40,
  minGames: 100,
  minTop4: 55,
  /** Both sides must back the comp: our numbers and the other sites */
  minOurs: 0.4,
  minConsensus: 0.4,
  enter: 0.62,
  stay: 0.52,
  maxPicks: 3,
  /** An external comp maps to ours when they share ≥ this many champions… */
  minSharedUnits: 5,
  /** …and that is ≥ this share of the smaller lineup */
  minOverlap: 0.6,
} as const;

export const RARE_TIER_RULES = {
  /** % of boards a comp needs to hold S, A or S+ on its own */
  minPick: 1,
  /** …or this much with other sites backing it */
  minPickWithBacking: 0.5,
  /** Sites that must rank it A or better (vote score ≥ 0.6) */
  minHighVotes: 2,
} as const;

/**
 * A comp on too few boards to hold S, A or S+: its average placement is flattering, since only players
 * already winning get to finish its board. Same rule for every top tier (12/12/2026: Phi Thường
 * Malzahar, 0.29% of boards at 3.05, was today's first S+ pick and pushed Pentakill Rock Kayle, 6.7%,
 * out of the three S+ slots, while capRareTopTiers already kept it from S and A).
 */
export function tooRareForTopTier(pickRate: number | undefined, highVotes: number): boolean {
  const R = RARE_TIER_RULES;
  const pick = pickRate ?? 0;
  if (pick >= R.minPick) return false;
  return !(pick >= R.minPickWithBacking && highVotes >= R.minHighVotes);
}

export interface SplusCandidate {
  id: string;
  name: string;
  games: number;
  avgPlace: number;
  shrunkAvg: number;
  top4Rate: number;
  winRate: number;
  ours: number;
  consensus: number;
  combined: number;
  /** Source → { tier label, score } for the source's best matching comp */
  votes: Partial<Record<ExternalSourceId, { tier: string; score: number; title: string }>>;
  splus: boolean;
  reason?: string;
}

export interface SplusDailyResult {
  day: string;
  computedAt: number;
  sources: { source: ExternalSourceId; comps: number; error?: string }[];
  picks: string[];
  candidates: SplusCandidate[];
  /**
   * Every comp listed by ≥ CONSENSUS_MIN_SOURCES sites: mean tier score over the sites that list it (c)
   * and how many do (n). Nudges tier letters toward the other sites (applyConsensusTiers).
   */
  consensus?: Record<string, { c: number; n: number }>;
  /** Per comp: how many sites rank it A or better (vote score ≥ 0.6) — capRareTopTiers lets a rare comp keep S/A on this */
  highVotes?: Record<string, number>;
  /** TFT Academy's comp lineups (champion tokens): the frame mergeArchetypeVariants groups our variants by */
  archetypes?: Array<{ title: string; units: string[] }>;
}

/** Sites that must list a comp before their tiers nudge ours */
export const CONSENSUS_MIN_SOURCES = 3;
/** Share of the tier decided by the other sites (the rest is our own numbers) */
export const CONSENSUS_TIER_WEIGHT = 0.3;

/** Mean site tier score (1 = top tier) as a placement-equivalent on our scale: S ≈ 3.85, A ≈ 4.25, B ≈ 4.55 */
export function consensusToPlacement(c: number): number {
  return 4.85 - c;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function compTokens(comp: Pick<MetaComp, 'units'>): string[] {
  return [...new Set((comp.units || []).map((u) => championToken(u.champId)).filter(Boolean))];
}

/** Share of the smaller lineup the two have in common, or 0 when below the match rules */
export function lineupOverlap(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const set = new Set(a);
  const shared = b.filter((t) => set.has(t)).length;
  if (shared < SPLUS_RULES.minSharedUnits) return 0;
  const share = shared / Math.min(a.length, b.length);
  return share >= SPLUS_RULES.minOverlap ? share : 0;
}

/** Each external comp votes for the single comp of ours it overlaps most (ties: first in list order) */
export function assignVotes(
  comps: MetaComp[],
  sources: SourceFetchResult[]
): Map<string, SplusCandidate['votes']> {
  const tokens = comps.map((c) => ({ id: c.id, t: compTokens(c) }));
  const votes = new Map<string, SplusCandidate['votes']>();
  for (const src of sources) {
    for (const ext of src.comps) {
      let best: { id: string; overlap: number } | null = null;
      for (const c of tokens) {
        const o = lineupOverlap(c.t, ext.units);
        if (o > 0 && (!best || o > best.overlap)) best = { id: c.id, overlap: o };
      }
      if (!best) continue;
      const v = votes.get(best.id) ?? {};
      const prev = v[ext.source];
      if (!prev || ext.score > prev.score) v[ext.source] = { tier: ext.tierLabel, score: ext.score, title: ext.title };
      votes.set(best.id, v);
    }
  }
  return votes;
}

export function scoreSplus(
  comps: MetaComp[],
  sources: SourceFetchResult[],
  previousPicks: string[],
  now = Date.now()
): SplusDailyResult {
  const live = sources.filter((s) => s.comps.length > 0);
  const votes = assignVotes(comps, live);
  const prev = new Set(previousPicks);
  const R = SPLUS_RULES;

  const candidates: SplusCandidate[] = comps
    .filter((c) => !c.curated && (c.gamesSampled ?? 0) > 0)
    .map((c) => {
      const n = c.gamesSampled ?? 0;
      const shrunkAvg = (c.avgPlace * n + 4.5 * R.priorGames) / (n + R.priorGames);
      const ours = Math.max(0, Math.min(1, (4.5 - shrunkAvg) / 0.8));
      const v = votes.get(c.id) ?? {};
      const consensus = live.length > 0 ? live.reduce((s, src) => s + (v[src.source]?.score ?? 0), 0) / live.length : 0;
      const combined = 0.5 * ours + 0.5 * consensus;
      let reason: string | undefined;
      const high = Object.values(v).filter((x) => (x?.score ?? 0) >= 0.6).length;
      if (c.lowSample || n < R.minGames) reason = 'ít trận';
      else if (tooRareForTopTier(c.pickRate, high)) reason = 'ít người chơi';
      else if (c.top4Rate < R.minTop4) reason = 'top 4 thấp';
      else if (ours < R.minOurs) reason = 'số liệu mình chưa đủ mạnh';
      else if (consensus < R.minConsensus) reason = 'nguồn khác chưa đồng thuận';
      else if (combined < (prev.has(c.id) ? R.stay : R.enter)) reason = 'điểm chưa đủ';
      return {
        id: c.id,
        name: c.name,
        games: n,
        avgPlace: c.avgPlace,
        shrunkAvg: round2(shrunkAvg),
        top4Rate: c.top4Rate,
        winRate: c.winRate,
        ours: round2(ours),
        consensus: round2(consensus),
        combined: round2(combined),
        votes: v,
        splus: !reason,
        reason,
      };
    })
    .sort((a, b) => b.combined - a.combined);

  const consensus: Record<string, { c: number; n: number }> = {};
  for (const [id, v] of votes) {
    const listed = Object.values(v);
    if (listed.length < CONSENSUS_MIN_SOURCES) continue;
    consensus[id] = { c: round2(listed.reduce((sum, x) => sum + (x?.score ?? 0), 0) / listed.length), n: listed.length };
  }

  const highVotes: Record<string, number> = {};
  for (const [id, v] of votes) {
    const high = Object.values(v).filter((x) => (x?.score ?? 0) >= 0.6).length;
    if (high > 0) highVotes[id] = high;
  }
  const archetypes = sources
    .filter((s) => s.source === 'tftacademy')
    .flatMap((s) => s.comps)
    .filter((c) => c.units.length >= 5)
    .map((c) => ({ title: c.title, units: [...new Set(c.units)] }));

  const picks: string[] = [];
  for (const c of candidates) {
    if (!c.splus) continue;
    if (picks.length >= R.maxPicks) {
      c.splus = false;
      c.reason = 'quá số suất';
      continue;
    }
    picks.push(c.id);
  }

  return {
    day: new Date(now + 7 * 3_600_000).toISOString().slice(0, 10), // Vietnam calendar day
    computedAt: now,
    sources: sources.map((s) => ({ source: s.source, comps: s.comps.length, ...(s.error ? { error: s.error } : {}) })),
    picks,
    candidates: candidates.slice(0, 15),
    consensus,
    highVotes,
    archetypes,
  };
}

/** Mark today's picks as S+ (read-time overlay; stored payloads keep their computed tier) */
export function applySplusPicks(comps: MetaComp[], picks: readonly string[]): MetaComp[] {
  if (picks.length === 0) return comps;
  const set = new Set(picks);
  return comps.map((c) => (set.has(c.id) && !c.curated ? { ...c, tier: 'S+' as const, consensusPick: true } : c));
}

export type { ExternalComp };
