/**
 * Reader comments API, shared by the Worker (worker/index.ts) and the Vite dev API (server/apiPlugin.ts):
 *   GET    /api/comments?thread=tier-list        newest comments with replies
 *   POST   /api/comments                         post (or reply); Bearer ADMIN_SYNC_TOKEN posts as the owner
 *   DELETE /api/comments/:id                     owner only: hides a comment and its replies
 *   POST   /api/comments/riot-id/start           Riot ID ownership check, step 1 (icon challenge)
 *   POST   /api/comments/riot-id/check           step 2: icon changed → signed proof
 *
 * Comments go live at once and the owner gets each one on Telegram (to hide spam fast). Spam guards:
 * a honeypot field, a minimum fill time, at most one link, per-writer limits (3 per 10 min, 15 a day)
 * and no repeated text. Writers are told apart by a salted IP hash; no IP is stored.
 */
import type { DbAdapter } from '../db/adapter';
import type { RegionCode } from '../../types/tft';
import { parseRegionCode, RiotApiHttpError, RiotApiRateLimitError, type RiotApiClient } from '../riot/client';
import { escapeTelegramHtml, isTelegramConfigured, sendTelegramMessage, type TelegramConfig } from '../assistant/telegram-notify';
import { TIER_LABEL_VI } from '../players/rank-score';
import { currentPatchLabel } from './comment-patch-label';
import {
  findRoot,
  hideComment,
  insertComment,
  listComments,
  parseThread,
  recentByWriter,
  type PublicComment,
} from './comments-store';
import {
  CHALLENGE_TTL_MS,
  PROOF_TTL_MS,
  parseRiotId,
  pickChallengeIcon,
  signToken,
  verifyToken,
} from './riot-id-proof';

export const COMMENT_LIMITS = {
  nameMin: 2,
  nameMax: 32,
  bodyMin: 2,
  bodyMax: 1000,
  maxLinks: 1,
  /** A form filled faster than this is a bot */
  minFillMs: 2500,
  per10Min: 3,
  perDay: 15,
} as const;

export interface CommentsEnv {
  db: DbAdapter;
  /** ADMIN_SYNC_TOKEN: owner auth, HMAC key of the Riot ID tokens and salt of the IP hash */
  adminToken?: string;
  riot: () => RiotApiClient | null;
  telegram: TelegramConfig;
  /** Bundled patch label, used when the patch watch has no state yet */
  patchFallback: string;
  siteOrigin: string;
}

export interface CommentsRequestMeta {
  ip: string;
  authorization?: string | null;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => json(status, { ok: false, error, ...extra });

function isOwner(meta: CommentsRequestMeta, env: CommentsEnv): boolean {
  return Boolean(env.adminToken) && meta.authorization === `Bearer ${env.adminToken}`;
}

async function ipHash(ip: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`comments:${salt}:${ip}`));
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Single spaces, no control characters. */
function cleanLine(v: unknown, max: number): string {
  return typeof v === 'string'
    ? v.normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
    : '';
}

/** Keeps line breaks (at most one blank line in a row), drops other control characters. */
function cleanBody(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return v
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

const LINK_RE = /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|net|org|io|gg|cc|vn|ru|xyz|top|me)\b/gi;
const HAS_LINK = new RegExp(LINK_RE.source, 'i');
const RESERVED_NAME = /meta\s*tft|admin|qu[aả]n\s*tr[iị]|ch[uủ]\s*trang|moderator|riot\s*games/i;

export async function handleListComments(url: URL, env: CommentsEnv): Promise<Response> {
  const thread = parseThread(url.searchParams.get('thread'));
  if (!thread) return fail(400, 'bad_thread');
  const [comments, patch] = await Promise.all([listComments(env.db, thread), currentPatchLabel(env.db, env.patchFallback)]);
  return json(200, { ok: true, patch, comments }, { 'Cache-Control': 'public, max-age=15' });
}

