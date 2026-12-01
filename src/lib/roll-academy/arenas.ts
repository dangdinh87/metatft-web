import list from './arenas.json';

/** Official Riot TFT arenas (Data Dragon `tft-arena`, self-hosted, top-down renders). Cosmetic round backdrops. */
export interface Arena {
  id: string;
  name: string;
  src: string;
}

/** Default backdrop: the Set 19 key art, which keeps the round looking exactly as it always has. */
export const DEFAULT_ARENA_ID = 'season';
export const SEASON_ART = '/art/ambient/set19-wide-1920.webp';

export const ARENAS: readonly Arena[] = list.map(({ id, name, src }) => ({ id, name, src }));

const byId = new Map(ARENAS.map(arena => [arena.id, arena]));

export const isArenaId = (value: unknown): value is string =>
  typeof value === 'string' && (value === DEFAULT_ARENA_ID || byId.has(value));

/** A saved id that no longer exists falls back to the default instead of leaving the round without a backdrop. */
export const arenaById = (id: string): Arena | undefined => byId.get(id);
