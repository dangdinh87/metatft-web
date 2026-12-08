/**
 * What a comp's lobbies say about it, from the 8 boards of each stored match:
 *
 * - Contest: how often another player in the same lobby plays the same comp, and the comp's avg place
 *   when contested against when alone (the big sites' "contest rate").
 * - Matchups: the comp's avg place in lobbies that also hold comp B, against its own average, minus what
 *   comp B does to every board (a strong B pushes everyone down; that part is not a matchup). What is left
 *   is the comp's own trouble (or comfort) with B: MetaTFT's "Counters".
 *
 * Pure: meta-engine passes the boards with their comp id. Nothing is returned below the sample minimums.
 */

export interface LobbyBoard {
  matchId: string;
  compId: string | null;
  placement: number;
}

export interface CompContest {
  /** % of the comp's boards with another board of the same comp in the lobby */
  rate: number;
  /** Avg place on contested boards / on the others */
  avgContested: number;
  avgAlone: number;
  contestedGames: number;
}

export interface CompMatchup {
  compId: string;
  /** The comp's boards in lobbies with compId */
  games: number;
  /** The comp's avg place in those lobbies */
  avgPlace: number;
  /** Matchup effect in places: > 0 = the comp places worse with compId in the lobby than compId explains */
  delta: number;
}

export const CONTEST_MIN_GAMES = 15;
export const MATCHUP_MIN_GAMES = 25;
export const MATCHUP_MIN_EFFECT = 0.25;
/** Spread of one board's place in an 8-player lobby (uniform 1-8): an avg over n boards moves ±SD/√n by chance */
const PLACE_SD = 2.29;
const MATCHUPS_PER_SIDE = 3;
/** Avg place of a board in an 8-player lobby */
const LOBBY_MEAN = 4.5;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeLobbySignals(
  boards: ReadonlyArray<LobbyBoard>,
  minGames: number
): Map<string, { contest?: CompContest; hardMatchups: CompMatchup[]; easyMatchups: CompMatchup[] }> {
  const byMatch = new Map<string, LobbyBoard[]>();
  for (const b of boards) {
    const arr = byMatch.get(b.matchId) ?? [];
    arr.push(b);
    byMatch.set(b.matchId, arr);
  }

  // Per comp: its own boards, contested split, and its placement per co-present comp
  const own = new Map<string, { n: number; sum: number; cN: number; cSum: number; with: Map<string, { n: number; sum: number }> }>();
  // Per comp B: avg place of every other board in B's lobbies (what B does to a random opponent)
  const effect = new Map<string, { n: number; sum: number }>();

  for (const lobby of byMatch.values()) {
    for (const b of lobby) {
      if (!b.compId) continue;
      const others = lobby.filter((o) => o !== b);
      const e = effect.get(b.compId) ?? { n: 0, sum: 0 };
      for (const o of others) {
        e.n += 1;
        e.sum += o.placement;
      }
      effect.set(b.compId, e);

      const s = own.get(b.compId) ?? { n: 0, sum: 0, cN: 0, cSum: 0, with: new Map() };
      s.n += 1;
      s.sum += b.placement;
      if (others.some((o) => o.compId === b.compId)) {
        s.cN += 1;
        s.cSum += b.placement;
      }
      for (const other of new Set(others.map((o) => o.compId).filter((id): id is string => !!id && id !== b.compId))) {
        const w = s.with.get(other) ?? { n: 0, sum: 0 };
        w.n += 1;
        w.sum += b.placement;
        s.with.set(other, w);
      }
      own.set(b.compId, s);
    }
  }

  const out = new Map<string, { contest?: CompContest; hardMatchups: CompMatchup[]; easyMatchups: CompMatchup[] }>();
  for (const [compId, s] of own) {
    if (s.n < minGames) continue;
    const avg = s.sum / s.n;
    const aloneN = s.n - s.cN;
    const contest =
      s.cN >= CONTEST_MIN_GAMES && aloneN >= CONTEST_MIN_GAMES
        ? {
            rate: round1((s.cN / s.n) * 100),
            avgContested: round2(s.cSum / s.cN),
            avgAlone: round2((s.sum - s.cSum) / aloneN),
            contestedGames: s.cN,
          }
        : undefined;

    const matchups: CompMatchup[] = [];
    for (const [other, w] of s.with) {
      if (w.n < MATCHUP_MIN_GAMES) continue;
      const e = effect.get(other);
      if (!e || e.n === 0) continue;
      const otherShift = e.sum / e.n - LOBBY_MEAN;
      const delta = w.sum / w.n - avg - otherShift;
      // Kept only past twice its chance spread (~95%): 25 boards wobble ±0.46 places on their own
      if (Math.abs(delta) < Math.max(MATCHUP_MIN_EFFECT, (2 * PLACE_SD) / Math.sqrt(w.n))) continue;
      matchups.push({ compId: other, games: w.n, avgPlace: round2(w.sum / w.n), delta: round2(delta) });
    }
    out.set(compId, {
      ...(contest ? { contest } : {}),
      hardMatchups: matchups.filter((m) => m.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, MATCHUPS_PER_SIDE),
      easyMatchups: matchups.filter((m) => m.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, MATCHUPS_PER_SIDE),
    });
  }
  return out;
}
