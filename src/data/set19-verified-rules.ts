import { SETS } from './set-registry';
import { loadedSetBundle } from './set-datasets';

// The reviewed asset snapshot and the patch whose mechanics the planner models.
// An observed Ranked patch can advance independently of either one.
export const SET19_VERIFIED_RULES = {
  setNumber: 19,
  patch: '19.1',
  version: '19.1-2026-12-08-v2',
  assetDataVersion: '16.23.1',
} as const;

export function hasVerifiedSet19Snapshot(setNumber: number): boolean {
  const scope = SET19_VERIFIED_RULES;
  const data = loadedSetBundle(setNumber)?.data;
  return setNumber === scope.setNumber && SETS.some(set => set.setNumber === setNumber && set.status === 'live')
    && data?.setNumber === setNumber && data.ddragonVersion === scope.assetDataVersion;
}

export { hasVerifiedSet19Snapshot as supportsEmblemLab };

export function isAfterSetPatch(patch: string | null | undefined, verifiedPatch: string): boolean {
  const current = /^(\d+)\.(\d+)([a-z]?)$/i.exec(patch ?? '');
  const verified = /^(\d+)\.(\d+)([a-z]?)$/i.exec(verifiedPatch);
  if (!current || !verified || current[1] !== verified[1]) return false;
  return Number(current[2]) > Number(verified[2])
    || (Number(current[2]) === Number(verified[2]) && current[3].toLowerCase() > verified[3].toLowerCase());
}
