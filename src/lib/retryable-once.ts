/**
 * Memoizes an async load (a lazy chunk), but forgets a failure so the next call tries again. A plain
 * `promise ??= import(...)` keeps a rejected promise for the rest of the session: one flaky chunk fetch
 * and the feature is dead until a reload (audit 10/12/2026 P3-28: page titles stopped updating).
 */
export function retryableOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    pending ??= load().catch((err: unknown) => {
      pending = null;
      throw err;
    });
    return pending;
  };
}
