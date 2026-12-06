/**
 * Browser side of the reader comments API (src/lib/comments/comments-handlers.ts): fetch, post, owner
 * hide, Riot ID check. What the reader typed once (name, verified Riot ID proof) is kept in localStorage.
 */
import type { PublicComment } from '../../lib/comments/comments-store';

export type { PublicComment };

const NAME_KEY = 'metatft.comments.name';
const PROOF_KEY = 'metatft.comments.riotProof';
/** Set by the owner in the browser console to post as "MetaTFT" and see the hide buttons. */
const OWNER_KEY = 'metatft.ownerToken';

export interface StoredRiotProof {
  proof: string;
  riotId: string;
  region: string;
  exp: number;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // private mode: nothing kept, the form still works
  }
}

export const savedName = () => read(NAME_KEY) ?? '';
export const saveName = (name: string) => write(NAME_KEY, name.trim() || null);
export const ownerToken = () => read(OWNER_KEY);

export function savedProof(): StoredRiotProof | null {
  try {
    const p = JSON.parse(read(PROOF_KEY) ?? 'null') as StoredRiotProof | null;
    return p && p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}
export const saveProof = (p: StoredRiotProof | null) => write(PROOF_KEY, p ? JSON.stringify(p) : null);

export interface ApiError {
  error: string;
  retryAfterSec?: number;
  icon?: number;
  currentIcon?: number;
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const owner = ownerToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(owner && init?.method && init.method !== 'GET' ? { Authorization: `Bearer ${owner}` } : {}),
    },
  });
  const body = (await res.json().catch(() => ({ error: 'network' }))) as T & Partial<ApiError>;
  if (!res.ok) throw { error: body.error ?? `http_${res.status}`, retryAfterSec: body.retryAfterSec, icon: body.icon, currentIcon: body.currentIcon } as ApiError;
  return body;
}

export const fetchComments = (thread: string) =>
  call<{ patch: string; comments: PublicComment[] }>(`/api/comments?thread=${encodeURIComponent(thread)}`);

export const postComment = (payload: {
  thread: string;
  parentId?: number | null;
  name: string;
  body: string;
  riotProof?: string;
  website: string;
  elapsedMs: number;
}) => call<{ comment: PublicComment | null }>('/api/comments', { method: 'POST', body: JSON.stringify(payload) });

export const hideCommentApi = (id: number) => call<{ hidden: number }>(`/api/comments/${id}`, { method: 'DELETE' });

export const startRiotCheck = (riotId: string, region: string) =>
  call<{ riotId: string; region: string; icon: number; currentIcon: number; challenge: string }>('/api/comments/riot-id/start', {
    method: 'POST',
    body: JSON.stringify({ riotId, region }),
  });

export const finishRiotCheck = (challenge: string) =>
  call<{ riotId: string; region: string; proof: string; exp: number }>('/api/comments/riot-id/check', {
    method: 'POST',
    body: JSON.stringify({ challenge }),
  });
