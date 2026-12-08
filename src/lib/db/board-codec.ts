/**
 * Storage codec for `match_boards.boards_json` (the 8 boards of one match).
 *
 * The first format was an array of board objects whose units/traits/augments were JSON strings inside
 * JSON: every quote escaped, every field name repeated per unit, ~19.7 KB a match (1.8 GB of D1 for a
 * week of matches, 08/12). v2 keeps every value but drops the keys (fixed-position arrays): ~8.2 KB a
 * match, written as `j2:<json>`. Older rows (a plain JSON array) still decode, so nothing is migrated:
 * they leave with retention.
 *
 * Not gzipped on purpose: gzip brought it to ~3.5 KB but decoding took 0.12 ms a match against 0.04 ms
 * plain (and 0.076 ms for the first format), measured on 300 prod matches. Rebuilds decode thousands of
 * matches, and Workers CPU is billed while 1 GB of D1 storage costs $0.75 a month.
 *
 * Decoding returns the arrays already parsed, so readers no longer parse three JSON strings per board.
 */
import type { StoredParticipantTrait, StoredParticipantUnit } from './schema';

/** One board as readers get it back (match id and region come from the row it was stored in) */
export interface DecodedBoard {
  puuid: string;
  riot_id: string | null;
  placement: number;
  level: number | null;
  gold_left: number | null;
  damage_dealt: number | null;
  cluster_id: string | null;
  augments: string[];
  traits: StoredParticipantTrait[];
  units: StoredParticipantUnit[];
}

/** A board as the writer has it: the participant row with its JSON-string columns */
export interface BoardInput {
  puuid: string;
  riot_id: string | null;
  placement: number;
  level: number | null;
  gold_left: number | null;
  damage_dealt: number | null;
  cluster_id: string | null;
  augments_json: string | null;
  traits_json: string | null;
  units_json: string | null;
}

const PLAIN_PREFIX = 'j2:';

type PackedTrait = [string, string, number, number, number];
/** champId, rawId (0 = same as champId, null = none), stars, cost, items, isSummon (1/0/null), luxElement, row, col */
type PackedUnit = [string, string | 0 | null, number, number, string[], 0 | 1 | null, string | null, number, number];
type PackedBoard = [
  string,
  string | null,
  number,
  number | null,
  number | null,
  number | null,
  string | null,
  string[],
  PackedTrait[],
  PackedUnit[],
];

function parseList<T>(json: string | null): T[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json) as unknown;
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

function packUnit(u: StoredParticipantUnit): PackedUnit {
  return [
    u.champId,
    u.rawId === undefined ? null : u.rawId === u.champId ? 0 : u.rawId,
    u.stars,
    u.cost,
    Array.isArray(u.items) ? u.items : [],
    u.isSummon === undefined ? null : u.isSummon ? 1 : 0,
    u.luxElement ?? null,
    u.row,
    u.col,
  ];
}

function unpackUnit(p: PackedUnit): StoredParticipantUnit {
  const [champId, rawId, stars, cost, items, summon, lux, row, col] = p;
  return {
    champId,
    ...(rawId === null ? {} : { rawId: rawId === 0 ? champId : rawId }),
    stars: stars as 1 | 2 | 3,
    cost,
    items: Array.isArray(items) ? items : [],
    ...(summon === null ? {} : { isSummon: summon === 1 }),
    ...(lux ? { luxElement: lux } : {}),
    row,
    col,
  };
}

function packBoard(b: BoardInput): PackedBoard {
  return [
    b.puuid,
    b.riot_id,
    b.placement,
    b.level,
    b.gold_left,
    b.damage_dealt,
    b.cluster_id,
    parseList<string>(b.augments_json),
    parseList<StoredParticipantTrait>(b.traits_json).map((t) => [t.apiName, t.name, t.numUnits, t.style, t.tierCurrent]),
    parseList<StoredParticipantUnit>(b.units_json).map(packUnit),
  ];
}

function unpackBoard(p: PackedBoard): DecodedBoard {
  const [puuid, riot_id, placement, level, gold_left, damage_dealt, cluster_id, augments, traits, units] = p;
  return {
    puuid,
    riot_id,
    placement,
    level,
    gold_left,
    damage_dealt,
    cluster_id,
    augments: Array.isArray(augments) ? augments : [],
    traits: (Array.isArray(traits) ? traits : []).map(([apiName, name, numUnits, style, tierCurrent]) => ({
      apiName,
      name,
      numUnits,
      style,
      tierCurrent,
    })),
    units: (Array.isArray(units) ? units : []).map(unpackUnit),
  };
}

/** Serialize the boards of one match for the boards_json column */
export function encodeBoards(boards: ReadonlyArray<BoardInput>): string {
  return PLAIN_PREFIX + JSON.stringify(boards.map(packBoard));
}

/** Parse a boards_json value in any of its formats; [] when it can't be read */
export function decodeBoards(stored: string): DecodedBoard[] {
  try {
    if (stored.startsWith(PLAIN_PREFIX)) {
      return (JSON.parse(stored.slice(PLAIN_PREFIX.length)) as PackedBoard[]).map(unpackBoard);
    }
    // First format: board objects with JSON-string columns
    return (JSON.parse(stored) as BoardInput[]).map((b) => ({
      puuid: b.puuid,
      riot_id: b.riot_id,
      placement: b.placement,
      level: b.level,
      gold_left: b.gold_left,
      damage_dealt: b.damage_dealt,
      cluster_id: b.cluster_id,
      augments: parseList<string>(b.augments_json),
      traits: parseList<StoredParticipantTrait>(b.traits_json),
      units: parseList<StoredParticipantUnit>(b.units_json),
    }));
  } catch {
    return [];
  }
}

/**
 * player_games.units_json: only the champion ids the player page counts (summons left out). The first
 * format stored the whole unit list (~1.2 KB a row, a copy of what match_boards already holds).
 */
export function encodePlayerUnits(unitsJson: string | null): string | null {
  if (!unitsJson) return null;
  const units = parseList<StoredParticipantUnit>(unitsJson);
  return JSON.stringify(units.filter((u) => u && u.champId && !u.isSummon).map((u) => u.champId));
}

/** Champion ids of a player_games.units_json value in either format */
export function decodePlayerUnits(unitsJson: string | null): string[] {
  return parseList<string | { champId?: string; isSummon?: boolean }>(unitsJson).flatMap((u) =>
    typeof u === 'string' ? [u] : u && u.champId && !u.isSummon ? [u.champId] : []
  );
}