async function rankOf(env: CommentsEnv, region: RegionCode, puuid: string): Promise<PublicComment['rank']> {
  const riot = env.riot();
  if (!riot) return null;
  try {
    const entries = await riot.getLeagueEntriesByPuuid(region, puuid);
    const e = entries.find((x) => x.queueType === 'RANKED_TFT');
    if (!e?.tier) return null;
    const apex = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(e.tier);
    return { tier: e.tier, division: apex ? '' : e.rank ?? '', lp: Number(e.leaguePoints ?? 0) };
  } catch {
    return null;
  }
}

function rankTextVi(rank: PublicComment['rank']): string {
  if (!rank) return '';
  return `${TIER_LABEL_VI[rank.tier] ?? rank.tier}${rank.division ? ` ${rank.division}` : ''} ${rank.lp} LP`;
}

export async function handlePostComment(body: unknown, meta: CommentsRequestMeta, env: CommentsEnv): Promise<Response> {
  const p = (body ?? {}) as Record<string, unknown>;
  const thread = parseThread(p.thread);
  if (!thread) return fail(400, 'bad_thread');
  const owner = isOwner(meta, env);

  // Bots: a filled honeypot or an instant submit get a quiet "ok" and nothing is saved
  const elapsed = Number(p.elapsedMs);
  if (!owner && ((typeof p.website === 'string' && p.website.trim()) || !Number.isFinite(elapsed) || elapsed < COMMENT_LIMITS.minFillMs)) {
    return json(200, { ok: true, comment: null });
  }

  const text = cleanBody(p.body, COMMENT_LIMITS.bodyMax);
  if (text.length < COMMENT_LIMITS.bodyMin) return fail(400, 'body_too_short');
  if ((text.match(LINK_RE)?.length ?? 0) > COMMENT_LIMITS.maxLinks) return fail(400, 'too_many_links');

  // A verified Riot ID (signed proof from the riot-id check) names the writer and earns the rank badge
  const proof = !owner && env.adminToken && p.riotProof ? await verifyToken(env.adminToken, p.riotProof, 'proof') : null;
  const typed = cleanLine(p.name, COMMENT_LIMITS.nameMax);
  const name = owner ? 'MetaTFT' : proof ? (typed || proof.riotId.split('#')[0]).slice(0, COMMENT_LIMITS.nameMax) : typed;
  if (!owner && !proof) {
    if (name.length < COMMENT_LIMITS.nameMin) return fail(400, 'name_too_short');
    if (RESERVED_NAME.test(name) || HAS_LINK.test(name)) return fail(400, 'name_reserved');
  }

  const hash = await ipHash(meta.ip, env.adminToken || 'dev');
  if (!owner) {
    const now = Date.now();
    const [last10, lastDay] = await Promise.all([
      recentByWriter(env.db, hash, now - 10 * 60_000, text),
      recentByWriter(env.db, hash, now - 86_400_000, text),
    ]);
    if (lastDay.duplicate) return fail(409, 'duplicate');
    if (last10.count >= COMMENT_LIMITS.per10Min || lastDay.count >= COMMENT_LIMITS.perDay) {
      return fail(429, 'rate_limited', { retryAfterSec: last10.count >= COMMENT_LIMITS.per10Min ? 600 : 3600 });
    }
  }

  // Replies hang under the root: a reply to a reply joins the same root
  let parentId: number | null = null;
  if (p.parentId !== undefined && p.parentId !== null) {
    const target = await findRoot(env.db, thread, Number(p.parentId));
    if (!target) return fail(404, 'parent_not_found');
    parentId = target.parentId ?? target.id;
  }

  const riotId: string | null = proof?.riotId ?? null;
  const region: RegionCode | null = proof?.region ?? null;
  const rank: PublicComment['rank'] = proof ? await rankOf(env, proof.region, proof.puuid) : null;

  const patch = await currentPatchLabel(env.db, env.patchFallback);
  const comment = await insertComment(env.db, { thread, parentId, patch, name, body: text, riotId, region, rank, owner, ipHash: hash });

  if (!owner && isTelegramConfigured(env.telegram)) {
    const who = [name, riotId ? `(${riotId}${rank ? ` · ${rankTextVi(rank)}` : ''})` : ''].filter(Boolean).join(' ');
    await sendTelegramMessage(
      env.telegram,
      `<b>Bình luận mới${parentId ? ' (trả lời)' : ''} · tier list · bản ${escapeTelegramHtml(patch)}</b>\n` +
        `${escapeTelegramHtml(who)}\n${escapeTelegramHtml(text.slice(0, 600))}\n` +
        `${env.siteOrigin}/#comment-${comment.id}\nẨn: DELETE /api/comments/${comment.id} (Bearer ADMIN_SYNC_TOKEN) hoặc nút Ẩn trên web.`
    ).catch(() => false);
  }
  return json(200, { ok: true, comment });
}

