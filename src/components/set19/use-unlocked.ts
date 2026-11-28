import { useCallback, useSyncExternalStore } from 'react';

/**
 * Which Set 19 champions the player marked "đã mở", kept in localStorage (per browser, never sent
 * anywhere). A tiny external store so every tracker instance and every tab stays in sync; all
 * storage access is guarded (private windows and blocked storage just start empty).
 */
const KEY = 'metatft:set19-unlocked';
const EMPTY: ReadonlySet<string> = new Set();

let cache: ReadonlySet<string> | null = null;
const listeners = new Set<() => void>();

function readStorage(): ReadonlySet<string> {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

function snapshot(): ReadonlySet<string> {
  if (cache === null) cache = readStorage();
  return cache;
}

function commit(next: ReadonlySet<string>): void {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    // storage blocked: the choice still holds for this page view
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) {
      cache = null;
      onChange();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useUnlocked() {
  const unlocked = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const toggle = useCallback((apiName: string) => {
    const next = new Set(snapshot());
    if (next.has(apiName)) next.delete(apiName);
    else next.add(apiName);
    commit(next);
  }, []);
  const replaceAll = useCallback((ids: Iterable<string>) => commit(new Set(ids)), []);
  return { unlocked, toggle, replaceAll };
}
