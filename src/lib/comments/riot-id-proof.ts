/**
 * Proof that a commenter owns a Riot ID, without Riot sign-in (RSO needs a production key):
 *   1. start: we look the Riot ID up and ask the player to switch their profile icon to a starter icon
 *      every account owns (ids 1–28), picked at random and different from the current one;
 *   2. check: once Riot reports that icon on the account, we hand back a signed proof.
 * Both the challenge and the proof are HMAC-signed tokens (no server state). The proof is kept in the
 * browser and sent with each comment, so the badge "Name#TAG · Kim Cương IV" can't be claimed by
 * someone else. Works in Workers and Node (WebCrypto).
 */
import type { RegionCode } from '../../types/tft';

export const STARTER_ICON_MAX = 28;
/** A challenge is valid this long (time to open the client and change the icon). */
export const CHALLENGE_TTL_MS = 30 * 60_000;
/** A proof is valid this long; after that the player verifies again. */
export const PROOF_TTL_MS = 180 * 86_400_000;

export interface RiotIdChallenge {
  kind: 'challenge';
  puuid: string;
  riotId: string;
  region: RegionCode;
  icon: number;
  exp: number;
}

export interface RiotIdProof {
  kind: 'proof';
  puuid: string;
  riotId: string;
  region: RegionCode;
  exp: number;
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(`comments-riot-id:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export async function signToken(secret: string, payload: RiotIdChallenge | RiotIdProof): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${b64url(await hmac(secret, body))}`;
}

/** The token's payload when the signature is ours, it has the expected kind and has not expired. */
export async function verifyToken<K extends 'challenge' | 'proof'>(
  secret: string,
  token: unknown,
  kind: K,
  now = Date.now()
): Promise<(K extends 'challenge' ? RiotIdChallenge : RiotIdProof) | null> {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = b64url(await hmac(secret, body));
  // Constant-time compare
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as RiotIdChallenge | RiotIdProof;
    if (payload.kind !== kind || typeof payload.exp !== 'number' || payload.exp < now) return null;
    return payload as K extends 'challenge' ? RiotIdChallenge : RiotIdProof;
  } catch {
    return null;
  }
}

/** A starter icon (1..28) other than the one the account shows now. */
export function pickChallengeIcon(currentIcon: number, rand: () => number = Math.random): number {
  let icon = 1 + Math.floor(rand() * STARTER_ICON_MAX);
  if (icon === currentIcon) icon = (icon % STARTER_ICON_MAX) + 1;
  return icon;
}

/** "Name#TAG" → parts, or null. Riot: game name 3–16 chars, tag 3–5 letters/digits (we accept 2–5). */
export function parseRiotId(raw: unknown): { gameName: string; tagLine: string } | null {
  if (typeof raw !== 'string') return null;
  const m = /^\s*([^#]{3,16})\s*#\s*([\p{L}\p{N}]{2,5})\s*$/u.exec(raw.normalize('NFC'));
  return m ? { gameName: m[1].trim(), tagLine: m[2] } : null;
}
