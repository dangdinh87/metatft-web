/**
 * Contest, from the 8 boards of each stored match: how often another player in the same lobby plays the same comp, and
 * the comp's avg place then against when it is alone (the big sites' "contest rate").
 *
 * No matchups ("Khó chịu khi gặp" / "Dễ thở khi gặp", removed 26/12/2026): between two separate samples of 16k VN2 boards
 * the comp × comp effects barely agreed (r = 0.16) and as many cleared the 2-sigma bar as chance alone gives. The
 * contested cost does repeat (r = 0.73).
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

export const CONTEST_MIN_GAMES = 15;
/** Contested boards behind a stated cost ("tụt khoảng 1 hạng"): under it an average wobbles by half a place */
export const CONTEST_COST_MIN_GAMES = 30;
/** Spread of one board's place in an 8-player lobby (uniform 1-8): an avg over n boards moves ±SD/√n by chance */
const PLACE_SD = 2.29;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Places the comp loses when contested, or null when the gap is within twice its chance spread or the sample is thin */
export function contestCost(c: CompContest | undefined): number | null {
  if (!c || c.contestedGames < CONTEST_COST_MIN_GAMES || !(c.rate > 0)) return null;
  const alone = (c.contestedGames * 100) / c.rate - c.contestedGames;
  if (alone < CONTEST_COST_MIN_GAMES) return null;
  const cost = c.avgContested - c.avgAlone;
  return cost >= 2 * PLACE_SD * Math.sqrt(1 / c.contestedGames + 1 / alone) ? round2(cost) : null;
}

export function computeLobbySignals(boards: ReadonlyArray<LobbyBoard>, minGames: number): Map<string, CompContest> {
  const byMatch = new Map<string, LobbyBoard[]>();
  for (const b of boards) {
    const arr = byMatch.get(b.matchId) ?? [];
    arr.push(b);
    byMatch.set(b.matchId, arr);
  }

  // Per comp: its own boards and the ones with another board of the same comp in the lobby
  const own = new Map<string, { n: number; sum: number; cN: number; cSum: number }>();
  for (const lobby of byMatch.values()) {
    for (const b of lobby) {
      if (!b.compId) continue;
      const s = own.get(b.compId) ?? { n: 0, sum: 0, cN: 0, cSum: 0 };
      own.set(b.compId, s);
      s.n += 1;
      s.sum += b.placement;
      if (lobby.some((o) => o !== b && o.compId === b.compId)) {
        s.cN += 1;
        s.cSum += b.placement;
      }
    }
  }

  const out = new Map<string, CompContest>();
  for (const [compId, s] of own) {
    const aloneN = s.n - s.cN;
    if (s.n < minGames || s.cN < CONTEST_MIN_GAMES || aloneN < CONTEST_MIN_GAMES) continue;
    out.set(compId, {
      rate: round1((s.cN / s.n) * 100),
      avgContested: round2(s.cSum / s.cN),
      avgAlone: round2((s.sum - s.cSum) / aloneN),
      contestedGames: s.cN,
    });
  }
  return out;
}
