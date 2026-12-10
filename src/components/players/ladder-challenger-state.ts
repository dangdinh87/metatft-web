/**
 * What the ladder may say about Challenger (audit 10/12/2026 P2-18). When Riot's Challenger call failed,
 * the server starts the ladder at Grandmaster and the page said "Thách Đấu · chưa mở" / "Chưa ai lên Thách
 * Đấu" as a fact. Only an explicit `challengerFailed: false` (the call answered) lets it say so; a ladder
 * without the field (older server, older saved copy) is "unknown" and claims nothing. Pure, tested in
 * scripts/test-ladder-challenger-state.ts.
 */
export type ChallengerState =
  /** The top row is Challenger */
  | 'present'
  /** Riot answered the Challenger call with nobody in it */
  | 'not-open'
  /** The Challenger call failed: the rows start lower because of that */
  | 'failed'
  /** No Challenger row and no word on why */
  | 'unknown';

/** The server's flag as the page keeps it: true / false only when the payload said so. */
export function readChallengerFailed(payload: unknown): boolean | undefined {
  const v = (payload as { challengerFailed?: unknown } | null | undefined)?.challengerFailed;
  return typeof v === 'boolean' ? v : undefined;
}

export function challengerState(
  entries: ReadonlyArray<{ tierKey?: string }>,
  challengerFailed: boolean | undefined
): ChallengerState {
  if (entries.length === 0) return challengerFailed === true ? 'failed' : 'unknown';
  if ((entries[0].tierKey ?? '').toLowerCase() === 'challenger') return 'present';
  if (challengerFailed === true) return 'failed';
  if (challengerFailed === false) return 'not-open';
  return 'unknown';
}
