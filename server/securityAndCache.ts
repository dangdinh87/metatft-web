import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

export type ValidRegion = 'VN2' | 'KR' | 'NA1' | 'EUW1' | 'OC1' | 'JP1';
export type CacheHitStatus = 'HIT-L1' | 'HIT-L2' | 'STALE' | 'MISS' | 'BYPASS';

/* ==================== 1. SECRET REDACTION & INPUT VALIDATION ==================== */

export function redactSecrets(input: string): string {
  return String(input || '')
    .replace(/RGAPI-[A-Za-z0-9-]+/gi, 'RGAPI-***REDACTED***')
    .replace(/AIza[A-Za-z0-9_-]{12,}/g, 'AIza***REDACTED***')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]{12,}/gi, '$1***REDACTED***');
}

export function sanitizeApiKeyHeader(raw: unknown, maxLen = 128): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\r\n\t\x00-\x1f\x7f]/g, '').trim();
  if (!cleaned || cleaned.length > maxLen) return '';
  if (!/^[\x21-\x7e]+$/.test(cleaned)) return '';
  return cleaned;
}

export function isValidRiotKeyFormat(key: string): boolean {
  return /^RGAPI-[0-9a-fA-F-]{32,48}$/.test(key);
}

export function validateRegion(raw: unknown): ValidRegion | null {
  if (raw === null || raw === undefined || raw === '') return 'VN2';
  const val = String(raw).trim().toUpperCase();
  if (!val) return 'VN2';
  if (
    val === 'VN2' ||
    val === 'KR' ||
    val === 'NA1' ||
    val === 'EUW1' ||
    val === 'OC1' ||
    val === 'JP1'
  ) {
    return val;
  }
  return null;
}

