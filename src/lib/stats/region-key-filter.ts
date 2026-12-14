/**
 * The region part of a read on a table keyed (region, set_number, day, …): comp_day_stats, comp_day_details.
 * GLOBAL names every server instead of leaving region out: without it SQLite cannot walk the primary key and
 * scans the WHOLE table (every day kept, every set) on each read. 14/12/2026 the GLOBAL detail read alone was
 * 2.5–3M rows a read, ~2B rows a day (84% of all D1 reads). Both tables only hold SUPPORTED_REGIONS rows,
 * so the totals are the same. scripts/test-comp-day-details.ts checks the plans.
 */
import { GLOBAL_REGION } from '../db/adapter';
import { SUPPORTED_REGIONS } from '../riot/client';

export function regionKeyFilter(region: string): { sql: string; params: string[] } {
  const regions: string[] = region === GLOBAL_REGION ? [...SUPPORTED_REGIONS] : [region];
  return { sql: `region IN (${regions.map(() => '?').join(',')})`, params: regions };
}
