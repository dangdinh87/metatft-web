/**
 * Tiny in-memory sliding-window limiter, runtime-agnostic (Worker isolate or Node dev server).
 * Per-isolate on Cloudflare — good enough to stop a single client hammering the AI endpoint;
 * not a global quota.
 */
export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  /** Returns 0 when allowed, otherwise seconds until the oldest hit leaves the window. */
  hit(key: string, max: number, windowMs: number): number {
    const now = Date.now();
    const cutoff = now - windowMs;
    const list = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length >= max) {
      this.hits.set(key, list);
      return Math.max(1, Math.ceil((list[0] + windowMs - now) / 1000));
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 5000) this.prune(now);
    return 0;
  }

  private prune(now: number): void {
    // Drop keys idle for over a day so a long-lived isolate does not grow without bound
    for (const [key, list] of this.hits) {
      if (!list.length || list[list.length - 1] < now - 86_400_000) this.hits.delete(key);
    }
  }
}
