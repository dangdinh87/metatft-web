/**
 * What the current patch changed per unit, trait, item and augment (GET /api/tft/patch-changes, read from Riot's
 * patch notes by the cron). Fetched once per page load, when the first open comp asks for it; null until it lands or
 * when there is nothing to show.
 */
import { useSyncExternalStore } from 'react';
import { langFromPathname } from '../seo/site-config';
import type { PatchChangesResponse } from './patch-entity-changes';

let current: PatchChangesResponse | null = null;
let requested = false;
const listeners = new Set<() => void>();

function load(): void {
  if (requested || typeof window === 'undefined') return;
  requested = true;
  const lang = langFromPathname(window.location.pathname);
  fetch(`/api/tft/patch-changes${lang === 'vi' ? '' : `?lang=${lang}`}`)
    .then((res) => (res.ok ? (res.json() as Promise<PatchChangesResponse>) : null))
    .then((body) => {
      if (!body?.patch || !Array.isArray(body.rows) || !body.rows.length) {
        requested = false;
        return;
      }
      current = body;
      for (const l of listeners) l();
    })
    .catch(() => {
      // The next comp opened tries again
      requested = false;
    });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  load();
  return () => listeners.delete(listener);
}

export function usePatchChanges(): PatchChangesResponse | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
