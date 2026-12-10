/**
 * Why a player lookup came back empty, for the error title (audit 10/12/2026 P2-17: 404, 429, 5xx and a
 * dropped connection all read "Không tìm thấy kỳ thủ trên máy chủ VN2"). Pure, tested in
 * scripts/test-player-lookup-error.ts.
 */
import type { LoadFailure } from '../../utils/apiClient';

export type LookupErrorKind =
  /** 404: no such Riot ID on that server */
  | 'not-found'
  /** 400: the Riot ID (or region) is malformed */
  | 'invalid'
  /** 429: too many lookups, ours or Riot's */
  | 'busy'
  /** 5xx: our server or Riot's failed */
  | 'server'
  /** No answer: offline, timed out, or an unreadable body */
  | 'network';

export interface LookupErrorInput {
  failure?: LoadFailure;
  /** HTTP status when the client has it (older apiClient builds leave it out) */
  status?: number;
  /** The server's error code (worker player lookup): invalid / not_found / rate_limited / riot_error / unavailable */
  code?: string;
  /** The server's message, if any */
  error?: string;
  /** navigator.onLine at the time */
  online?: boolean;
}

/** Messages of the server's Riot ID / region checks (worker validateWorkerRiotId, parseRegionCode). */
const INVALID_RE = /không hợp lệ|chỉ được chứa một dấu #|invalid/i;
const RATE_RE = /quá nhanh|giới hạn|thử lại sau|429|rate.?limit|too many/i;

const KIND_OF_CODE: Record<string, LookupErrorKind> = {
  not_found: 'not-found',
  invalid: 'invalid',
  rate_limited: 'busy',
  riot_error: 'server',
  unavailable: 'server',
};

export function lookupErrorKind({ failure, status, code, error, online }: LookupErrorInput): LookupErrorKind {
  if (status === 404) return 'not-found';
  if (status === 400 || status === 422) return 'invalid';
  if (status === 429) return 'busy';
  if (status !== undefined && status >= 500) return 'server';
  if (code && KIND_OF_CODE[code]) return KIND_OF_CODE[code];
  if (online === false) return 'network';
  const msg = (error ?? '').trim();
  if (failure === 'missing') return INVALID_RE.test(msg) ? 'invalid' : 'not-found';
  if (RATE_RE.test(msg)) return 'busy';
  return msg ? 'server' : 'network';
}

/**
 * The Riot ID the server actually looked up, read off its 404 message
 * (`Không tìm thấy kỳ thủ "Name#VN2" trên VN2.`). Typed without a #TAG, the server tried the region's
 * default tag; showing it is how the reader learns the tag was guessed.
 */
export function triedRiotId(error: string | undefined): string | null {
  const m = /"([^"#]{1,24}#[^"\s#]{2,8})"/u.exec(error ?? '');
  return m ? m[1] : null;
}

/** The query carries its own #TAG. */
export function hasRiotTag(query: string): boolean {
  const i = query.indexOf('#');
  return i > 0 && i < query.trim().length - 1;
}
