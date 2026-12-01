import list from './tacticians.json';
import { hashSeed, nextRandomState } from './seed';

/** Official Little Legends (Riot Data Dragon tooltip art, self-hosted). Purely cosmetic lobby avatars. */
export interface Tactician {
  id: string;
  name: string;
  src: string;
}

export const TACTICIANS: readonly Tactician[] = list.map(({ id, name, src }) => ({ id, name, src }));

export const isTacticianId = (value: unknown): value is string =>
  typeof value === 'string' && TACTICIANS.some(item => item.id === value);

/**
 * The player keeps one legend across runs (`preferredId`, else the first entry). Bots draw from a seed-driven
 * shuffle of the whole roster that ignores the player's pick, so the same seed always shows the same lobby and
 * changing your legend only swaps the one bot that would have shared it. No bot ever wears the player's legend.
 */
export function assignTacticians(seed: string, botCount: number, preferredId?: string): { player: Tactician; bots: Tactician[] } {
  const player = TACTICIANS.find(item => item.id === preferredId) ?? TACTICIANS[0];
  const order = [...TACTICIANS];
  let state = hashSeed(`tacticians:${seed}`);
  for (let index = order.length - 1; index > 0; index--) {
    state = nextRandomState(state);
    const swap = state % (index + 1);
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  const rest = order.filter(item => item !== player);
  return { player, bots: Array.from({ length: botCount }, (_, index) => rest[index % rest.length]) };
}
