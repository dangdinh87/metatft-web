/**
 * When a freshly built ladder may replace the stored copy (audit P2-18).
 *
 * A name lookup that hits Riot's rate limit leaves a placeholder ("Kỳ Thủ #3 (abc123)") in that row. Such a
 * ladder was never saved over a stored one, so on a server where some lookup always failed the stored copy
 * stopped moving: EUW1 was 37.5 h old and KR 36.8 h on 10/12. Now a partial ladder replaces the stored one
 * when it has no more placeholders than it, or once the stored copy is LADDER_PARTIAL_OVERWRITE_MS old:
 * fresh LP and order beat a complete list from yesterday, and the known names carry over anyway (the next
 * refresh primes the name cache from the saved rows and only looks up the placeholders again).
 */
import type { LeaderboardEntry } from '../src/types/tft';

export const LADDER_PLACEHOLDER_RE = /^(Kỳ Thủ #|Top #)/;
export const LADDER_PARTIAL_OVERWRITE_MS = 3 * 3_600_000;

export function ladderPlaceholders(entries: ReadonlyArray<Pick<LeaderboardEntry, 'riotId'>> | undefined): number {
  return (entries ?? []).filter((e) => LADDER_PLACEHOLDER_RE.test(e.riotId ?? '')).length;
}

/**
 * `nextChallengerFailed`: Riot's Challenger call failed, so the fresh ladder starts at Grandmaster. It must
 * not replace a stored copy that has Challenger rows until that copy is LADDER_PARTIAL_OVERWRITE_MS old.
 */
export function shouldSaveLadder(
  next: ReadonlyArray<Pick<LeaderboardEntry, 'riotId'>>,
  stored: { entries?: ReadonlyArray<Pick<LeaderboardEntry, 'riotId' | 'tierKey'>>; updatedAt: number } | null,
  nowMs: number,
  nextChallengerFailed = false
): boolean {
  if (!stored?.entries?.length) return true;
  const storedOld = nowMs - stored.updatedAt >= LADDER_PARTIAL_OVERWRITE_MS;
  if (nextChallengerFailed && !storedOld && stored.entries.some((e) => (e.tierKey ?? '').toLowerCase() === 'challenger')) {
    return false;
  }
  const missing = ladderPlaceholders(next);
  if (missing === 0 || storedOld) return true;
  return missing <= ladderPlaceholders(stored.entries);
}
