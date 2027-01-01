/**
 * What a locked champion needs on the board before the shop sells it, read from the game's own unlock text
 * (`unlockConditionEn`). Emblem Lab's suggestions bring units in, and a unit nobody can unlock there is no advice:
 * until 31/12/2026 one answer in seven offered Lulu or Tristana without Hyperpop, Evelynn without K/DA…, while real
 * boards (29,410 of them) fielded none of these without their condition.
 *
 * Only what a board can show is read: champions by name, units or star levels of a trait, an active trait. Quests of
 * another kind (85 gold, rerolls before Stage 2) are 'never': the unit comes from the comp's own real boards or not
 * at all.
 */
import { englishName, englishUnlock } from '../../data/english-text';
import { champById, traitById } from '../../data/gameData';
import { titleNamesChampion } from '../../components/comps/comp-lineup';
import type { EmblemRules } from './emblem-rules';

export type UnlockNeed =
  | { kind: 'never' }
  /** One of these champions is on the board */
  | { kind: 'units'; ids: readonly string[] }
  /** At least `n` champions, or `n` star levels, among these traits */
  | { kind: 'count' | 'stars'; traitIds: readonly string[]; n: number }
  /** One of these traits is on without the unit itself */
  | { kind: 'active'; traitIds: readonly string[] };

const cache = new WeakMap<EmblemRules, Map<string, UnlockNeed | undefined>>();

/** What `champId` needs beside it; undefined: never locked, or locked behind something any board can do */
export function unlockNeedOf(rules: EmblemRules, champId: string): UnlockNeed | undefined {
  let memo = cache.get(rules);
  if (!memo) cache.set(rules, (memo = new Map()));
  if (!memo.has(champId)) memo.set(champId, readNeed(rules, champId));
  return memo.get(champId);
}

function readNeed(rules: EmblemRules, champId: string): UnlockNeed | undefined {
  // "… without True Damage Akali unlocked" names what must not be there
  const text = englishUnlock(champById.get(champId)).replace(/\bwithout\b.*$/i, '');
  if (!text) return undefined;
  if (/\bgold\b|before Stage/i.test(text)) return { kind: 'never' };
  const self = rules.units.get(champId)?.rosterKey;
  const ids = [...rules.units.values()].filter((unit) => unit.rosterKey !== self && titleNamesChampion(text, unit.rosterKey)).map((unit) => unit.id);
  if (ids.length) return { kind: 'units', ids };
  const traitIds = [...rules.traits.keys()].filter((id) => titleNamesChampion(text, englishName(traitById.get(id))));
  if (!traitIds.length) return undefined;
  const stars = /(\d+) unique star levels/i.exec(text);
  if (stars) return { kind: 'stars', traitIds, n: Number(stars[1]) };
  const count = /(\d+) unique/i.exec(text);
  if (count) return { kind: 'count', traitIds, n: Number(count[1]) };
  // "3 items on an Ionic Spark or Hitmaker champion": one such champion, the items are the player's to give
  if (/\bitems?\b/i.test(text)) return { kind: 'count', traitIds, n: 1 };
  return { kind: 'active', traitIds };
}
