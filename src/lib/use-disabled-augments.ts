/**
 * Augments Riot has switched off in the current patch (GET /api/tft/disabled-augments, read from the
 * official patch notes by the cron). Fetched once per page load and shared by every component that asks;
 * until it lands (or when it fails) nothing is marked.
 */
import { useSyncExternalStore } from 'react';

export interface DisabledAugmentsInfo {
  patch: string;
  ids: ReadonlySet<string>;
  sourceUrl: string;
}

const EMPTY: DisabledAugmentsInfo = { patch: '', ids: new Set(), sourceUrl: '' };
let current: DisabledAugmentsInfo = EMPTY;
let requested = false;
const listeners = new Set<() => void>();

function load(): void {
  if (requested || typeof window === 'undefined') return;
  requested = true;
  fetch('/api/tft/disabled-augments')
    .then((res) => (res.ok ? (res.json() as Promise<{ patch?: string; ids?: string[]; sourceUrl?: string }>) : null))
    .then((body) => {
      if (!body?.ids?.length) return;
      current = { patch: body.patch ?? '', ids: new Set(body.ids), sourceUrl: body.sourceUrl ?? '' };
      for (const l of listeners) l();
    })
    .catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  load();
  return () => listeners.delete(listener);
}

export function useDisabledAugments(): DisabledAugmentsInfo {
  return useSyncExternalStore(subscribe, () => current, () => EMPTY);
}
