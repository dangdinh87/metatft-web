/**
 * The player's Ranked TFT league entry, or undefined. Double Up, Hyper Roll and Turbo entries are other
 * ladders: the profile used to fall back to the first entry, so a Double Up-only player showed that tier
 * as their ranked tier, and their games were tagged with it (audit 10/12/2026 P2-17).
 */
export function rankedTftEntry<T extends { queueType?: string }>(entries: readonly T[]): T | undefined {
  return entries.find((e) => e.queueType === 'RANKED_TFT');
}
