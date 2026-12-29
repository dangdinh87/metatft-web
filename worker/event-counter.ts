/**
 * The site's own action counter: POST /api/e writes one Analytics Engine data point per action (dataset
 * `metatft_events`, kept three months by Cloudflare). The owner's admin reads it; nothing here is public.
 *
 * People are counted by a hash that changes every Vietnamese day and is salted: it cannot be turned back into an
 * address, and yesterday's hash says nothing about today's. No cookie. Visitors from the EEA, the UK and Switzerland
 * get no hash at all, only their actions are counted. /legal#privacy describes this: keep the two in step.
 */
import { clientIpKey } from '../src/lib/net/client-ip-key';
import { langFromPathname } from '../src/lib/seo/site-config';
import { BEACON_ONLY_EVENTS, MAX_ROWS, type CountedEvent } from '../src/lib/track-beacon';
import { TRACK_EVENTS } from '../src/lib/track';

export interface AnalyticsEngineLike {
  writeDataPoint(point: { indexes?: string[]; blobs?: (string | null)[]; doubles?: number[] }): void;
}

export const MAX_COUNT_BODY_BYTES = 6_000;
const KNOWN: ReadonlySet<string> = new Set([...TRACK_EVENTS, ...BEACON_ONLY_EVENTS]);
/** `video_open` is written by worker/video-links.ts, never accepted from a browser */
export type StoredEvent = CountedEvent | 'video_open';

const NO_PERSON_COUNTRIES = new Set(
  'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH'.split(' ')
);
const BOT_RE = /bot|crawl|spider|headless|facebookexternalhit|meta-external|preview|lighthouse|python|curl/i;
export const isBot = (userAgent: string) => !userAgent || BOT_RE.test(userAgent);

const VN_OFFSET_MS = 7 * 3_600_000;
export const vnDay = (ms: number) => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 10);

/** Where a visit came from, as a short name. In-app browsers often send no referrer, their user agent names the app. */
export function sourceOf(referrer: string, userAgent: string): string {
  let host = '';
  try {
    host = new URL(referrer).hostname.replace(/^www\./, '');
  } catch {
    /* none */
  }
  if (host === 'metatft.cc' || host.endsWith('.metatft.cc')) host = '';
  if (/facebook|fb\.|instagram/.test(host) || /FBAN|FBAV|Instagram/.test(userAgent)) return 'facebook';
  if (/tiktok/.test(host) || /musical_ly|BytedanceWebview|TikTok/i.test(userAgent)) return 'tiktok';
  if (/youtu/.test(host)) return 'youtube';
  if (/zalo/.test(host) || /Zalo/i.test(userAgent)) return 'zalo';
  if (/google/.test(host)) return 'google';
  return host.slice(0, 60);
}

const deviceOf = (userAgent: string) =>
  /iPad|Tablet/i.test(userAgent) ? 'tablet' : /Mobi|Android|iPhone/i.test(userAgent) ? 'mobile' : 'desktop';

export interface Visitor {
  ip: string;
  userAgent: string;
  country: string;
}

async function personHash(v: Visitor, salt: string | undefined, nowMs: number): Promise<string> {
  if (!salt || !v.country || NO_PERSON_COUNTRIES.has(v.country)) return '';
  const input = `${salt}|${vnDay(nowMs)}|${clientIpKey(v.ip)}|${v.userAgent}`;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input)));
  return [...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** A player's page carries a Riot ID in its address: the counter keeps "a player's page", never whose. */
export const countedPath = (path: string) => path.replace(/^((?:\/[a-z-]{2,5})?\/(?:players|ky-thu))\/.*$/is, '$1').slice(0, 160);

/** Ids of the site's own things. Only `page_error` carries free text (the kind of error). */
const ITEM_RE = /^[\w .,:+|/-]*$/;
const itemOf = (name: string, v: unknown) => {
  const item = text(v, 120);
  return name === 'page_error' || ITEM_RE.test(item) ? item : '';
};

export interface CountRow {
  name: StoredEvent;
  item: string;
  place: string;
  detail: string;
}

/** The actions of one request that are ours to count; anything else in the body is dropped. */
export function readCountBody(body: unknown): { path: string; referrer: string; rows: CountRow[] } | null {
  if (typeof body !== 'object' || body === null) return null;
  const { path, ref, rows } = body as Record<string, unknown>;
  if (typeof path !== 'string' || !path.startsWith('/') || !Array.isArray(rows)) return null;
  const known = rows
    .slice(0, MAX_ROWS)
    .filter((r): r is unknown[] => Array.isArray(r) && KNOWN.has(String(r[0])))
    .map((r) => ({ name: r[0] as CountedEvent, item: itemOf(String(r[0]), r[1]), place: text(r[2], 40), detail: text(r[3], 40) }));
  return known.length ? { path: countedPath(path), referrer: text(ref, 300), rows: known } : null;
}

/**
 * Column order is the contract with the admin's queries (admin/server/site-events.ts):
 * blob1 name · 2 item · 3 place · 4 detail · 5 person · 6 country · 7 device · 8 language · 9 path · 10 source · 11 day (VN)
 */
export async function writeCounts(
  sink: AnalyticsEngineLike | undefined,
  rows: CountRow[],
  ctx: { path: string; referrer: string; visitor: Visitor; salt?: string; nowMs?: number }
): Promise<number> {
  if (!sink || isBot(ctx.visitor.userAgent)) return 0;
  const now = ctx.nowMs ?? Date.now();
  const person = await personHash(ctx.visitor, ctx.salt, now);
  const { userAgent, country } = ctx.visitor;
  for (const r of rows) {
    sink.writeDataPoint({
      indexes: [r.name],
      blobs: [r.name, r.item, r.place, r.detail, person, country, deviceOf(userAgent), langFromPathname(ctx.path), ctx.path, sourceOf(ctx.referrer, userAgent), vnDay(now)],
      doubles: [1],
    });
  }
  return rows.length;
}
