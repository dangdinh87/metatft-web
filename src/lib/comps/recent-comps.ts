/**
 * The comps this reader opened or copied last, newest first, for the empty search box ("Vừa xem"). Ids only, in this
 * browser only.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'metatft:recent-comps';
const MAX = 6;
let current: readonly string[] | null = null;
const NONE: readonly string[] = [];
const listeners = new Set<() => void>();

function load(): readonly string[] {
  if (current) return current;
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    current = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX) : NONE;
  } catch {
    current = NONE;
  }
  return current;
}

export function rememberComp(id: string | undefined): void {
  if (!id || typeof window === 'undefined' || load()[0] === id) return;
  current = [id, ...load().filter((x) => x !== id)].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage unavailable (private mode): remembered until the page is closed
  }
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRecentComps(): readonly string[] {
  return useSyncExternalStore(subscribe, load, () => NONE);
}
