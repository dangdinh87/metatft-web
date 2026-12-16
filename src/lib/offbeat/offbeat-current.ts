/**
 * Which bài dị the site still lists for the live patch (MetaCompsPage). Pure, so scripts/test-comp-signals.ts can load it.
 */
import type { MetaComp } from '../../types/tft';

/** "19.1" → [19, 1]; anything else → null. */
function parsePatch(label: string | null | undefined): [number, number] | null {
  const m = /(\d+)\.(\d+)/.exec(label ?? '');
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/**
 * A bài dị lives for its set: listed through the set's later patches (each card shows the patch it was added on),
 * hidden once a newer set is live. Unknown patch → listed. It used to expire with its patch, which emptied /bai-di
 * the day 19.2 went live (owner 16/12/2026: "mở lại mục bài dị").
 */
export function isOffbeatCurrent(comp: Pick<MetaComp, 'offbeat'>, livePatch: string | null): boolean {
  const added = parsePatch(comp.offbeat?.addedPatch);
  const live = parsePatch(livePatch);
  if (!added || !live) return true;
  return live[0] <= added[0];
}
