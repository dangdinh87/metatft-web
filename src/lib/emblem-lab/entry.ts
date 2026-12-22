import { supportsEmblemLab } from '../../data/set19-verified-rules';
import { canonicalEmblemId, getEmblemRules } from './emblem-rules';

/** Canonical id to prefill Emblem Lab with from a trait or item page; undefined when the page is off for
 *  this set or `itemId` is not one of its emblems. */
export function getEmblemLabEntryId(setNumber: number, itemId: string): string | undefined {
  const rules = supportsEmblemLab(setNumber) ? getEmblemRules(setNumber) : null;
  return rules ? canonicalEmblemId(rules, itemId) : undefined;
}
