/**
 * The daily S+ pick is scored once a day on the pooled GLOBAL numbers (daily-splus-job) and laid over
 * every server and rank. At read time a pick keeps S+ only where the numbers shown with it pass the
 * numeric S+ rules too (sample, top 4, our placement score), in every bracket, the default one included:
 * VN2 Master+ showed Jhin Vladimir as S+ at 54.7% top 4 (rule: 55%), above S comps averaging 3.65 (audit
 * 10/12/2026 P2-2), and the default view of VN2, GLOBAL, NA1 and EUW1 kept the same Jhin at 53.3–54.7%
 * for the rest of the day (the job also keeps yesterday's picks unchecked when few sites answer).
 * The other sites' consensus is the same in every bracket, so it is not checked again.
 */
import type { MetaComp } from '../../types/tft';
import { SPLUS_RULES } from './consensus-splus-scoring';
import { tierFromAvgPlace } from '../stats/place-tier';

type SplusNumbers = Pick<MetaComp, 'gamesSampled' | 'avgPlace' | 'top4Rate' | 'lowSample'>;

/** Same numeric checks as scoreSplus (sample, top 4 ≥ minTop4, "ours" ≥ minOurs), on one bracket's numbers */
export function passesSplusNumbers(c: SplusNumbers): boolean {
  const R = SPLUS_RULES;
  const n = c.gamesSampled ?? 0;
  if (c.lowSample || n < R.minGames) return false;
  if (!(c.top4Rate >= R.minTop4)) return false;
  const shrunk = (c.avgPlace * n + 4.5 * R.priorGames) / (n + R.priorGames);
  const ours = Math.max(0, Math.min(1, (4.5 - shrunk) / 0.8));
  // S+ is the top of S: a pick whose own number is A-level here stays A/S, so a list sorted by avg place
  // never shows S+ under an A comp (owner 14/12/2026: Jhin S+ at 4.06 under True Damage Senna A at 3.96)
  return ours >= R.minOurs && tierFromAvgPlace(shrunk, 4.5) === 'S';
}

/** Today's picks that hold S+ in this list: those present whose numbers here pass the S+ rules */
export function bracketSplusPicks(comps: readonly MetaComp[], picks: readonly string[]): string[] {
  if (picks.length === 0) return [];
  const byId = new Map(comps.map((c) => [c.id, c]));
  return picks.filter((id) => {
    const c = byId.get(id);
    return Boolean(c && passesSplusNumbers(c));
  });
}