export function validateRiotId(
  rawRiotId: string,
  fallbackTag: ValidRegion
): { valid: boolean; gameName: string; tagLine: string; error?: string } {
  const trimmed = String(rawRiotId || '').trim();
  if (!trimmed || trimmed.length > 44) {
    return { valid: false, gameName: '', tagLine: '', error: 'Riot ID không hợp lệ hoặc quá dài.' };
  }
  if (/[/\\<>%`\x00-\x1f\x7f]|\.\./.test(trimmed)) {
    return { valid: false, gameName: '', tagLine: '', error: 'Riot ID chứa ký tự không hợp lệ.' };
  }

  const parts = trimmed.split('#');
  if (parts.length > 2) {
    return { valid: false, gameName: '', tagLine: '', error: 'Riot ID chỉ được chứa tối đa một dấu #.' };
  }
  if (parts.length === 2 && !parts[1].trim()) {
    return { valid: false, gameName: '', tagLine: '', error: 'Tag sau dấu # không được để trống.' };
  }

  const gameName = parts[0].trim();
  const tagLine = (parts.length === 2 ? parts[1] : fallbackTag).trim();

  if (gameName.length < 1 || gameName.length > 24) {
    return { valid: false, gameName: '', tagLine: '', error: 'Tên Riot ID phải từ 1 đến 24 ký tự.' };
  }
  if (!/^[a-zA-Z0-9]{2,8}$/.test(tagLine)) {
    return { valid: false, gameName: '', tagLine: '', error: 'Tag sau dấu # chỉ gồm 2–8 ký tự chữ hoặc số.' };
  }

  return { valid: true, gameName, tagLine };
}

export function sanitizePromptNote(raw: unknown, maxLen = 240): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\x00-\x1f\x7f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export function validateImagePayload(
  base64?: unknown,
  mimeType?: unknown
): { ok: boolean; cleanBase64?: string; mimeType?: string; error?: string } {
  if (!base64) return { ok: true };
  if (typeof base64 !== 'string') {
    return { ok: false, error: 'Định dạng ảnh gửi lên không hợp lệ.' };
  }
  const dataUriMatch = base64.match(/^data:([^;]+);base64,/i);
  const cleanB64 = base64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  const resolvedMime =
    typeof mimeType === 'string' && mimeType.trim()
      ? mimeType.trim().toLowerCase()
      : dataUriMatch?.[1]?.trim().toLowerCase() || 'image/png';

  if (!ALLOWED_IMAGE_MIMES.has(resolvedMime)) {
    return { ok: false, error: 'Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.' };
  }
  if (!cleanB64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanB64)) {
    return { ok: false, error: 'Dữ liệu Base64 của ảnh không hợp lệ.' };
  }
  const padding = cleanB64.endsWith('==') ? 2 : cleanB64.endsWith('=') ? 1 : 0;
  const decodedBytes = Math.floor((cleanB64.length * 3) / 4) - padding;
  if (decodedBytes <= 0 || decodedBytes > MAX_IMAGE_BYTES) {
    return { ok: false, error: 'Ảnh vượt quá giới hạn tối đa 4 MB.' };
  }

  return { ok: true, cleanBase64: cleanB64, mimeType: resolvedMime };
}

/* ==================== 2. HTTP SECURITY HEADERS & CSRF / ORIGIN GUARD ==================== */

export function applySecurityHeaders(res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.setHeader('Cache-Control', 'no-store');
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return (
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]')
    );
  } catch {
    return false;
  }
}

export function verifySameOriginRequest(
  req: IncomingMessage,
  allowedOrigins: Set<string>
): { ok: boolean; status?: number; error?: string } {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const method = (req.method || 'GET').toUpperCase();
  const hasCustomKeyHeader = Boolean(req.headers['x-riot-api-key'] || req.headers['x-gemini-api-key']);

  if (origin) {
    const permitted = allowedOrigins.has(origin) || isLocalhostOrigin(origin);
    if (!permitted && (method !== 'GET' || hasCustomKeyHeader)) {
      return {
        ok: false,
        status: 403,
        error: 'Truy cập bị từ chối bởi chính sách Same-Origin (CSRF Guard).',
      };
    }
  }

  if (method === 'POST') {
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    const contentLen = Number(req.headers['content-length'] || 0);
    if (contentLen > 0 && !ct.includes('application/json')) {
      return {
        ok: false,
        status: 415,
        error: 'Content-Type cho yêu cầu POST phải là application/json.',
      };
    }
  }

  return { ok: true };
}

/* ==================== 3. INBOUND PER-IP SLIDING WINDOW RATE LIMITER ==================== */

export type InboundBucket = 'ai' | 'riot' | 'status' | 'tft';

const INBOUND_LIMITS: Record<InboundBucket, { max: number; windowMs: number }> = {
  ai: { max: 12, windowMs: 60_000 },
  riot: { max: 40, windowMs: 60_000 },
  tft: { max: 180, windowMs: 60_000 },
  status: { max: 120, windowMs: 60_000 },
};

export function getClientIp(req: IncomingMessage): string {
  const remote = req.socket?.remoteAddress || '127.0.0.1';
  return remote.replace(/^::ffff:/, '');
}

export class InboundRateLimiter {
  private hits = new Map<string, number[]>();
  public rateLimitedCount = 0;

  check(
    ip: string,
    bucket: InboundBucket
  ): { allowed: boolean; limit: number; remaining: number; resetSec: number; retryAfterSec: number } {
    const cfg = INBOUND_LIMITS[bucket];
    const now = Date.now();
    const cutoff = now - cfg.windowMs;
    const mapKey = `${bucket}:${ip}`;

    const arr = (this.hits.get(mapKey) || []).filter((t) => t > cutoff);
    if (arr.length >= cfg.max) {
      this.hits.set(mapKey, arr);
      this.rateLimitedCount += 1;
      const oldest = arr[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + cfg.windowMs - now) / 1000));
      return {
        allowed: false,
        limit: cfg.max,
        remaining: 0,
        resetSec: retryAfterSec,
        retryAfterSec,
      };
    }

    arr.push(now);
    this.hits.set(mapKey, arr);

    if (this.hits.size > 1000) {
      for (const [k, times] of this.hits.entries()) {
        if (times.length === 0 || times[times.length - 1] < cutoff) {
          this.hits.delete(k);
        }
      }
    }

    const oldest = arr[0] ?? now;
    const resetSec = Math.max(1, Math.ceil((oldest + cfg.windowMs - now) / 1000));
    return {
      allowed: true,
      limit: cfg.max,
      remaining: Math.max(0, cfg.max - arr.length),
      resetSec,
      retryAfterSec: 0,
    };
  }
}

/* ==================== 4. OUTBOUND RIOT API RATE LIMITER & CONCURRENCY QUEUE ==================== */

export class RiotRateLimitError extends Error {
  public readonly retryAfterSec: number;
  constructor(retryAfterSec: number) {
    super(`Đang chạm ngưỡng giới hạn Riot API. Thử lại sau ${retryAfterSec} giây.`);
    this.name = 'RiotRateLimitError';
    this.retryAfterSec = retryAfterSec;
  }
}

interface HostQuotaState {
  shortHits: number[];
  longHits: number[];
  inFlight: number;
  cooldownUntil: number;
}

export class RiotHostLimiter {
  private states = new Map<string, HostQuotaState>();
  private readonly shortMax: number;
  private readonly shortWindowMs: number;
  private readonly longMax: number;
  private readonly longWindowMs: number;
  private readonly maxConcurrent: number;
  public readonly tier: 'dev' | 'prod';
  public blockedCount = 0;

  constructor(tier: 'dev' | 'prod' = 'dev') {
    this.tier = tier;
    if (tier === 'prod') {
      this.shortMax = 450;
      this.shortWindowMs = 10_000;
      this.longMax = 28_000;
      this.longWindowMs = 600_000;
      this.maxConcurrent = 15;
    } else {
      this.shortMax = 18;
      this.shortWindowMs = 1_000;
      this.longMax = 90;
      this.longWindowMs = 120_000;
      this.maxConcurrent = 4;
    }
  }

  private getState(host: string): HostQuotaState {
    let st = this.states.get(host);
    if (!st) {
      st = { shortHits: [], longHits: [], inFlight: 0, cooldownUntil: 0 };
      this.states.set(host, st);
    }
    return st;
  }

  markHostCooldown(host: string, retryAfterSec: number) {
    const st = this.getState(host);
    const ms = Math.min(120_000, Math.max(1_000, retryAfterSec * 1000));
    st.cooldownUntil = Math.max(st.cooldownUntil, Date.now() + ms);
    this.blockedCount += 1;
  }

  async schedule<T>(host: string, task: () => Promise<T>): Promise<T> {
    const st = this.getState(host);
    const maxWaitMs = 6_000;
    const startedWait = Date.now();

    while (true) {
      const now = Date.now();
      if (st.cooldownUntil > now) {
        const waitSec = Math.max(1, Math.ceil((st.cooldownUntil - now) / 1000));
        this.blockedCount += 1;
        throw new RiotRateLimitError(waitSec);
      }

      st.shortHits = st.shortHits.filter((t) => t > now - this.shortWindowMs);
      st.longHits = st.longHits.filter((t) => t > now - this.longWindowMs);

      if (st.longHits.length >= this.longMax) {
        const waitMs = st.longHits[0] + this.longWindowMs - now;
        this.blockedCount += 1;
        throw new RiotRateLimitError(Math.max(1, Math.ceil(waitMs / 1000)));
      }

      if (st.shortHits.length < this.shortMax && st.inFlight < this.maxConcurrent) {
        st.shortHits.push(now);
        st.longHits.push(now);
        st.inFlight += 1;
        break;
      }

      if (now - startedWait >= maxWaitMs) {
        this.blockedCount += 1;
        throw new RiotRateLimitError(2);
      }

      await new Promise((r) => setTimeout(r, 120));
    }

    try {
      return await task();
    } finally {
      st.inFlight = Math.max(0, st.inFlight - 1);
    }
  }
}

/* ==================== 5. 2-TIER CACHE (L1 TRUE LRU + L2 ATOMIC DISK + SINGLEFLIGHT) ==================== */

interface StoredEntry<T> {
  key: string;
  freshUntil: number;
  staleUntil: number;
  data: T;
  volatile: boolean;
}

export class TieredCache {
  private l1 = new Map<string, StoredEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();
  private readonly maxL1Entries = 500;
  private readonly maxL2Files = 400;
  private readonly diskDir: string;
  private diskEnabled = true;
  private tmpSeq = 0;

  public hitsL1 = 0;
  public hitsL2 = 0;
  public hitsStale = 0;
  public misses = 0;
  public coalesced = 0;

  constructor(cacheDir = path.resolve(process.cwd(), '.cache/api-cache')) {
    this.diskDir = cacheDir;
    try {
      fs.mkdirSync(this.diskDir, { recursive: true });
    } catch {
      this.diskEnabled = false;
    }
  }

  private diskPath(key: string): string {
    const hash = crypto.createHash('sha256').update(key).digest('hex');
    return path.join(this.diskDir, `${hash}.json`);
  }

  private promoteL1(key: string, entry: StoredEntry<unknown>) {
    if (this.l1.has(key)) this.l1.delete(key);
    this.l1.set(key, entry);
    if (this.l1.size > this.maxL1Entries) {
      const oldestKey = this.l1.keys().next().value;
      if (oldestKey) this.l1.delete(oldestKey);
    }
  }

  private writeL2Async(entry: StoredEntry<unknown>) {
    if (!this.diskEnabled) return;
    const target = this.diskPath(entry.key);
    const tmp = `${target}.${process.pid}.${++this.tmpSeq}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(entry), 'utf-8');
      fs.renameSync(tmp, target);
      this.pruneDiskIfNeeded();
    } catch {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // ignore cleanup error
      }
    }
  }

  private pruneDiskIfNeeded() {
    if (!this.diskEnabled) return;
    try {
      const files = fs.readdirSync(this.diskDir).filter((f) => f.endsWith('.json'));
      if (files.length <= this.maxL2Files) return;
      const stats = files
        .map((f) => {
          const full = path.join(this.diskDir, f);
          try {
            return { full, mtimeMs: fs.statSync(full).mtimeMs };
          } catch {
            return { full, mtimeMs: 0 };
          }
        })
        .sort((a, b) => a.mtimeMs - b.mtimeMs);
      const excess = stats.length - this.maxL2Files;
      for (let i = 0; i < excess; i++) {
        try {
          fs.unlinkSync(stats[i].full);
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  }

  getEntry<T>(
    key: string,
    allowStale = false
  ): { value: T; status: Exclude<CacheHitStatus, 'MISS' | 'BYPASS'> } | null {
    const now = Date.now();
    const l1Hit = this.l1.get(key) as StoredEntry<T> | undefined;
    if (l1Hit) {
      if (now <= l1Hit.freshUntil) {
        this.promoteL1(key, l1Hit);
        this.hitsL1 += 1;
        return { value: l1Hit.data, status: 'HIT-L1' };
      }
      if (allowStale && now <= l1Hit.staleUntil) {
        this.hitsStale += 1;
        return { value: l1Hit.data, status: 'STALE' };
      }
    }

    if (this.diskEnabled) {
      const filePath = this.diskPath(key);
      if (fs.existsSync(filePath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as StoredEntry<T>;
          if (parsed && parsed.key === key) {
            if (now <= parsed.freshUntil) {
              this.promoteL1(key, parsed);
              this.hitsL2 += 1;
              return { value: parsed.data, status: 'HIT-L2' };
            }
            if (allowStale && now <= parsed.staleUntil) {
              this.promoteL1(key, parsed);
              this.hitsStale += 1;
              return { value: parsed.data, status: 'STALE' };
            }
          }
        } catch {
          // ignore corrupted disk entry
        }
      }
    }

    return null;
  }

  set<T>(
    key: string,
    data: T,
    opts: { freshMs: number; staleMs?: number; persistDisk?: boolean; volatile?: boolean }
  ) {
    const now = Date.now();
    const entry: StoredEntry<T> = {
      key,
      freshUntil: now + opts.freshMs,
      staleUntil: now + (opts.staleMs ?? opts.freshMs * 4),
      data,
      volatile: opts.volatile ?? true,
    };
    this.promoteL1(key, entry);
    if (opts.persistDisk !== false) {
      this.writeL2Async(entry);
    }
  }

  async singleflight<T>(
    key: string,
    opts: { freshMs: number; staleMs?: number; persistDisk?: boolean; volatile?: boolean; allowStaleOnError?: boolean },
    fetcher: () => Promise<T>
  ): Promise<{ value: T; cacheStatus: Exclude<CacheHitStatus, 'BYPASS'> }> {
    const fresh = this.getEntry<T>(key, false);
    if (fresh) {
      return { value: fresh.value, cacheStatus: fresh.status };
    }

    const existingFlight = this.inflight.get(key) as Promise<T> | undefined;
    if (existingFlight) {
      this.coalesced += 1;
      const value = await existingFlight;
      return { value, cacheStatus: 'HIT-L1' };
    }

    this.misses += 1;
    const promise = (async () => {
      const res = await fetcher();
      this.set(key, res, opts);
      return res;
    })();

    this.inflight.set(key, promise);
    try {
      const value = await promise;
      return { value, cacheStatus: 'MISS' };
    } catch (err) {
      if (opts.allowStaleOnError !== false) {
        const stale = this.getEntry<T>(key, true);
        if (stale) {
          return { value: stale.value, cacheStatus: 'STALE' };
        }
      }
      throw err;
    } finally {
      this.inflight.delete(key);
    }
  }

  pruneVolatile(clearAll = false): { removedL1: number; removedL2: number } {
    let removedL1 = 0;
    let removedL2 = 0;

    for (const [k, entry] of this.l1.entries()) {
      if (clearAll || entry.volatile) {
        this.l1.delete(k);
        removedL1 += 1;
      }
    }

    if (this.diskEnabled) {
      try {
        for (const f of fs.readdirSync(this.diskDir)) {
          if (!f.endsWith('.json')) continue;
          const full = path.join(this.diskDir, f);
          try {
            if (clearAll) {
              fs.unlinkSync(full);
              removedL2 += 1;
            } else {
              const parsed = JSON.parse(fs.readFileSync(full, 'utf-8')) as StoredEntry<unknown>;
              if (parsed.volatile) {
                fs.unlinkSync(full);
                removedL2 += 1;
              }
            }
          } catch {
            // ignore
          }
        }
      } catch {
        // ignore
      }
    }

    return { removedL1, removedL2 };
  }

  getStats() {
    let l2Size = 0;
    if (this.diskEnabled) {
      try {
        l2Size = fs.readdirSync(this.diskDir).filter((f) => f.endsWith('.json')).length;
      } catch {
        l2Size = 0;
      }
    }
    const totalHits = this.hitsL1 + this.hitsL2 + this.hitsStale;
    const totalLookups = totalHits + this.misses;
    return {
      l1Size: this.l1.size,
      l2Size,
      hitsL1: this.hitsL1,
      hitsL2: this.hitsL2,
      hitsStale: this.hitsStale,
      misses: this.misses,
      coalesced: this.coalesced,
      hitRatePct: totalLookups > 0 ? Number(((totalHits / totalLookups) * 100).toFixed(1)) : 0,
    };
  }
}
