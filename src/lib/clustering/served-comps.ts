/**
 * The finished tier list of a server and rank, kept in one row (api_snapshots `served-comps:<region>:<bracket>`).
 *
 * Every page render and /api/tft/comps miss used to parse the 1 MB stored tier list and run the whole read pass
 * (merging, names, tiers, S+, arrows) for a result that only changes when one of its inputs does: about half the CPU
 * of a cold page (01/01/2027), /news included. The finished list is stored under a stamp of all of them:
 *   - the Worker version (the code, and the bundled comps, guides and augment picks),
 *   - when the tier list, the S+ picks and the server's tier history were written,
 *   - the live patch label.
 * A reader whose stamp differs computes the list as before and stores it (getClusteredMetaComps), so no job has to
 * know about this row, and two versions live during a deploy never read each other's.
 *
 * The stamp is read BEFORE the data it describes, and the data straight from D1: a list may then carry a stamp older
 * than itself (computed once more), never a newer one (an old list served until the next rebuild).
 */
import { SPLUS_MAX_AGE_MS, SPLUS_SNAPSHOT_KEY } from '../consensus/daily-splus-job';
import { PACKED_ID, type DbAdapter } from '../db/adapter';
import { DEFAULT_RANK_BRACKET, type RankBracket } from '../rank-brackets';
import { tierHistoryKey } from '../stats/tier-history';
import type { StatsRegion } from '../../types/tft';

/** What getClusteredMetaComps needs to use the stored list: only the Worker passes it (cron, scripts and dev compute) */
export interface ServedOption {
  /** Changes with every deploy (CF_VERSION_METADATA.id) */
  codeVersion: string;
  /** Keeps the background write alive after the response */
  waitUntil(work: Promise<unknown>): void;
}

export interface ServedInputs {
  /** When each input was written (ms, 0 = not there) */
  built: number;
  splus: number;
  history: number;
  /** The stored row, whatever its stamp */
  body: string | null;
}

const servedKey = (region: StatsRegion, bracket: RankBracket) => `served-comps:${region}:${bracket}`;

/** One statement, four primary-key reads. */
export async function readServedInputs(db: DbAdapter, region: StatsRegion, bracket: RankBracket): Promise<ServedInputs> {
  const row = await db.queryFirst<{ built: number | null; splus: number | null; history: number | null; body: string | null }>(
    `SELECT
       (SELECT updated_at FROM meta_clusters_by_rank WHERE region = ? AND bracket = ? AND cluster_id = ?) AS built,
       (SELECT updated_at FROM api_snapshots WHERE key = ?) AS splus,
       (SELECT updated_at FROM api_snapshots WHERE key = ?) AS history,
       (SELECT body_json FROM api_snapshots WHERE key = ?) AS body`,
    // Arrows are on the default list only: the daily snapshot changes nothing in a rank bracket's
    [region, bracket, PACKED_ID, SPLUS_SNAPSHOT_KEY, bracket === DEFAULT_RANK_BRACKET ? tierHistoryKey(region) : null, servedKey(region, bracket)]
  );
  return { built: Number(row?.built) || 0, splus: Number(row?.splus) || 0, history: Number(row?.history) || 0, body: row?.body ?? null };
}

/** S+ picks past their age count as none, as readSplusOverlay treats them. */
export function servedStamp(inputs: ServedInputs, codeVersion: string, patchLabel: string, nowMs: number): string {
  const splus = nowMs - inputs.splus < SPLUS_MAX_AGE_MS ? inputs.splus : 0;
  return [codeVersion, inputs.built, splus, inputs.history, patchLabel].join('|');
}

const head = (stamp: string) => `{"stamp":${JSON.stringify(stamp)},"length":`;

export function sealServed(compsJson: string, stamp: string): string {
  return `${head(stamp)}${compsJson.length},"comps":${compsJson}}`;
}

/** The comps array as JSON text when `body` carries exactly this stamp and is whole, else null. Never parses the list. */
export function openServed(body: string | null, stamp: string): string | null {
  const start = head(stamp);
  if (!body?.startsWith(start)) return null;
  const length = /^(\d+),"comps":/.exec(body.slice(start.length, start.length + 24));
  if (!length) return null;
  const from = start.length + length[0].length;
  return body.length === from + Number(length[1]) + 1 ? body.slice(from, -1) : null;
}

/** Best effort: without the row, the next reader computes the list as before. */
export async function writeServed(db: DbAdapter, region: StatsRegion, bracket: RankBracket, compsJson: string, stamp: string): Promise<void> {
  try {
    await db.execute(
      `INSERT INTO api_snapshots (key, body_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET body_json = excluded.body_json, updated_at = excluded.updated_at`,
      [servedKey(region, bracket), sealServed(compsJson, stamp), Date.now()]
    );
  } catch (err) {
    console.warn('[served-comps] not stored', region, bracket, err instanceof Error ? err.message : err);
  }
}
