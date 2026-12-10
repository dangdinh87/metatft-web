/**
 * "Mới" tag for bài dị (Định 10/12/2026: "bài dị có comp mới cũng hiện chữ new"): a comp is new for
 * OFFBEAT_NEW_MS after its `addedAt` (Vietnam time, the TikTok post time). The nav "Bài Dị" entry is
 * tagged while any comp is new, and each new comp row carries the same tag. Time-based only, so the tag
 * never goes stale and needs no storage.
 */
import type { MetaComp } from '../../types/tft';

/** How long a newly added bài dị keeps its "Mới" tag. */
export const OFFBEAT_NEW_MS = 3 * 24 * 60 * 60 * 1000;

/** "2026-12-10T22:53" (Vietnam time) → epoch ms; NaN when missing or malformed. */
export function offbeatAddedMs(addedAt: string | undefined): number {
  if (!addedAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(addedAt)) return NaN;
  return Date.parse(`${addedAt}:00+07:00`);
}

/** True while the comp was added less than OFFBEAT_NEW_MS ago (never for a future or unknown date). */
export function isOffbeatNew(comp: Pick<MetaComp, 'offbeat'>, now: number = Date.now()): boolean {
  const at = offbeatAddedMs(comp.offbeat?.addedAt);
  return Number.isFinite(at) && now >= at && now - at < OFFBEAT_NEW_MS;
}