export async function handleHideComment(id: number, meta: CommentsRequestMeta, env: CommentsEnv): Promise<Response> {
  if (!isOwner(meta, env)) return fail(403, 'forbidden');
  if (!Number.isInteger(id) || id <= 0) return fail(400, 'bad_id');
  return json(200, { ok: true, hidden: await hideComment(env.db, id) });
}

function riotFailure(err: unknown): Response {
  if (err instanceof RiotApiRateLimitError) return fail(429, 'riot_busy', { retryAfterSec: err.retryAfterSec });
  if (err instanceof RiotApiHttpError && err.status === 404) return fail(404, 'riot_id_not_found');
  return fail(503, 'riot_unavailable');
}

export async function handleRiotIdStart(body: unknown, env: CommentsEnv): Promise<Response> {
  const p = (body ?? {}) as Record<string, unknown>;
  const id = parseRiotId(p.riotId);
  const region = parseRegionCode(p.region, 'VN2');
  if (!id || !region) return fail(400, 'bad_riot_id');
  const riot = env.riot();
  if (!riot || !env.adminToken) return fail(503, 'riot_unavailable');
  try {
    const account = await riot.getAccountByRiotId(region, id.gameName, id.tagLine);
    const summoner = await riot.getSummonerByPuuid(region, account.puuid);
    const icon = pickChallengeIcon(summoner.profileIconId);
    const riotId = `${account.gameName}#${account.tagLine}`;
    const challenge = await signToken(env.adminToken, {
      kind: 'challenge',
      puuid: account.puuid,
      riotId,
      region,
      icon,
      exp: Date.now() + CHALLENGE_TTL_MS,
    });
    return json(200, { ok: true, riotId, region, icon, currentIcon: summoner.profileIconId, challenge });
  } catch (err) {
    return riotFailure(err);
  }
}

export async function handleRiotIdCheck(body: unknown, env: CommentsEnv): Promise<Response> {
  const p = (body ?? {}) as Record<string, unknown>;
  const riot = env.riot();
  if (!riot || !env.adminToken) return fail(503, 'riot_unavailable');
  const ch = await verifyToken(env.adminToken, p.challenge, 'challenge');
  if (!ch) return fail(400, 'challenge_expired');
  try {
    const summoner = await riot.getSummonerByPuuid(ch.region, ch.puuid);
    if (summoner.profileIconId !== ch.icon) return fail(409, 'icon_mismatch', { currentIcon: summoner.profileIconId, icon: ch.icon });
    const proof = await signToken(env.adminToken, {
      kind: 'proof',
      puuid: ch.puuid,
      riotId: ch.riotId,
      region: ch.region,
      exp: Date.now() + PROOF_TTL_MS,
    });
    return json(200, { ok: true, riotId: ch.riotId, region: ch.region, proof, exp: Date.now() + PROOF_TTL_MS });
  } catch (err) {
    return riotFailure(err);
  }
}
