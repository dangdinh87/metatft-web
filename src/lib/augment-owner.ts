/** The trait or champion an augment belongs to (its emblem, its Hero Augment…), null for a general augment. */
import { champById, tftData } from '../data/gameData';
import { augmentOwnerId } from './comp-guide-facts';

const traitIdOf = (id: string) => {
  const low = id.toLowerCase();
  return tftData.traits.find((t) => t.apiName.toLowerCase() === low)?.apiName;
};
const unitIdOf = (id: string) => (champById.has(id) ? id : undefined);

export const augmentOwner = (augmentId: string) => augmentOwnerId(augmentId, traitIdOf, unitIdOf);
