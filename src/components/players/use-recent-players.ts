import { useSyncExternalStore } from 'react';
import type { PlayerProfile } from '../../types/tft';
import {
  addRecent,
  parseRecent,
  recentFromProfile,
  RECENT_PLAYERS_KEY,
  removeRecent,
  type RecentPlayer,
} from '../../lib/players/recent-players';

/**
 * The browser's own list of looked-up players: one store, so the list under the search box, the one on the
 * empty page and other open tabs agree. Blocked storage (private windows) keeps it for this page view only.
 */
const EMPTY: readonly RecentPlayer[] = [];
let cache: readonly RecentPlayer[] | null = null;
const listeners = new Set<() => void>();

function snapshot(): readonly RecentPlayer[] {
  if (cache === null) {
    try {
      cache = parseRecent(window.localStorage.getItem(RECENT_PLAYERS_KEY));
    } catch {
      cache = EMPTY;
    }
  }
  return cache;
}

function commit(next: readonly RecentPlayer[]): void {
  cache = next;
  try {
    if (next.length) window.localStorage.setItem(RECENT_PLAYERS_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(RECENT_PLAYERS_KEY);
  } catch {
    // storage blocked: the list still holds for this page view
  }
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== RECENT_PLAYERS_KEY && e.key !== null) return;
    cache = null;
    onChange();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function rememberPlayer(profile: PlayerProfile): void {
  const player = recentFromProfile(profile);
  if (player) commit(addRecent(snapshot(), player));
}
export const forgetPlayer = (player: RecentPlayer): void => commit(removeRecent(snapshot(), player));
export const replaceRecentPlayers = (list: readonly RecentPlayer[]): void => commit(list);

export const useRecentPlayers = (): readonly RecentPlayer[] => useSyncExternalStore(subscribe, snapshot, () => EMPTY);
