import { SETS } from './set-registry';
import { loadedSetBundle } from './set-datasets';

/**
 * Emblem Lab is on for the live set whenever its data has emblem items. It reads every rule from that data
 * (src/lib/emblem-lab/emblem-rules.ts), so a patch label, a Data Dragon bump or a new set needs no review
 * step here. Until 21/12/2026 the page was pinned to the Data Dragon version reviewed on 08/12/2026 and would
 * have switched itself off (Navbar link and SEO page gone) on the next data refresh.
 */
export function supportsEmblemLab(setNumber: number): boolean {
  const data = loadedSetBundle(setNumber)?.data;
  return SETS.some((set) => set.setNumber === setNumber && set.status === 'live')
    && data?.setNumber === setNumber && data.items.some((item) => item.category === 'emblem');
}

/** Whether `patch` ("20.2", "20.1c") is a later patch of the same set than `verifiedPatch` (Roll Academy's
 *  "the practice roster is from an older patch" note) */
export function isAfterSetPatch(patch: string | null | undefined, verifiedPatch: string): boolean {
  const current = /^(\d+)\.(\d+)([a-z]?)$/i.exec(patch ?? '');
  const verified = /^(\d+)\.(\d+)([a-z]?)$/i.exec(verifiedPatch);
  if (!current || !verified || current[1] !== verified[1]) return false;
  return Number(current[2]) > Number(verified[2])
    || (Number(current[2]) === Number(verified[2]) && current[3].toLowerCase() > verified[3].toLowerCase());
}
