import list from './tacticians.json';
import { hashSeed, nextRandomState } from './seed';

/** Official Little Legends (Riot Data Dragon tooltip art, self-hosted). Purely cosmetic lobby avatars. */
export interface Tactician {
  id: string;
  name: string;
  src: string;
}

export const TACTICIANS: readonly Tactician[] = list.map(({ id, name, src }) => ({ id, name, src }));

/**
 * The player keeps one legend across runs (`preferredId`, else the first entry). Each bot gets a different
 * one, picked by a seed-driven shuffle so the same seed always shows the same lobby.
 */
export function assignTacticians(seed: string, botCount: number, preferredId?: string): { player: Tactician; bots: Tactician[] } {
  const player = TACTICIANS.find(item => item.id === preferredId) ?? TACTICIANS[0];
  const rest = TACTICIANS.filter(item => item !== player);
  let state = hashSeed(`tacticians:${seed}`);
  for (let index = rest.length - 1; index > 0; index--) {
    state = nextRandomState(state);
    const swap = state % (index + 1);
    [rest[index], rest[swap]] = [rest[swap], rest[index]];
  }
  return { player, bots: Array.from({ length: botCount }, (_, index) => rest[index % rest.length]) };
}
