/**
 * Owner-only secrets in the Worker (audit P0-2, P3-4).
 *
 * - Admin routes compare `Authorization: Bearer <ADMIN_SYNC_TOKEN>` in constant time: `!==` stops at the
 *   first differing character, which leaks how much of a guess was right.
 * - The salt of the visitor hashes (Choncc conversation id, /bai-di like voter) is its own secret,
 *   CHATLOG_SALT, so whoever holds the admin token can no longer recompute a visitor's IP from a stored hash.
 *   Until it is set the admin token stays the salt, so nothing stored today changes meaning.
 */

const encoder = new TextEncoder();

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

/** Equal-length byte compare that always reads every byte (Workers' own timingSafeEqual when present). */
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  const subtle = crypto.subtle as SubtleCrypto & { timingSafeEqual?: (x: ArrayBufferView, y: ArrayBufferView) => boolean };
  if (a.length !== b.length) return false;
  if (typeof subtle.timingSafeEqual === 'function') return subtle.timingSafeEqual(a, b);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/**
 * True when `authorization` is exactly `Bearer <secret>`. Both sides are hashed first, so the compare
 * always runs over 32 bytes whatever the lengths. An unset or empty secret never matches (route closed).
 */
export async function bearerMatches(authorization: string | null | undefined, secret: string | null | undefined): Promise<boolean> {
  if (!secret) return false;
  const [given, wanted] = await Promise.all([sha256(authorization ?? ''), sha256(`Bearer ${secret}`)]);
  return sameBytes(given, wanted);
}

/** Salt of the stored visitor hashes: CHATLOG_SALT when set, else the admin token (the behaviour before it existed). */
export function visitorHashSalt(env: { CHATLOG_SALT?: string; ADMIN_SYNC_TOKEN?: string }): string | undefined {
  return env.CHATLOG_SALT?.trim() || env.ADMIN_SYNC_TOKEN;
}
