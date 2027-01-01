import {
  adoptObservedPatch,
  augmentById,
  calculateSynergies,
  champById,
  itemById,
  resolveCanonicalItemId,
  tftData,
  traitById,
  traitByName,
} from '../../data/gameData';
import { boardCarryIds, compLead, getArchetypeSignatures, matchArchetype, MATCH_THRESHOLD } from './archetype-signature-match';
import { tierFromAvgPlace } from '../stats/place-tier';
import { buildObservedLineup, fullBuildsOnly, keepItemHolders, medianBoardSize, observedUnitItems, observedUnitStars, type ObservedUnitStats } from './observed-lineup';
import { isFullBuild, topBuilds } from '../three-slot-items';
import { observedPlaystyle, SLOW_ROLL_BY_COST } from './observed-playstyle';
import { computeLobbySignals } from './lobby-signals';
import { computeLevelBoards, dropForeignLevelLineups, type LevelBoardStat } from './level-boards';
import { HIDDEN_COMP_IDS, META_COMPS, withCuratedDefinition } from '../../data/metaComps';
import { disambiguateCompNames } from './comp-name-dedupe';
import { realCarryId } from './comp-real-carry';
import { LIVE_SET_RANKED_START_MS } from '../../data/set-registry';
import { decodeRawMatch, encodeRawMatch } from '../db/raw-match-codec';
import type {
  BoardUnit,
  EmblemUse,
  EntityStatRow,
  ItemComboStat,
  ItemHolder,
  LeaderboardEntry,
  LobbyParticipant,
  MatchParticipant,
  MetaComp,
  MetaSyncStatus,
  PlayerProfile,
  PlaystyleTag,
  RegionCode,
  StatsEntityType,
  StatsRegion,
  TierRank,
  UnitStarStat,
} from '../../types/tft';
import {
  isSummonUnitId,
  lookupMatchUnit,
  resolveMatchItemId,
  resolveMatchTraitId,
  resolveMatchUnitId,
} from '../cdragon/sync';
import {
  countCrawlPlayers,
  enqueueMatchIds,
  getCachedPlayerRow,
  getHighEloRosterInfo,
  getLadderCursor,
  iterateRegionBoardPages,
  getRegionCounts,
  getLadderCursorState,
  getRegionEntityStats,
  hasRegionEntityStats,
  markCrawlPlayerCrawled,
  pickCrawlPlayers,
  pruneCrawlQueue,
  pruneStaleCrawlPlayers,
  RANKED_TFT_QUEUE_ID,
  replaceHighEloCrawlPlayers,
  resolveQueuedMatch,
  setLadderCursor,
  skipQueuedMatchesBefore,
  takePendingMatchIds,
  upsertCrawlPlayers,
  type MatchScope,
  type ParticipantWithPatch,
  getRegionMetaClusters,
  getLatestPatch,
  getSyncStateRow,
  replaceRegionEntityStats,
  replaceRegionMetaClusters,
  upsertCachedPlayerRow,
  upsertMatchBundle,
  upsertSyncStateRow,
  type DbAdapter,
  listSeasonRosterTiers,
  getSeasonLadderStarts,
} from '../db/adapter';
import type {
  EntityStatDbRow,
  MatchRow,
  MetaClusterRow,
  ParticipantRow,
  StoredParticipantTrait,
  StoredParticipantUnit,
} from '../db/schema';
import {
  parseRegionCode,
  RiotApiClient,
  RiotApiHttpError,
  RiotApiRateLimitError,
  type RiotMatchDto,
  type RiotMatchParticipantDto,
} from '../riot/client';
import { rebuildInsights } from '../stats/insights-store';
import { appendDerivedTags } from '../comp-derived-tags';
import { applySplusPicks } from '../consensus/consensus-splus-scoring';
import { readSplusOverlay } from '../consensus/daily-splus-job';
import { capRareTopTiers, fillSecondTier, fillTopTier, mergeArchetypeVariants, mergeSameLineupComps, type ArchetypeFrame } from '../consensus/archetype-merge';
import { keptApart } from './comps-kept-apart';
import { lineupOverlap, presenceVector, seedOfDiscoveredLineup } from './discovered-seed-fold';
import { heroBoardClusterId, isDamageItem } from '../hero-augment';
import { isRangedHero, keepRangedHeroesBack, RANGED_HERO_RANGE } from '../ranged-hero-positioning';
import { boardMainTrait, heroCompBaseId, heroCompIdOf, isHeroCompId } from '../hero-comp-id';
import { bracketSplusPicks } from '../consensus/splus-bracket-gate';
import { applyReferenceBoards } from '../consensus/reference-board';
import { readApiSnapshotStrict, writeApiSnapshot } from '../db/api-snapshots';
import { bracketForFloor, isBracketSet, parseRankSet } from '../rank-set';
import { chooseReadWindow, readAggregateCounts, readWeightedCompStats } from '../stats/comp-day-aggregates';
import { fullItemsOf, readCompDetailTotals } from '../stats/comp-day-details';
import { detailBlocksFromTotals, DETAIL_MIN_BOARDS, type DetailBlocks } from './comp-detail-blocks';
import { GLOBAL_POOL_MAX_AGE_MS, globalDetailPool, pooledDetailFor } from './global-detail-pool';
import { alignLineupWithPresence } from './lineup-presence-align';
import { carriesAtTwoStars } from './carry-star-floor';
import { pickOpenTabBoard, pickRealBoard, sameUnits, toBoard } from './real-board';
import { namesAbsentUnit } from './stale-seed-identity';
import { readBalanceMidpatchDays } from '../stats/balance-midpatch-days';
import { capTierBySample, capTiersBySample } from './tier-sample-floor';
import { rankedTftEntry } from '../riot/ranked-tft-entry';
import { applyFreshTierMoves, applyTierMoves } from '../stats/tier-history';
import { openServed, readServedInputs, servedStamp, writeServed, type ServedOption } from './served-comps';
import { itemHolders } from './item-holders';
import { artifactUseByComp } from './artifact-use';
import { emblemUseFromBoards } from './emblem-use';
import { withAugmentPicks } from '../augment-comps';
import { keepLoneUnitsApart } from '../lone-unit-positioning';
import {
  computeDerivedTags,
  computePatchTrend,
  computeUnitPresence,
  FAST9_MIN_SHARE,
  finishedBoards,
  resolvePatchPair,
} from './comp-signals';
import {
  BRACKET_MIN_LEVEL,
  DEFAULT_RANK_BRACKET,
  parseRankBracket,
  RANK_BRACKETS,
  RANK_LEVEL,
  rankLevelOf,
  type RankBracket,
} from '../rank-brackets';

/** Match/board counts: running totals when caught up (cheap), else an exact count of the tables */
async function countRegion(db: DbAdapter, region: string, scope: MatchScope): Promise<{ matchesCount: number; participantsCount: number }> {
  return (await readAggregateCounts(db, region, scope)) ?? getRegionCounts(db, region, scope);
}

const SPAWNED_TOKEN_IDS = new Set(['DA_Cinderling18', 'DA_Krug18']);

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Fewest boards with an item before it can be listed as lifting a comp (beyond the comp's top 12 items). */
const ITEM_BOOST_MIN_GAMES = 6;
/** Entity "best pairing" chips (/stats): a pair needs this many games, and is shrunk toward the entity's own average by PAIR_PRIOR_GAMES */
const PAIR_MIN_GAMES = 10;
const PAIR_PRIOR_GAMES = 20;


function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function computePlaceHist(placements: number[]): number[] {
  if (placements.length === 0) return [0, 0, 0, 0, 0, 0, 0, 0];
  const counts = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const p of placements) {
    const idx = Math.max(0, Math.min(7, Math.round(p) - 1));
    counts[idx] += 1;
  }
  const total = placements.length;
  const pct = counts.map((c) => round1((c / total) * 100));
  const sum = pct.reduce((a, b) => a + b, 0);
  const residual = round1(100 - sum);
  if (Math.abs(residual) >= 0.1) {
    const maxIdx = pct.reduce((best, val, i) => (val > pct[best] ? i : best), 0);
    pct[maxIdx] = round1(Math.max(0, pct[maxIdx] + residual));
  }
  return pct;
}

// Fallback patch label for the active set (e.g. '19.1') when a match lacks game_version
// (the UE5 client reports game_version "TFT Unreal Version ?.?.?.?", so this fallback is the common case)
const DEFAULT_PATCH = /\d+\.\d+/.exec(tftData.patchLabel)?.[0] ?? `${tftData.setNumber}.1`;

function extractPatchFromVersion(gameVersion?: string | null): string {
  if (!gameVersion) return DEFAULT_PATCH;
  const m = gameVersion.match(/(\d+\.\d+)/);
  if (m && !m[1].startsWith('0.')) return m[1];
  return DEFAULT_PATCH;
}

function inferRegionFromMatchId(matchId: string, fallback: RegionCode = 'VN2'): RegionCode {
  const prefix = matchId.split('_')[0]?.toUpperCase();
  return parseRegionCode(prefix, fallback) ?? fallback;
}

/** Template units whose name appears in the comp's (vi or en) name: "Pentakill Rock Kayle" → Kayle */
function unitsNamedIn(comp: MetaComp): Set<string> {
  const names = `${comp.name} ${comp.nameEn ?? ''}`.toLowerCase();
  const out = new Set<string>();
  for (const u of comp.units) {
    const ch = champById.get(u.champId);
    for (const n of [ch?.name, ch?.nameEn]) if (n && names.includes(n.toLowerCase())) out.add(u.champId);
  }
  return out;
}

/** "Chủ lực: A, B, C" from the units that hold the most items (cost breaks ties); null if nobody holds 2+ */
function carrySubtitles(units: BoardUnit[]): { vi: string; en: string } | null {
  const holders = units
    .filter((u) => u.items.length >= 2)
    .sort((a, b) => {
      const ca = champById.get(a.champId)?.cost ?? 1;
      const cb = champById.get(b.champId)?.cost ?? 1;
      return b.items.length - a.items.length || cb - ca;
    })
    .slice(0, 3);
  if (holders.length === 0) return null;
  const vi = holders.map((u) => champById.get(u.champId)?.name || u.champId);
  const en = holders.map((u) => champById.get(u.champId)?.nameEn || champById.get(u.champId)?.name || u.champId);
  return { vi: `Chủ lực: ${vi.join(', ')}`, en: `Carries: ${en.join(', ')}` };
}

export function localizeCompEnglishFields(comp: MetaComp): { nameEn: string; subtitleEn: string } {
  if (comp.nameEn && comp.subtitleEn) {
    return { nameEn: comp.nameEn, subtitleEn: comp.subtitleEn };
  }

  const synergies = calculateSynergies(comp.units).filter((s) => s.style > 0);
  const topTraitsEn = synergies
    .slice(0, 2)
    .map((s) => `${s.currentMin || s.count} ${s.trait.nameEn || s.trait.name}`);

  const carriesEn = [...comp.units]
    .sort((a, b) => {
      const ca = champById.get(a.champId)?.cost ?? 1;
      const cb = champById.get(b.champId)?.cost ?? 1;
      return b.items.length * 3 + cb - (a.items.length * 3 + ca);
    })
    .slice(0, 2)
    .map((u) => {
      const ch = champById.get(u.champId);
      return ch?.nameEn || ch?.name || u.champId;
    });

  const nameEn =
    comp.nameEn ||
    (topTraitsEn.length > 0 && carriesEn.length > 0
      ? `${topTraitsEn[0]} ${carriesEn[0]}`
      : carriesEn.join(' & ') || comp.name);

  const subtitleEn =
    comp.subtitleEn ||
    `${carriesEn.join(' & ')} • ${comp.playstyle}${
      topTraitsEn[1] ? ` • ${topTraitsEn[1]}` : ''
    }`;

  return { nameEn, subtitleEn };
}

export function normalizeBoardParticipant(
  p: RiotMatchParticipantDto,
  matchSeed: string
): {
  riotId: string | null;
  placement: number;
  level: number;
  goldLeft: number;
  damageDealt: number;
  augments: string[];
  traits: StoredParticipantTrait[];
  units: StoredParticipantUnit[];
  clusterId: string;
} {
  const gameName = typeof p.riotIdGameName === 'string' ? p.riotIdGameName.trim() : '';
  const tagLine =
    typeof p.riotIdTagline === 'string'
      ? p.riotIdTagline.trim()
      : typeof p.riotIdTagLine === 'string'
        ? p.riotIdTagLine.trim()
        : '';
  const riotId = gameName && tagLine ? `${gameName}#${tagLine}` : null;
  const placement = Math.max(1, Math.min(8, Number(p.placement) || 8));
  const level = Math.max(1, Math.min(11, Number(p.level) || 8));

  const traits: StoredParticipantTrait[] = [];
  let riftbeastUnits = 0;
  for (const t of p.traits || []) {
    if (!t?.name) continue;
    const apiName = resolveMatchTraitId(t.name);
    const traitDef = traitById.get(apiName);
    const style = Number(t.style ?? 0);
    const numUnits = Number(t.num_units ?? 0);
    if (apiName === 'DA_Riftbeast18') riftbeastUnits = numUnits;
    if (style > 0 || numUnits >= 2) {
      traits.push({
        apiName,
        name: traitDef?.name || t.name,
        numUnits,
        style,
        tierCurrent: Number(t.tier_current ?? 0),
      });
    }
  }

  const rawUnits = Array.isArray(p.units) ? p.units : [];
  const prelimUnits: Array<{
    champId: string;
    rawId: string;
    stars: 1 | 2 | 3;
    cost: number;
    items: string[];
    isSummon: boolean;
    luxElement?: string;
  }> = [];

  for (const u of rawUnits) {
    if (!u?.character_id) continue;
    const resolved = lookupMatchUnit(u.character_id);
    const canonicalItems = (u.itemNames || [])
      .map((rawIt) => resolveCanonicalItemId(resolveMatchItemId(rawIt)))
      .filter((id) => Boolean(id));

    const stars = (u.tier === 3 ? 3 : u.tier === 2 ? 2 : 1) as 1 | 2 | 3;
    const cost = resolved.champion?.cost ?? Math.max(1, Math.min(5, (u.rarity ?? 0) + 1));

    const isExcessSpawnedToken =
      SPAWNED_TOKEN_IDS.has(resolved.canonicalId) &&
      canonicalItems.length === 0 &&
      riftbeastUnits < 5 &&
      rawUnits.length > level;

    prelimUnits.push({
      champId: resolved.canonicalId,
      rawId: u.character_id,
      stars,
      cost,
      items: canonicalItems.slice(0, 3),
      isSummon: resolved.isSummon || isSummonUnitId(u.character_id) || isExcessSpawnedToken,
      ...(resolved.luxElement ? { luxElement: resolved.luxElement } : {}),
    });
  }

  const coreUnits = prelimUnits.filter((u) => !u.isSummon);
  const activeTraitMap = new Map<string, number>();
  for (const t of traits) {
    if (t.style > 0) activeTraitMap.set(t.apiName, t.numUnits);
  }
  // Match against META_COMPS archetypes (carry-aware: archetype-signature-match.ts)
  const { sig: bestSig, sim: bestSim } = matchArchetype(coreUnits, activeTraitMap, getArchetypeSignatures());

  let clusterId: string;
  if (bestSig && bestSim >= MATCH_THRESHOLD) {
    clusterId = bestSig.comp.id;
  } else {
    const sortedCarries = [...coreUnits].sort(
      (a, b) =>
        b.items.length * 3.2 + b.stars * 1.8 + b.cost * 1.6 -
        (a.items.length * 3.2 + a.stars * 1.8 + a.cost * 1.6)
    );
    const primaryCarry = sortedCarries[0]?.champId || 'Flex';
    const topTrait =
      [...traits]
        .filter((t) => t.style > 0)
        .sort((a, b) => b.style * 10 + b.numUnits - (a.style * 10 + a.numUnits))[0]?.apiName ||
      'Flex';
    const cleanTrait = topTrait.replace(/^(DA_\d+_|DA_)/i, '').replace(/\d+$/g, '').toLowerCase();
    const cleanCarry = primaryCarry
      .replace(/^(DA_\d+_|DA_)/i, '')
      .replace(/\d+(_[A-Z]+)?$/i, '')
      .toLowerCase();
    clusterId = `live-${cleanTrait}-${cleanCarry}`;
  }
  // A hero unit built as the carry is a Hero Augment comp of its own, whatever trait comp it resembles (hero-comp-id.ts)
  clusterId = heroBoardClusterId(coreUnits, traits) ?? clusterId;

  // Suggested 4x7 layout for board display. Riot's match API has no board positions, so these are heuristic, never observed
  const occupied = new Set<string>();
  const mirrorBoard = (deterministicHash(`${matchSeed}:${p.puuid}`) & 1) === 1;
  const matchedCoords = bestSim >= MATCH_THRESHOLD && bestSig ? bestSig.unitCoords : null;

  const takeCell = (preferredRow: number, preferredCol: number): { row: number; col: number } => {
    const col = mirrorBoard ? 6 - preferredCol : preferredCol;
    const key0 = `${preferredRow}:${col}`;
    if (!occupied.has(key0)) {
      occupied.add(key0);
      return { row: preferredRow, col };
    }
    const colOrder = mirrorBoard ? [6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6];
    const rowOrder =
      preferredRow === 3
        ? [3, 2, 1, 0]
        : preferredRow === 0
          ? [0, 1, 2, 3]
          : [preferredRow, 1, 2, 0, 3];
    for (const r of rowOrder) {
      for (const c of colOrder) {
        const k = `${r}:${c}`;
        if (!occupied.has(k)) {
          occupied.add(k);
          return { row: r, col: c };
        }
      }
    }
    return { row: 0, col: 0 };
  };

  let frontCursor = 2;
  let midCursor = 1;
  let backCarryCorner = 6;
  let backSupportCursor = 0;

  const positionedUnits: StoredParticipantUnit[] = prelimUnits.map((u) => {
    const archPos = matchedCoords?.get(u.champId);
    if (archPos && !u.isSummon) {
      const pos = takeCell(archPos.row, archPos.col);
      return { ...u, row: pos.row, col: pos.col };
    }

    const ch = champById.get(u.champId);
    // A Hero Augment can turn a melee unit ranged (Olaf → marksman): place it by the range it plays at
    const range = isRangedHero(u, isDamageItem) ? RANGED_HERO_RANGE : (ch?.stats.range ?? 1);
    let prefRow = 0;
    let prefCol = 3;

    if (range >= 3) {
      prefRow = 3;
      if (u.items.length >= 2) {
        prefCol = backCarryCorner;
        backCarryCorner = backCarryCorner === 6 ? 0 : Math.max(1, backCarryCorner - 1);
      } else {
        prefCol = Math.min(5, backSupportCursor++);
      }
    } else if (range === 2 || (range === 1 && u.items.length >= 2 && (ch?.role || '').includes('Fighter'))) {
      prefRow = 1;
      prefCol = Math.min(5, midCursor++);
    } else {
      prefRow = 0;
      prefCol = frontCursor <= 5 ? frontCursor++ : 1;
    }

    const pos = takeCell(prefRow, prefCol);
    return { ...u, row: pos.row, col: pos.col };
  });

  const rawAugs = Array.isArray(p.augments)
    ? p.augments.filter((a): a is string => typeof a === 'string' && a.length > 0)
    : [];

  return {
    riotId,
    placement,
    level,
    goldLeft: Math.max(0, Number(p.gold_left) || 0),
    damageDealt: Math.max(0, Number(p.total_damage_to_players) || 0),
    augments: rawAugs,
    traits,
    // Amumu's Emo wants no ally next to him; the heuristic above fills the middle front hexes first
    units: keepLoneUnitsApart(positionedUnits),
    clusterId,
  };
}

export async function ingestRiotMatch(
  db: DbAdapter,
  match: RiotMatchDto,
  fallbackRegion: RegionCode = 'VN2',
  /** Ladder level of the player the match was found through; null = untagged, kept out of the meta */
  rankLevel: number | null = null
): Promise<boolean> {
  const matchId = match?.metadata?.match_id;
  const info = match?.info;
  const participants = info?.participants;
  if (!matchId || !info || !Array.isArray(participants) || participants.length === 0) {
    return false;
  }

  const region = inferRegionFromMatchId(matchId, fallbackRegion);
  const queueId = Number(info.queue_id ?? info.queueId ?? 1100);
  // Untagged payloads get 0 so they never count toward any set's meta (queries filter by set)
  const setNum = Number(info.tft_set_number ?? 0);
  const now = Date.now();

  const matchRow: MatchRow = {
    match_id: matchId,
    region,
    game_datetime: info.game_datetime ? Number(info.game_datetime) : now,
    game_length: info.game_length ? Number(info.game_length) : 1800,
    game_version: info.game_version || null,
    patch: extractPatchFromVersion(info.game_version),
    queue_id: queueId,
    tft_set_number: setNum,
    raw_json: await encodeRawMatch(match),
    ingested_at: now,
  };

  const participantRows: ParticipantRow[] = participants
    .filter((p) => Boolean(p?.puuid))
    .map((p) => {
      const norm = normalizeBoardParticipant(p, matchId);
      return {
        match_id: matchId,
        puuid: p.puuid,
        riot_id: norm.riotId,
        region,
        placement: norm.placement,
        level: norm.level,
        gold_left: norm.goldLeft,
        damage_dealt: norm.damageDealt,
        cluster_id: norm.clusterId,
        augments_json: JSON.stringify(norm.augments),
        traits_json: JSON.stringify(norm.traits),
        units_json: JSON.stringify(norm.units),
      };
    });

  await upsertMatchBundle(db, matchRow, participantRows, rankLevel);
  return true;
}

export async function ingestCachedApiEntries(
  db: DbAdapter,
  entries: Array<{ key?: string; data?: unknown }>
): Promise<{ importedMatches: number; touchedRegions: Set<RegionCode> }> {
  let importedMatches = 0;
  const touchedRegions = new Set<RegionCode>();

  for (const entry of entries) {
    if (!entry || typeof entry.key !== 'string' || !entry.key.startsWith('match:')) continue;
    const matchDto = entry.data as RiotMatchDto | undefined;
    const matchId = matchDto?.metadata?.match_id || entry.key.slice('match:'.length);
    if (!matchDto?.info?.participants?.length) continue;

    const region = inferRegionFromMatchId(matchId, 'VN2');
    const ok = await ingestRiotMatch(
      db,
      {
        ...matchDto,
        metadata: {
          ...matchDto.metadata,
          match_id: matchId,
        },
      },
      region
    );
    if (ok) {
      importedMatches += 1;
      touchedRegions.add(region);
    }
  }

  for (const region of touchedRegions) {
    await rebuildRegionAnalytics(db, region);
  }

  return { importedMatches, touchedRegions };
}

interface ParsedBoardRecord {
  matchId: string;
  puuid: string;
  placement: number;
  level: number;
  clusterId: string;
  /** Patch of the board's match (null when the row came without one) */
  patch: string | null;
  augments: string[];
  traits: StoredParticipantTrait[];
  units: StoredParticipantUnit[];
}

/** Units fielded in at least half of a cluster's boards (its typical lineup, cheap to compute). */
function typicalUnitIds(boards: ParsedBoardRecord[]): Set<string> {
  const seen = new Map<string, number>();
  for (const b of boards) {
    for (const id of new Set(b.units.map((u) => u.champId))) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  return new Set([...seen].filter(([, n]) => n * 2 >= boards.length).map(([id]) => id));
}


/**
 * Sample boards a Hero Augment comp needs to be built (hero-comp-id.ts). The sample is the newest ~16k boards of a
 * server, where Elise's hero boards were 11 on VN2 (21/12/2026) while MetaTFT counts 0.23% of boards: below the 20
 * boards of a reliable sample, the comp would never get the 3-day totals that make it one.
 */
const HERO_MIN_SAMPLE_BOARDS = 8;

/** New clusters whose typical lineups share at least this much are one comp (see the discovery loop). */
const DISCOVERED_MERGE_OVERLAP = 0.75;


function parseStoredParticipants(rows: ParticipantWithPatch[]): ParsedBoardRecord[] {
  const out: ParsedBoardRecord[] = [];
  for (const r of rows) {
    // Already parsed by board-codec (malformed rows decode to nothing)
    out.push({
      matchId: r.match_id,
      puuid: r.puuid,
      placement: Number(r.placement) || 8,
      level: Number(r.level) || 8,
      // Boards stored before the Hero Augment split (21/12/2026) are moved to their hero comp when read back
      clusterId: heroBoardClusterId(r.units, r.traits) ?? (r.cluster_id || 'live-flex'),
      patch: r.patch ?? null,
      augments: r.augments,
      traits: r.traits,
      units: r.units,
    });
  }
  return out;
}

/** The analysed sample, parsed page by page so only one page of raw boards_json is in memory at a time */
async function loadAnalysisBoards(db: DbAdapter, region: StatsRegion, scope: MatchScope): Promise<ParsedBoardRecord[]> {
  const out: ParsedBoardRecord[] = [];
  for await (const page of iterateRegionBoardPages(db, region, ANALYSIS_BOARD_LIMIT, scope)) {
    for (const b of parseStoredParticipants(page)) out.push(b);
  }
  return out;
}


function computeClusterMetricsForBoards(
  boards: ParsedBoardRecord[],
  totalBoardsInRegion: number,
  templateUnits?: BoardUnit[],
  /** Units the comp is named after: the observed lineup always keeps them */
  namedUnits: ReadonlySet<string> = new Set(),
  /** Every item holder counts toward the 4-holder cap (no swappable exception): Hero Augment comps, thin and mixed */
  capEveryHolder = false
): {
  gamesSampled: number;
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  pickRate: number;
  placeHist: number[];
  bisDeltas: Record<string, ItemComboStat[]>;
  itemDeltas: Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number; holders: ItemHolder[] }>;
  emblemUse: EmblemUse[] | undefined;
  starRates: Record<string, UnitStarStat[]>;
  representativeUnits: BoardUnit[];
  levelBoards: LevelBoardStat[];
} {
  const gamesSampled = boards.length;
  const placements = boards.map((b) => b.placement);
  const avgPlace =
    gamesSampled > 0
      ? round2(placements.reduce((a, b) => a + b, 0) / gamesSampled)
      : 4.5;
  const top4Rate =
    gamesSampled > 0
      ? round1((placements.filter((p) => p <= 4).length / gamesSampled) * 100)
      : 50;
  const winRate =
    gamesSampled > 0
      ? round1((placements.filter((p) => p === 1).length / gamesSampled) * 100)
      : 12.5;
  const pickRate = round2((gamesSampled / Math.max(1, totalBoardsInRegion)) * 100);
  const placeHist = computePlaceHist(placements);

  // Per-unit frequency, stars, items, and hex positions
  const unitApps = new Map<
    string,
    {
      count: number;
      starsMap: Map<1 | 2 | 3, number[]>;
      combosMap: Map<string, { items: string[]; places: number[] }>;
      singleItemsMap: Map<string, number[]>;
      hexMap: Map<string, { row: number; col: number; places: number[] }>;
    }
  >();

  const compItemPlaces = new Map<string, number[]>();

  for (const b of boards) {
    const seenBoardItems = new Set<string>();
    const seenBoardUnits = new Set<string>();

    for (const u of b.units) {
      if (u.isSummon) continue;
      if (seenBoardUnits.has(u.champId)) continue;
      seenBoardUnits.add(u.champId);

      let rec = unitApps.get(u.champId);
      if (!rec) {
        rec = {
          count: 0,
          starsMap: new Map(),
          combosMap: new Map(),
          singleItemsMap: new Map(),
          hexMap: new Map(),
        };
        unitApps.set(u.champId, rec);
      }
      rec.count += 1;

      const sList = rec.starsMap.get(u.stars) ?? [];
      sList.push(b.placement);
      rec.starsMap.set(u.stars, sList);

      const hKey = `${u.row}:${u.col}`;
      const hEntry = rec.hexMap.get(hKey) ?? { row: u.row, col: u.col, places: [] };
      hEntry.places.push(b.placement);
      rec.hexMap.set(hKey, hEntry);

      const fullItems = fullItemsOf(u.items);

      for (const iid of fullItems) {
        seenBoardItems.add(iid);
        const uIt = rec.singleItemsMap.get(iid) ?? [];
        uIt.push(b.placement);
        rec.singleItemsMap.set(iid, uIt);
      }

      if (fullItems.length >= 2 || isFullBuild(fullItems)) {
        const sortedCombo = [...fullItems].sort();
        const cKey = sortedCombo.join('+');
        const cEntry = rec.combosMap.get(cKey) ?? { items: sortedCombo, places: [] };
        cEntry.places.push(b.placement);
        rec.combosMap.set(cKey, cEntry);
      }
    }

    for (const iid of seenBoardItems) {
      const arr = compItemPlaces.get(iid) ?? [];
      arr.push(b.placement);
      compItemPlaces.set(iid, arr);
    }
  }

  // Build starRates and bisDeltas for core units
  const starRates: Record<string, UnitStarStat[]> = {};
  const bisDeltas: Record<string, ItemComboStat[]> = {};

  const sortedUnitsByFreq = Array.from(unitApps.entries()).sort((a, b) => {
    const ca = champById.get(a[0])?.cost ?? 1;
    const cb = champById.get(b[0])?.cost ?? 1;
    return b[1].count * 10 + cb - (a[1].count * 10 + ca);
  });

  for (const [champId, rec] of sortedUnitsByFreq.slice(0, 10)) {
    const unitTotal = Math.max(1, rec.count);
    const sStats: UnitStarStat[] = ([1, 2, 3] as const)
      .map((st) => {
        const places = rec.starsMap.get(st) ?? [];
        if (places.length === 0) return null;
        const stAvg = round2(places.reduce((a, b) => a + b, 0) / places.length);
        return {
          stars: st,
          rate: round1((places.length / unitTotal) * 100),
          avgPlace: stAvg,
        };
      })
      .filter((x): x is UnitStarStat => Boolean(x));

    if (sStats.length > 0) {
      starRates[champId] = sStats;
    }

    const comboList: ItemComboStat[] = Array.from(rec.combosMap.values())
      .map((c) => {
        const cAvg = round2(c.places.reduce((a, b) => a + b, 0) / c.places.length);
        return {
          items: c.items,
          games: c.places.length,
          avgPlace: cAvg,
          placeDelta: round2(cAvg - avgPlace),
        };
      })
      .sort((a, b) => b.games - a.games || a.avgPlace - b.avgPlace);

    if (comboList.length > 0) {
      bisDeltas[champId] = topBuilds(comboList, 4);
    }
  }

  const allItemDeltas = Array.from(compItemPlaces.entries())
    .map(([itemId, places]) => {
      const iAvg = round2(places.reduce((a, b) => a + b, 0) / places.length);
      return {
        itemId,
        games: places.length,
        avgPlace: iAvg,
        placeDelta: round2(iAvg - avgPlace),
      };
    })
    .sort((a, b) => b.games - a.games || a.placeDelta - b.placeDelta);
  // The 12 most used items (what the comp builds), plus up to 6 rarer ones that clearly lift it
  // (artifacts, radiants, emblems): "stronger when you have X" on comp views and item pages.
  const topItemDeltas = allItemDeltas.slice(0, 12);
  const minBoostGames = Math.max(ITEM_BOOST_MIN_GAMES, Math.round(gamesSampled * 0.03));
  const boostItemDeltas = allItemDeltas
    .slice(12)
    .filter((d) => d.games >= minBoostGames && d.placeDelta <= -0.2)
    .sort((a, b) => a.placeDelta - b.placeDelta)
    .slice(0, 6);
  // Who wears each listed item: "Ấn Đồ Tể · Vladimir" on the "Đồ đang có" chip (owner 11/12/2026:
  // "sao biết ai xài"); thresholds and why bisDeltas can't answer it in item-holders.ts
  const itemDeltas = [...topItemDeltas, ...boostItemDeltas].map((d) => ({ ...d, holders: itemHolders(unitApps, d.itemId, d.games) }));
  // Every emblem of the live set, not just the listed items (emblems mostly sit outside the top 12): Emblem Lab
  // and the drawer's "Ấn hay ghép" read which comps build one and who wears it (emblem-use.ts)
  const emblemUse = emblemUseFromBoards(unitApps, compItemPlaces, gamesSampled);

  // What the boards say about each unit (count, stars, items, full builds, hexes): one shape for both branches
  const observedStats = (rec: (typeof unitApps extends Map<string, infer R> ? R : never)): ObservedUnitStats => ({
    count: rec.count,
    stars: {
      1: rec.starsMap.get(1)?.length ?? 0,
      2: rec.starsMap.get(2)?.length ?? 0,
      3: rec.starsMap.get(3)?.length ?? 0,
    },
    items: new Map([...rec.singleItemsMap.entries()].map(([iid, pl]) => [iid, pl.length])),
    builds: new Map([...rec.combosMap.entries()].filter(([, c]) => isFullBuild(c.items)).map(([k, c]) => [k, c.places.length])),
    itemized: [...rec.combosMap.values()].reduce((a, c) => a + c.places.length, 0),
    hexes: [...rec.hexMap.values()].sort((a, b) => b.places.length - a.places.length).map(({ row, col }) => ({ row, col })),
  });

  // Representative 8-9 units (positions are a suggested layout, not observed)
  let representativeUnits: BoardUnit[];
  if (templateUnits && templateUnits.length > 0) {
    // Template positions; units, items and stars from the boards once there are enough of them
    // (src/lib/clustering/observed-lineup.ts). Thin samples keep the template as written.
    if (gamesSampled >= MIN_RELIABLE_GAMES) {
      const stats = new Map<string, ObservedUnitStats>();
      for (const [champId, rec] of unitApps) stats.set(champId, observedStats(rec));
      const sizes = boards.map((b) => b.units.filter((u) => !u.isSummon).length);
      representativeUnits = buildObservedLineup(templateUnits, stats, gamesSampled, medianBoardSize(sizes), namedUnits);
    } else {
      // Thin sample: the template as written, but never a 1–2 item partial (Beach Pop Graves Aurora with a lone
      // Rapid Firecannon, 18/12/2026) — a full build or none, like observed lineups
      representativeUnits = fullBuildsOnly(templateUnits);
    }
  } else {
    const usedCells = new Set<string>();
    const discoveredStats = new Map<string, ObservedUnitStats>();
    const discovered: BoardUnit[] = sortedUnitsByFreq.slice(0, 9).map(([champId, rec]) => {
      const bestHex = Array.from(rec.hexMap.values()).sort(
        (a, b) => b.places.length - a.places.length
      )[0] || { row: 0, col: 3 };
      let row = bestHex.row;
      let col = bestHex.col;
      while (usedCells.has(`${row}:${col}`)) {
        col = (col + 1) % 7;
        if (col === 0) row = (row + 1) % 4;
      }
      usedCells.add(`${row}:${col}`);

      // Same item rule as template comps: a full build or none (observed-lineup observedUnitItems)
      const unitStats = observedStats(rec);
      discoveredStats.set(champId, unitStats);
      const topItems = observedUnitItems(unitStats);

      const bestStar =
        (rec.starsMap.get(3)?.length ?? 0) >= Math.ceil(rec.count * 0.4)
          ? 3
          : (rec.starsMap.get(2)?.length ?? 0) >= Math.ceil(rec.count * 0.3)
            ? 2
            : 2;

      return {
        champId,
        row,
        col,
        stars: bestStar as 1 | 2 | 3,
        items: topItems,
      };
    });
    representativeUnits = keepItemHolders(discovered, discoveredStats, namedUnits, capEveryHolder ? 0 : gamesSampled);
  }

  // Thin samples would show one or two boards as "the" level-8 board: only with a reliable sample
  const levelBoards =
    gamesSampled >= MIN_RELIABLE_GAMES
      ? computeLevelBoards(boards, namedUnits, new Set(representativeUnits.map((u) => u.champId)))
      : [];
  // The shown lineup is the comp's most played real board, whole (real-board.ts); stars, items and hexes stay the
  // ones read off every board of the comp. Before the core / flex shares: those are counted around its carry.
  const heroUnits = capEveryHolder ? namedUnits : [];
  const realBoard = pickRealBoard(levelBoards, namedUnits, heroUnits) ?? pickOpenTabBoard(levelBoards, namedUnits, heroUnits);
  if (realBoard && !sameUnits(representativeUnits, realBoard.units)) {
    const stats = new Map<string, ObservedUnitStats>();
    for (const id of realBoard.units) {
      const rec = unitApps.get(id);
      if (rec) stats.set(id, observedStats(rec));
    }
    const board = toBoard<BoardUnit>(representativeUnits, realBoard.units, (champId, spot) => ({ champId, ...spot, stars: 2, items: [] }));
    representativeUnits = keepLoneUnitsApart(
      keepItemHolders(
        board.map((u) => {
          const st = stats.get(u.champId);
          return st ? { ...u, stars: observedUnitStars(st), items: observedUnitItems(st) } : u;
        }),
        stats,
        namedUnits,
        capEveryHolder ? 0 : gamesSampled
      )
    );
  }

  return {
    gamesSampled,
    avgPlace,
    top4Rate,
    winRate,
    pickRate,
    placeHist,
    bisDeltas,
    itemDeltas,
    emblemUse,
    starRates,
    // Boards stored before the ranged-hero placement still have the hero in front: fix the shown lineup too
    representativeUnits: keepLoneUnitsApart(keepRangedHeroesBack(representativeUnits, isDamageItem)),
    levelBoards,
  };
}

/** Unit presence (core / flex) and the patch trend of a comp, each only when its boards support it */
function observedBoardSignals(
  boards: ParsedBoardRecord[],
  patchPair: ReturnType<typeof resolvePatchPair>,
  lineup: readonly BoardUnit[]
): Pick<MetaComp, 'coreUnits' | 'flexUnits' | 'optionUnits' | 'patchTrend'> {
  // Core / flex on the boards that finished the comp (its main carry built), see finishedBoards
  const presence = computeUnitPresence(finishedBoards(boards, boardCarryIds(lineup)[0], MIN_RELIABLE_GAMES), MIN_RELIABLE_GAMES);
  const patchTrend = computePatchTrend(boards, patchPair, MIN_RELIABLE_GAMES);
  return {
    ...(presence
      ? {
          coreUnits: presence.core,
          flexUnits: presence.flex,
          ...(presence.options.length > 0 ? { optionUnits: presence.options } : {}),
        }
      : {}),
    ...(patchTrend ? { patchTrend } : {}),
  };
}

/**
 * The augments players actually took on this comp's ranked boards, most picked first (ties: better
 * average placement). Real picks only: an augment needs at least 2 boards; none observed → [].
 */
function observedTopAugments(boards: ParsedBoardRecord[], limit: number): string[] {
  const stats = new Map<string, { n: number; placeSum: number }>();
  for (const b of boards) {
    for (const id of new Set(b.augments)) {
      if (!augmentById.has(id)) continue;
      const st = stats.get(id) ?? { n: 0, placeSum: 0 };
      st.n += 1;
      st.placeSum += b.placement;
      stats.set(id, st);
    }
  }
  return [...stats.entries()]
    .filter(([, st]) => st.n >= 2)
    .sort((a, b) => b[1].n - a[1].n || a[1].placeSum / a[1].n - b[1].placeSum / b[1].n)
    .slice(0, limit)
    .map(([id]) => id);
}

/** A board's main trait: the active trait with the highest style, then the most units (the trait comp it is built on) */
function mainTraitOf(b: ParsedBoardRecord): string {
  return boardMainTrait(b.traits);
}

/**
 * The boards a Hero Augment comp's lineup is read from: the hero boards built on the most common main trait, when
 * they are a reliable sample; otherwise every hero board. Null when the hero is not on the boards.
 */
function heroLineupBoards(clusterId: string, boards: ParsedBoardRecord[]): { heroId: string; boards: ParsedBoardRecord[] } | null {
  const base = heroCompBaseId(clusterId);
  const heroId = boards[0]?.units.find((u) => heroCompIdOf(u.champId) === base)?.champId;
  if (!heroId) return null;
  const byTrait = new Map<string, ParsedBoardRecord[]>();
  for (const b of boards) {
    const t = mainTraitOf(b);
    byTrait.set(t, [...(byTrait.get(t) ?? []), b]);
  }
  const main = [...byTrait.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  return { heroId, boards: main.length >= MIN_RELIABLE_GAMES ? main : boards };
}

/**
 * Hero Augment clusters (`<base>--<main trait>`, hero-comp-id.ts) → the comps they are shown as. Branches of one hero
 * whose typical lineups are the same comp fold together (Renekton's Swiftstriker and EDM boards: same K'Sante, Jax, Vi,
 * Bard lineup), a branch too thin to build folds into the hero's branch it resembles most. A hero left with one comp
 * keeps its base id (links to `live-hero-sett` keep working); split heroes name each comp after its biggest branch and
 * the biggest comp also answers the base id. Measured 21/12/2026 on 6k matches of 6 servers: Renekton → Beach Pop
 * 4.98 / Swiftstriker + EDM 4.10 / Frontman 5.57 (MetaTFT's three Renekton clusters), every other hero one comp.
 */
function groupHeroBranches(
  clusters: Array<[string, ParsedBoardRecord[]]>
): Array<{ id: string; boards: ParsedBoardRecord[]; clusters: string[] }> {
  type Branch = { boards: ParsedBoardRecord[]; lineup: Set<string>; clusters: string[] };
  const byHero = new Map<string, Branch[]>();
  // biggest first, so a branch folds into the bigger one it matches
  for (const [id, boards] of [...clusters].sort((a, b) => b[1].length - a[1].length)) {
    const base = heroCompBaseId(id);
    const branches = byHero.get(base) ?? [];
    const lineup = typicalUnitIds(boards);
    const same = branches.find((b) => lineupOverlap(b.lineup, lineup) >= DISCOVERED_MERGE_OVERLAP);
    if (same) {
      same.boards = same.boards.concat(boards);
      same.clusters.push(id);
    } else branches.push({ boards, lineup, clusters: [id] });
    byHero.set(base, branches);
  }
  const out: Array<{ id: string; boards: ParsedBoardRecord[]; clusters: string[] }> = [];
  for (const [base, branches] of byHero) {
    const built = branches.filter((b) => b.boards.length >= HERO_MIN_SAMPLE_BOARDS);
    for (const thin of branches.filter((b) => b.boards.length < HERO_MIN_SAMPLE_BOARDS)) {
      const home = [...built].sort((a, b) => lineupOverlap(b.lineup, thin.lineup) - lineupOverlap(a.lineup, thin.lineup))[0];
      if (home) {
        home.boards = home.boards.concat(thin.boards);
        home.clusters.push(...thin.clusters);
      } else built.push(thin);
    }
    built.sort((a, b) => b.boards.length - a.boards.length);
    built.forEach((b, i) => {
      // boards stored between the 21/12 deploys carry the base id: they count in the hero's biggest comp
      const aliases = i === 0 && !b.clusters.includes(base) ? [base] : [];
      out.push({ id: built.length === 1 ? base : b.clusters[0], boards: b.boards, clusters: [...b.clusters, ...aliases] });
    });
  }
  return out;
}

function buildDiscoveredLiveComp(
  clusterId: string,
  boards: ParsedBoardRecord[],
  totalBoardsInRegion: number,
  updatedIso: string,
  patchPair: ReturnType<typeof resolvePatchPair>
): MetaComp {
  const heroComp = isHeroCompId(clusterId);
  const allMetrics = computeClusterMetricsForBoards(boards, totalBoardsInRegion);
  // A Hero Augment comp is one unit splashed into several trait comps (Lillia in K/DA Neeko and in Vệ Sĩ Jax): its
  // numbers count every hero board, its lineup comes from the boards of its main trait only, else the shown board
  // mixes two comps and hands items to the carries of both (VN2 preview 21/12/2026: five 3-item holders)
  // (the level tabs too: tabs whose boards don't match the shown one are dropped, level-boards.ts isOwnLineup)
  const lineup = heroComp ? heroLineupBoards(clusterId, boards) : null;
  const lineupMetrics = lineup
    ? computeClusterMetricsForBoards(lineup.boards, totalBoardsInRegion, undefined, new Set([lineup.heroId]), true)
    : null;
  const metrics = lineupMetrics
    ? { ...allMetrics, representativeUnits: lineupMetrics.representativeUnits, levelBoards: lineupMetrics.levelBoards }
    : allMetrics;
  const synergies = calculateSynergies(metrics.representativeUnits).filter((s) => s.style > 0);
  const topTraitsVi = synergies.slice(0, 2).map((s) => s.trait.name);
  const topTraitsEn = synergies.slice(0, 2).map((s) => s.trait.nameEn || s.trait.name);

  // A Hero Augment comp is named after its hero (a 1–2 cost unit that a 4-cost holder would outrank)
  const heroId = isHeroCompId(clusterId)
    ? metrics.representativeUnits.find((u) => heroCompIdOf(u.champId) === heroCompBaseId(clusterId))?.champId
    : undefined;
  const heroAug = heroId ? augmentById.get(`${heroId}_HeroAugment`) : undefined;
  // An added comp says who it is built around (comp-match-lineups `leads`), while that unit holds a build on the row
  const lead = compLead(clusterId);
  const leadId = heroId ?? metrics.representativeUnits.find((u) => u.champId === lead && u.items.length >= 2)?.champId;
  const carries = [...metrics.representativeUnits]
    .sort((a, b) => {
      if (a.champId === leadId) return -1;
      if (b.champId === leadId) return 1;
      const ca = champById.get(a.champId)?.cost ?? 1;
      const cb = champById.get(b.champId)?.cost ?? 1;
      return b.items.length * 3 + cb - (a.items.length * 3 + ca);
    })
    .slice(0, 2);

  const carryNamesVi = carries.map((u) => champById.get(u.champId)?.name || u.champId);
  const carryNamesEn = carries.map(
    (u) => champById.get(u.champId)?.nameEn || champById.get(u.champId)?.name || u.champId
  );

  const leveled = boards.filter((b) => b.level > 0);
  const share9 = leveled.filter((b) => b.level >= 9).length / Math.max(1, leveled.length);
  // Rolled at the level of the cheapest 3-star's cost (1 → 5, 2 → 6, 3 → 7), the hero's own cost in a Hero Augment
  // comp. Every comp found from boards used to say "Slow Roll 7" (owner 21/12/2026 on Sett / Olaf, 1-cost carries
  // shown as "Cấp 7 → 8": "khùng hả")
  const costOf3Star = (id: string) => champById.get(id)?.cost ?? 99;
  const hero3Star = heroId ? metrics.representativeUnits.find((u) => u.champId === heroId && u.stars === 3) : undefined;
  const rollCost = hero3Star
    ? costOf3Star(hero3Star.champId)
    : Math.min(...metrics.representativeUnits.filter((u) => u.stars === 3).map((u) => costOf3Star(u.champId)));
  const playstyle: PlaystyleTag = SLOW_ROLL_BY_COST[rollCost]
    ?? (share9 >= FAST9_MIN_SHARE ? 'Fast 9' : 'Fast 8');

  const earlyUnits = [...metrics.representativeUnits]
    .sort((a, b) => (champById.get(a.champId)?.cost ?? 3) - (champById.get(b.champId)?.cost ?? 3))
    .slice(0, 4)
    .map((u) => u.champId);

  const compComponents: string[] = [];
  for (const c of carries) {
    for (const iid of c.items) {
      const it = itemById.get(iid);
      if (it?.composition.length === 2) compComponents.push(...it.composition);
    }
  }
  // Only components the comp's own carries build from; no generic fallback (the panel hides an empty list)
  const carouselPriority = compComponents.length >= 2 ? Array.from(new Set(compComponents)).slice(0, 3) : [];

  const bestAugments = observedTopAugments(boards, 3);

  // The unit holding most items is not always the one players build as the carry, and the comp next to it can build that
  // unit as well ("Cổ Phong Xayah Janna" beside a "Cổ Phong Xayah" with the same Janna, 30/12/2026): the second trait
  // then goes in too, for comp-name-tidy to tell the two apart ("Cổ Phong Hitmaker Xayah")
  const realCarry = realCarryId({ units: metrics.representativeUnits, bisDeltas: metrics.bisDeltas });
  const namedTraits = !heroId && realCarry && realCarry !== carries[0]?.champId ? 2 : 1;
  const nameVi =
    topTraitsVi[0] && carryNamesVi[0]
      ? `${topTraitsVi.slice(0, namedTraits).join(' ')} ${carryNamesVi[0]}`
      : carryNamesVi.join(' & ');
  const nameEn =
    topTraitsEn[0] && carryNamesEn[0]
      ? `${topTraitsEn.slice(0, namedTraits).join(' ')} ${carryNamesEn[0]}`
      : carryNamesEn.join(' & ');

  return {
    id: clusterId,
    name: nameVi,
    nameEn,
    subtitle: `${carryNamesVi.join(' & ')} • Phát hiện từ trận xếp hạng`,
    subtitleEn: `${carryNamesEn.join(' & ')} • Found in ranked games`,
    tier: tierFromAvgPlace(shrunkAvgPlace(metrics.avgPlace, metrics.gamesSampled), 4.5),
    playstyle,
    difficulty: playstyle === 'Fast 9' ? 'Khó' : 'Trung bình',
    contested: metrics.pickRate >= 6 ? 'Cao' : metrics.pickRate >= 3 ? 'Trung bình' : 'Thấp',
    avgPlace: metrics.avgPlace,
    top4Rate: metrics.top4Rate,
    winRate: metrics.winRate,
    pickRate: metrics.pickRate,
    units: metrics.representativeUnits,
    earlyUnits,
    carouselPriority,
    bestAugments,
    whenToPlay: [
      // What the boards show: the hero built as the carry, which only its Hero Augment does (hero-augment.ts)
      heroAug
        ? `Cần Lõi Anh Hùng ${heroAug.name}: ${heroAug.desc}`
        : 'Đội hình nổi lên từ các trận xếp hạng.',
      `Khởi đầu thuận lợi với mảnh đồ chuẩn cho ${carryNamesVi[0] || 'chủ lực'}.`,
    ],
    guide: [
      `Giữ máu giai đoạn Stage 2–3 bằng khung ${topTraitsVi[0] || 'tộc hệ'} giá rẻ 2★.`,
      `Đẩy nhịp kinh tế theo hướng ${playstyle} để hoàn thiện ${carryNamesVi.join(' + ')} 2★.`,
    ],
    tags: appendDerivedTags(
      [...topTraitsVi.slice(0, 2), 'Live Meta'],
      computeDerivedTags(boards, MIN_RELIABLE_GAMES)
    ),
    gamesSampled: metrics.gamesSampled,
    placeHist: metrics.placeHist,
    bisDeltas: metrics.bisDeltas,
    itemDeltas: metrics.itemDeltas,
    emblemUse: metrics.emblemUse,
    starRates: metrics.starRates,
    ...(metrics.levelBoards.length > 0 ? { levelBoards: metrics.levelBoards } : {}),
      analysedBoards: metrics.gamesSampled,
    ...observedBoardSignals(boards, patchPair, metrics.representativeUnits),
    updatedAt: updatedIso,
    isLiveClustered: true,
    lowSample: metrics.gamesSampled < MIN_RELIABLE_GAMES,
  };
}

/**
 * Hand-authored archetype with no ranked boards behind it. Only the editorial guide is kept: any
 * placement histogram, star rates or item deltas that came with it were never observed, so they are
 * dropped rather than filled in. The UI reads `gamesSampled: 0` as "show no numbers".
 */
function enrichSeededCompFallback(comp: MetaComp, updatedIso?: string): MetaComp {
  const { nameEn, subtitleEn } = localizeCompEnglishFields(comp);
  const observed = (comp.gamesSampled ?? 0) > 0;
  return {
    ...comp,
    nameEn,
    subtitleEn,
    gamesSampled: comp.gamesSampled ?? 0,
    // Seeded archetype with no ranked boards behind it: flag it so the UI never presents these as observed
    lowSample: comp.lowSample ?? !observed,
    ...(updatedIso ? { updatedAt: updatedIso } : {}),
    isLiveClustered: comp.isLiveClustered ?? false,
  };
}

/* ==================== SAMPLE-SIZE POLICY ==================== */

/** A comp needs this many ranked boards before its numbers are shown as trustworthy */
export const MIN_RELIABLE_GAMES = 20;
/** Tier is ranked on avg placement shrunk toward the lobby mean (4.5) by this many pseudo-games */
const TIER_PRIOR_GAMES = 40;
/** The S / A sample floors (MIN_GAMES_FOR_S / _A) and capTierBySample live in ./tier-sample-floor */
/** Analyse the last N days once they hold enough matches, otherwise the whole set */
const ANALYSIS_WINDOW_DAYS = 7;
const MIN_WINDOW_MATCHES = 300;
/**
 * Boards loaded per rebuild (8 per match → the 2,000 most recent matches). Bounded by Worker memory
 * (128 MB): a parsed board takes ~3.6 KB of heap (measured on VN2 boards, 07/12), so 16k ≈ 57 MB.
 * 48k (~171 MB) only ever worked while servers held fewer games, then failed every rebuild.
 */
const ANALYSIS_BOARD_LIMIT = 16_000;
/** Below this many analysed matches, hand-authored archetypes without live boards are still listed (flagged) */
const MIN_MATCHES_TO_DROP_UNSEEN_ARCHETYPES = 100;

/**
 * Launch-day bridge for a provisional set with owner-approved PBE rates (`pbeStats`): a comp's live
 * rates are blended with its bundled PBE rates, the PBE side worth at most this many games. Early
 * on the tier list stays close to PBE; after a few hundred ranked games it is almost purely live.
 */
const PBE_PRIOR_GAMES = 40;

interface BlendedRates {
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  priorGames: number;
}

function blendWithPbeRates(
  arch: MetaComp,
  live: { avgPlace: number; top4Rate: number; winRate: number },
  n: number
): BlendedRates | null {
  if (!tftData.pbeStats || !(arch.gamesSampled && arch.gamesSampled > 0)) return null;
  const k = Math.min(PBE_PRIOR_GAMES, arch.gamesSampled);
  const mix = (liveV: number, pbeV: number | undefined) =>
    typeof pbeV === 'number' && Number.isFinite(pbeV) ? (liveV * n + pbeV * k) / (n + k) : liveV;
  return {
    avgPlace: round2(mix(live.avgPlace, arch.avgPlace)),
    top4Rate: round1(mix(live.top4Rate, arch.top4Rate)),
    winRate: round1(mix(live.winRate, arch.winRate)),
    priorGames: k,
  };
}

function shrunkAvgPlace(avgPlace: number, games: number): number {
  return (avgPlace * games + 4.5 * TIER_PRIOR_GAMES) / (games + TIER_PRIOR_GAMES);
}

const TIER_SORT_ORDER: Record<TierRank, number> = { 'S+': -1, S: 0, A: 1, B: 2, C: 3, D: 4 };

/** Tier-list order: trusted comps first, then tier, then sample-adjusted average placement */
export function compareCompsForTierList(a: MetaComp, b: MetaComp): number {
  // Owner-picked comps head the list whatever their sample
  const curated = (b.curated ? 1 : 0) - (a.curated ? 1 : 0);
  if (curated !== 0) return curated;
  const low = (a.lowSample ? 1 : 0) - (b.lowSample ? 1 : 0);
  if (low !== 0) return low;
  const tier = (TIER_SORT_ORDER[a.tier] ?? 3) - (TIER_SORT_ORDER[b.tier] ?? 3);
  if (tier !== 0) return tier;
  // A PBE-blended average already carries its prior games, so it is shrunk less
  const weight = (c: MetaComp) => (c.gamesSampled ?? 0) + (c.pbeBlended ? PBE_PRIOR_GAMES : 0);
  return shrunkAvgPlace(a.avgPlace, weight(a)) - shrunkAvgPlace(b.avgPlace, weight(b));
}

interface AnalysisScope {
  scope: MatchScope;
  windowDays: number | null;
}

async function resolveAnalysisScope(
  db: DbAdapter,
  region: StatsRegion,
  bracket: RankBracket = DEFAULT_RANK_BRACKET
): Promise<AnalysisScope> {
  const minRankLevel = BRACKET_MIN_LEVEL[bracket];
  const sinceMs = Date.now() - ANALYSIS_WINDOW_DAYS * 86_400_000;
  const recent = await countRegion(db, region, { setNumber: tftData.setNumber, sinceMs, minRankLevel });
  if (recent.matchesCount >= MIN_WINDOW_MATCHES) {
    return { scope: { setNumber: tftData.setNumber, sinceMs, minRankLevel }, windowDays: ANALYSIS_WINDOW_DAYS };
  }
  return { scope: { setNumber: tftData.setNumber, minRankLevel }, windowDays: null };
}

/**
 * Sample behind the headline numbers, for the sync line / API (`matchesSampled`, `windowDays`). Once the
 * running totals have caught up, the tier list's numbers are the recency-weighted comp_day_stats of the
 * last WEIGHTED_WINDOW_DAYS days, so that is the window and the match count reported. The API said
 * `windowDays: 7` (the board sample's window) while the numbers read 21 days (audit 10/12/2026 P2-3).
 * Before that, the analysed window and its count, as before.
 */
async function headlineSample(
  db: DbAdapter,
  region: StatsRegion,
  { scope, windowDays }: AnalysisScope
): Promise<{ counts: { matchesCount: number; participantsCount: number }; windowDays: number | null; weighted: boolean }> {
  // Same window as the numbers: 3 days, or 7 for a thin server / rank (chooseReadWindow)
  const win = await chooseReadWindow(db, region, tftData.setNumber, scope.minRankLevel ?? 0);
  const weighted = await readAggregateCounts(db, region, {
    setNumber: tftData.setNumber,
    sinceMs: Date.now() - win.maxAgeDays * 86_400_000,
    minRankLevel: scope.minRankLevel,
  });
  if (weighted && weighted.matchesCount > 0) return { counts: weighted, windowDays: win.maxAgeDays, weighted: true };
  return { counts: await countRegion(db, region, scope), windowDays, weighted: false };
}

/** Rebuild every precomputed rank bracket of a region; returns the default bracket's result */
export async function rebuildAllBrackets(
  db: DbAdapter,
  region: StatsRegion = 'VN2'
): Promise<{ comps: MetaComp[]; sync: MetaSyncStatus }> {
  let main: { comps: MetaComp[]; sync: MetaSyncStatus } | null = null;
  for (const bracket of RANK_BRACKETS) {
    const res = await rebuildRegionAnalytics(db, region, bracket);
    if (bracket === DEFAULT_RANK_BRACKET) main = res;
  }
  return main ?? rebuildRegionAnalytics(db, region, DEFAULT_RANK_BRACKET);
}

export async function rebuildRegionAnalytics(
  db: DbAdapter,
  region: StatsRegion = 'VN2',
  bracket: RankBracket = DEFAULT_RANK_BRACKET
): Promise<{ comps: MetaComp[]; sync: MetaSyncStatus }> {
  const analysis = await resolveAnalysisScope(db, region, bracket);
  const { scope } = analysis;
  // One after another, not Promise.all: three heavy reads at once (GLOBAL) tripped D1's per-10-second
  // resource limit ("D1 DB is overloaded") and the whole rebuild threw
  const counts = await countRegion(db, region, scope);
  const totals = await countRegion(db, region, { setNumber: tftData.setNumber, minRankLevel: scope.minRankLevel });
  const boards = await loadAnalysisBoards(db, region, scope);

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (boards.length === 0) {
    const seeded = META_COMPS.map((c) => enrichSeededCompFallback(c)).sort(compareCompsForTierList);
    const sync: MetaSyncStatus = {
      region,
      matchesSampled: 0,
      participantsSampled: 0,
      lastSyncAt: null,
      patchLabel: tftData.patchLabel,
      setNumber: tftData.setNumber,
      isSyncing: false,
      source: 'bootstrap',
    };
    return { comps: seeded, sync };
  }

  const totalBoards = boards.length;
  const byCluster = new Map<string, ParsedBoardRecord[]>();
  for (const b of boards) {
    const arr = byCluster.get(b.clusterId) ?? [];
    arr.push(b);
    byCluster.set(b.clusterId, arr);
  }

  // Newest two patches among the analysed boards (null with one): comps compare themselves across them
  const patchPair = resolvePatchPair(boards);

  const mergedComps: MetaComp[] = [];
  // Hidden comps count as known, so their boards never come back as a "newly discovered" cluster
  const knownIds = new Set<string>(HIDDEN_COMP_IDS);
  const keepUnseenArchetypes = counts.matchesCount < MIN_MATCHES_TO_DROP_UNSEEN_ARCHETYPES;

  // Which comp each cluster ended up in (archetypes keep their id; discovered clusters fold into groups)
  const compOfCluster = new Map<string, string>();
  for (const arch of META_COMPS) {
    knownIds.add(arch.id);
    const clusterBoards = byCluster.get(arch.id) ?? [];
    if (clusterBoards.length > 0) compOfCluster.set(arch.id, arch.id);
    if (clusterBoards.length === 0) {
      // No ranked board matched this archetype: with a real sample that means nobody plays it, so drop it.
      // With a thin sample keep it listed, flagged, so the tier list isn't empty — never with invented numbers.
      // Owner-picked comps (curated) stay listed too: the owner put them there, boards or not
      if (keepUnseenArchetypes || arch.curated) {
        mergedComps.push({ ...enrichSeededCompFallback(arch, nowIso), gamesSampled: 0, lowSample: true, isLiveClustered: false });
      }
      continue;
    }

    const metrics = computeClusterMetricsForBoards(clusterBoards, totalBoards, arch.units, unitsNamedIn(arch));
    const { nameEn, subtitleEn } = localizeCompEnglishFields(arch);
    const n = metrics.gamesSampled;
    const blended = blendWithPbeRates(arch, metrics, n);
    const rates = blended ?? metrics;

    // Observed lineup (items/stars/units from the boards); its item holders name the carries
    const lineupObserved = n >= MIN_RELIABLE_GAMES;
    const carriesLine = lineupObserved ? carrySubtitles(metrics.representativeUnits) : null;
    // The boards decide reroll vs Fast 8/9 once the lineup is observed: the seed's label came from PBE boards
    // (observed-playstyle.ts) and could contradict the units shown (Fast 9 over a 3-star Qiyana/Evelynn/Gragas).
    // An owner-picked comp (curated) keeps its hand-set label.
    const derivedTags = computeDerivedTags(clusterBoards, MIN_RELIABLE_GAMES);
    const style = lineupObserved && !arch.curated
      ? observedPlaystyle(arch, derivedTags, metrics.representativeUnits, (id) => champById.get(id)?.cost)
      : { playstyle: arch.playstyle, difficulty: arch.difficulty, tags: arch.tags };

    mergedComps.push({
      ...arch,
      nameEn,
      subtitleEn: carriesLine?.en ?? subtitleEn,
      ...(carriesLine ? { subtitle: carriesLine.vi, units: metrics.representativeUnits } : {}),
      // Rank on the shrunk average so a lucky handful of games can't top the list; show the raw numbers
      // An owner-picked comp keeps its hand-set tier (S+); the rest are ranked on the shrunk average
      tier: arch.curated
        ? arch.tier
        : capTierBySample(tierFromAvgPlace(blended ? rates.avgPlace : shrunkAvgPlace(metrics.avgPlace, n), 4.5), n),
      contested:
        metrics.pickRate >= 6.5 ? 'Cao' : metrics.pickRate >= 3.0 ? 'Trung bình' : 'Thấp',
      avgPlace: rates.avgPlace,
      top4Rate: rates.top4Rate,
      winRate: rates.winRate,
      pickRate: metrics.pickRate,
      gamesSampled: n,
      placeHist: metrics.placeHist,
      // Observed only: an empty map / list means "not enough boards yet", the UI must not fill it in
      bisDeltas: metrics.bisDeltas,
      itemDeltas: metrics.itemDeltas,
      emblemUse: metrics.emblemUse,
      starRates: metrics.starRates,
      ...(metrics.levelBoards.length > 0 ? { levelBoards: metrics.levelBoards } : {}),
      analysedBoards: metrics.gamesSampled,
      playstyle: style.playstyle,
      difficulty: style.difficulty,
      tags: appendDerivedTags(style.tags, derivedTags),
      ...observedBoardSignals(clusterBoards, patchPair, metrics.representativeUnits),
      updatedAt: nowIso,
      isLiveClustered: true,
      // The PBE prior counts toward trust: a blended comp isn't hidden at the bottom on launch day
      lowSample: n + (blended?.priorGames ?? 0) < MIN_RELIABLE_GAMES,
      ...(blended ? { pbeBlended: true } : {}),
    });
  }

  // Newly discovered live clusters need a real share of the sample, not 3 boards. A new cluster's id is
  // "top trait + main carry", so one lineup splits in two when some games put the items on another unit
  // (same nine units listed twice as "Synthwave Ahri"): clusters with nearly the same typical lineup are
  // folded into the biggest of them (its id stays) before the size check and the build.
  const minDiscovered = Math.max(MIN_RELIABLE_GAMES, Math.round(totalBoards * 0.002));
  const discovered = [...byCluster.entries()]
    .filter(([clusterId]) => !knownIds.has(clusterId))
    .sort((a, b) => b[1].length - a[1].length);
  const discoveredGroups: Array<{ id: string; boards: ParsedBoardRecord[]; lineup: Set<string>; clusters: string[] }> = [];
  for (const [clusterId, clusterBoards] of discovered) {
    // A Hero Augment comp shares its lineup with a trait comp by design (Elise in Ionic Spark): grouped apart below
    if (isHeroCompId(clusterId)) continue;
    const lineup = typicalUnitIds(clusterBoards);
    const home = discoveredGroups.find((g) => lineupOverlap(g.lineup, lineup) >= DISCOVERED_MERGE_OVERLAP);
    if (home) {
      home.boards = home.boards.concat(clusterBoards);
      home.clusters.push(clusterId);
    } else discoveredGroups.push({ id: clusterId, boards: clusterBoards, lineup, clusters: [clusterId] });
  }
  const heroGroups = groupHeroBranches(discovered.filter(([id]) => isHeroCompId(id)));
  // Seeded comps by the lineup they show (observed from their boards): a discovered group that is one of them
  // folds in. Not the seed cluster's typical lineup: that one leans to finished boards (Qiyana on 48% of
  // "Qiyana Graves" boards, Graves on 89%), while the comp is shown and read as the Qiyana lineup.
  const seedLineups = mergedComps
    .filter((c) => !c.curated && (c.gamesSampled ?? 0) >= MIN_RELIABLE_GAMES && compOfCluster.has(c.id))
    .map((c) => ({ id: c.id, lineup: new Set((c.units ?? []).map((u) => u.champId)), presence: presenceVector(c) }));
  // Hero Augment comps are each a small share of boards (MetaTFT: 0.14–0.5%): built from a few sample boards, then
  // listed once the 3-day totals below give them MIN_RELIABLE_GAMES (lowSample until then, like any comp)
  for (const g of heroGroups) {
    if (g.boards.length < HERO_MIN_SAMPLE_BOARDS) continue;
    for (const c of g.clusters) compOfCluster.set(c, g.id);
    const built = buildDiscoveredLiveComp(g.id, g.boards, totalBoards, nowIso, patchPair);
    // older ids of the comp (its other branches, the base id) still open it from a link
    const others = g.clusters.filter((c) => c !== g.id);
    mergedComps.push(others.length > 0 ? { ...built, mergedIds: others } : built);
  }
  for (const g of discoveredGroups) {
    if (g.boards.length < minDiscovered) continue;
    const built = buildDiscoveredLiveComp(g.id, g.boards, totalBoards, nowIso, patchPair);
    // Compared on the lineups both comps show (always a full board), not on the "units on half the boards"
    // sets: Aurora sits right at 50% of the Qiyana Evelynn boards and the fold came and went with the sample
    // …or on how often each unit is played, which the drifting last slots don't move (15/12)
    const seedId = seedOfDiscoveredLineup(
      new Set((built.units ?? []).map((u) => u.champId)),
      seedLineups.filter((s) => !keptApart(s.id, g.id)),
      undefined,
      presenceVector(built)
    );
    if (seedId) {
      for (const c of g.clusters) compOfCluster.set(c, seedId);
      continue;
    }
    for (const c of g.clusters) compOfCluster.set(c, g.id);
    mergedComps.push(built);
  }

  // Contest rate from the 8 boards of each analysed match, and the artifacts each comp carries more than most
  const listed = new Set(mergedComps.map((c) => c.id));
  const listedCompOf = (clusterId: string): string | null => {
    const compId = compOfCluster.get(clusterId);
    return compId && listed.has(compId) ? compId : null;
  };
  const lobby = computeLobbySignals(
    boards.map((b) => ({ matchId: b.matchId, placement: b.placement, compId: listedCompOf(b.clusterId) })),
    MIN_RELIABLE_GAMES
  );
  const artifacts = artifactUseByComp(boards.map((b) => ({ compId: listedCompOf(b.clusterId), units: b.units })));
  for (let i = 0; i < mergedComps.length; i++) {
    const contestStats = lobby.get(mergedComps[i].id);
    const artifactUse = artifacts.get(mergedComps[i].id);
    if (!contestStats && !artifactUse) continue;
    mergedComps[i] = { ...mergedComps[i], ...(contestStats ? { contestStats } : {}), ...(artifactUse ? { artifactUse } : {}) };
  }

  // Headline numbers from every stored match of the set, recency-weighted (comp_day_stats), once the
  // running totals cover at least the boards sampled above. Detail blocks (items, stars, signals) stay
  // on the newest-boards sample. A discovered comp sums every cluster folded into it (compOfCluster): it
  // used to read its home cluster alone (Qiyana Evelynn 4.84 / 43.4% top 4 instead of 5.41 / 31.7%).
  // Balance mid-patches (B/C patches) push older games down too; without the dates (D1 error) the
  // tier list still builds, weighted on age and patch only, and the error is logged
  const balanceDays = await readBalanceMidpatchDays(db).catch((err) => {
    console.warn('[meta] balance mid-patch days unavailable:', err instanceof Error ? err.message : err);
    return [] as number[];
  });
  // 3 days, or 7 (half-life 2) when this server / rank holds fewer than THIN_WINDOW_MATCHES in 3 days
  const readWindow = await chooseReadWindow(db, region, tftData.setNumber, scope.minRankLevel ?? 0, nowMs);
  const weighted = await readWeightedCompStats(
    db,
    region,
    tftData.setNumber,
    scope.minRankLevel ?? 0,
    nowMs,
    (id) => compOfCluster.get(id),
    balanceDays,
    readWindow
  );
  for (let i = 0; i < mergedComps.length; i++) {
    const c = mergedComps[i];
    const w = weighted.get(c.id);
    if (!w || c.pbeBlended || w.games < (c.gamesSampled ?? 0)) continue;
    mergedComps[i] = {
      ...c,
      avgPlace: w.avgPlace,
      top4Rate: w.top4Rate,
      winRate: w.winRate,
      pickRate: w.pickRate,
      placeHist: w.placeHist,
      gamesSampled: w.games,
      lowSample: w.games < MIN_RELIABLE_GAMES,
      contested: w.pickRate >= 6.5 ? 'Cao' : w.pickRate >= 3.0 ? 'Trung bình' : 'Thấp',
      tier: c.curated ? c.tier : capTierBySample(tierFromAvgPlace(shrunkAvgPlace(w.avgPlace, w.effGames), 4.5), w.games),
    };
  }

  // Detail blocks (stars, builds, items, holders, emblems) from every match of the read window (comp_day_details)
  // once those totals hold more boards than the newest-boards sample; a comp still thin on its own server borrows
  // the pooled (GLOBAL) details (owner 13/12/2026: "số liệu website quá nhỏ"). Lineup, levels, positions stay
  // on the sample. A failed read keeps the sample's blocks. Blocks always carry the emblemUse key, so either
  // spread below replaces the sample's emblems (DetailBlocks.emblemUse).
  type DetailMap = Awaited<ReturnType<typeof readCompDetailTotals>>;
  const groupOfCluster = (id: string) => compOfCluster.get(id);
  const details: DetailMap = await readCompDetailTotals(
    db, region, tftData.setNumber, scope.minRankLevel ?? 0, readWindow.maxAgeDays, groupOfCluster, nowMs
  ).catch((err) => {
    console.warn('[meta] detail totals unavailable:', err instanceof Error ? err.message : err);
    return new Map() as DetailMap;
  });
  // The pooled blocks come from the GLOBAL tier list of this bracket, already built from the same totals
  // (global-detail-pool.ts): one D1 row, where re-summing the GLOBAL totals here read 2.5–3M (14/12/2026)
  let pool: Map<string, DetailBlocks> | null = null;
  const loadPool = async (): Promise<Map<string, DetailBlocks>> => {
    try {
      const rows = await getRegionMetaClusters(db, 'GLOBAL', bracket);
      const fresh = rows.filter((r) => nowMs - Number(r.updated_at) < GLOBAL_POOL_MAX_AGE_MS);
      return globalDetailPool(fresh.map((r) => JSON.parse(r.payload_json) as MetaComp));
    } catch (err) {
      console.warn('[meta] GLOBAL detail pool unavailable:', err instanceof Error ? err.message : err);
      return new Map();
    }
  };
  const clustersOfComp = new Map<string, string[]>();
  for (const [cluster, compId] of compOfCluster) clustersOfComp.set(compId, [...(clustersOfComp.get(compId) ?? []), cluster]);
  for (let i = 0; i < mergedComps.length; i++) {
    const c = mergedComps[i];
    if (c.pbeBlended) continue;
    const t = details.get(c.id);
    const own = t?.boards ?? 0;
    if (region !== 'GLOBAL' && own < DETAIL_MIN_BOARDS) {
      pool ??= await loadPool();
      const g = pooledDetailFor(pool, c.id, clustersOfComp.get(c.id) ?? []);
      if (g && g.analysedBoards > own && g.analysedBoards > (c.analysedBoards ?? 0)) {
        mergedComps[i] = { ...c, ...g, detailScope: 'GLOBAL' as const };
        continue;
      }
    }
    if (!t || t.boards <= (c.analysedBoards ?? 0)) continue;
    mergedComps[i] = { ...c, ...detailBlocksFromTotals(t) };
  }

  // Last step on the lineup, after the detail blocks: a unit on half the finished boards is on the main board
  for (let i = 0; i < mergedComps.length; i++) mergedComps[i] = carriesAtTwoStars(alignLineupWithPresence(mergedComps[i]));

  // Clusters behind each comp, stored so a free rank pick can re-read the same totals (applyRankSetHeadline)
  const clustersOf = new Map<string, string[]>();
  for (const [cluster, compId] of compOfCluster) clustersOf.set(compId, [...(clustersOf.get(compId) ?? []), cluster]);
  for (let i = 0; i < mergedComps.length; i++) {
    const ids = clustersOf.get(mergedComps[i].id);
    if (ids && !(ids.length === 1 && ids[0] === mergedComps[i].id)) mergedComps[i] = { ...mergedComps[i], clusterIds: ids.sort() };
  }

  // Different comps that ended up with the same name get the champion that sets each apart
  mergedComps.splice(0, mergedComps.length, ...disambiguateCompNames(mergedComps));
  mergedComps.sort(compareCompsForTierList);

  const clusterDbRows: MetaClusterRow[] = mergedComps.map((c) => ({
    region,
    cluster_id: c.id,
    tier_filter: bracket,
    payload_json: JSON.stringify(c),
    games_sampled: c.gamesSampled ?? 0,
    avg_place: c.avgPlace,
    updated_at: nowMs,
  }));
  await replaceRegionMetaClusters(db, region, bracket, clusterDbRows);

  // Precompute & store unconditional entity_stats for all 4 types
  const entityTypes: StatsEntityType[] = ['units', 'items', 'traits', 'augments'];
  for (const et of entityTypes) {
    const statRows = computeEntityStatsFromBoards(boards, et);
    const dbRows: EntityStatDbRow[] = statRows.map((r) => ({
      region,
      entity_type: et,
      entity_id: r.id,
      payload_json: JSON.stringify(r),
      games: r.games,
      avg_place: r.avgPlace,
      updated_at: nowMs,
    }));
    await replaceRegionEntityStats(db, region, bracket, et, dbRows);
  }

  // Item stats per champion, augments by stage and per-patch averages come from the same boards.
  // Every item, build or augment stage needs the same boards a comp does before it is stored.
  await rebuildInsights(db, region, bracket, boards, MIN_RELIABLE_GAMES, nowMs);

  if (bracket === DEFAULT_RANK_BRACKET) {
    await upsertSyncStateRow(db, {
      region,
      last_sync_at: nowIso,
      matches_count: counts.matchesCount,
      participants_count: counts.participantsCount,
      is_syncing: 0,
      last_error: null,
    });
  }
  // Refresh the stored counts page views read (getMetaSyncStatus) while the numbers just changed
  await computeMetaSyncStatus(db, region, bracket).catch(() => undefined);

  // The headline numbers came from the weighted totals when there were any: say so in the window / count.
  // Everything is stored by now (and the stored sync line came from computeMetaSyncStatus above): a failed
  // count here only labels this return value, it must not mark the finished rebuild as failed.
  const sampled = { counts, windowDays: analysis.windowDays, weighted: false };
  const headline = weighted.size > 0 ? await headlineSample(db, region, analysis).catch(() => sampled) : sampled;
  const sync: MetaSyncStatus = {
    region,
    matchesSampled: headline.counts.matchesCount,
    participantsSampled: headline.counts.participantsCount,
    lastSyncAt: nowIso,
    patchLabel: tftData.patchLabel,
    setNumber: tftData.setNumber,
    isSyncing: false,
    source: 'live-sqlite',
    matchesTotal: totals.matchesCount,
    windowDays: headline.windowDays,
    weightedWindow: headline.weighted,
    lastError: null,
  };

  return { comps: mergedComps, sync };
}

/** Highest RANK_LEVEL among this season's roster tiers; Iron (only "all ranks") while none is known yet. */
function seasonTopRankLevel(tiers: readonly string[]): number {
  const levels = tiers.map((t) => RANK_LEVEL[t] ?? 0).filter((l) => l > 0);
  return levels.length > 0 ? Math.max(...levels) : RANK_LEVEL.IRON;
}

/** Counts behind the sync line, stored at rebuild: page views read this row instead of counting tables */
interface StoredSyncCounts {
  status: MetaSyncStatus;
  latestPatch: string | null;
}
const SYNC_COUNTS_MAX_AGE_MS = 6 * 3_600_000;
const syncCountsKey = (region: StatsRegion, bracket: RankBracket) => `sync-counts:${region}:${bracket}`;

/**
 * Sync status for the page header / API. The heavy counts (matches, roster size, season tiers) used to
 * run on every page view — ~2 billion D1 rows read a day. They are now computed when the region is
 * rebuilt (computeMetaSyncStatus) and read back from one api_snapshots row; only the cheap sync_state
 * row (last sync time, errors) is read live. Falls back to counting when no fresh copy exists.
 */
export async function getMetaSyncStatus(
  db: DbAdapter,
  region: StatsRegion = 'VN2',
  bracket: RankBracket = DEFAULT_RANK_BRACKET
): Promise<MetaSyncStatus> {
  // Strict read: a failed read must not fall into the full recount below (that recount is what an
  // overloaded D1 can least afford) nor be mistaken for "no data yet"
  const [stored, stateRow] = await Promise.all([
    readApiSnapshotStrict<StoredSyncCounts>(db, syncCountsKey(region, bracket)),
    getSyncStateRow(db, region),
  ]);
  if (!stored || Date.now() - stored.updatedAt > SYNC_COUNTS_MAX_AGE_MS) {
    return computeMetaSyncStatus(db, region, bracket);
  }
  adoptObservedPatch(stored.body.latestPatch);
  return {
    ...stored.body.status,
    patchLabel: tftData.patchLabel,
    lastSyncAt: stateRow?.last_sync_at || stored.body.status.lastSyncAt,
    isSyncing: Boolean(stateRow?.is_syncing),
    lastError: stateRow?.last_error || null,
  };
}

/** Full count of a region's sync status (expensive); stores the result for getMetaSyncStatus */
export async function computeMetaSyncStatus(
  db: DbAdapter,
  region: StatsRegion = 'VN2',
  bracket: RankBracket = DEFAULT_RANK_BRACKET
): Promise<MetaSyncStatus> {
  const analysis = await resolveAnalysisScope(db, region, bracket);
  const { scope } = analysis;
  const [stateRow, headline, totals, ladderPlayers, latestPatch, seasonTiers] = await Promise.all([
    getSyncStateRow(db, region),
    headlineSample(db, region, analysis),
    countRegion(db, region, { setNumber: tftData.setNumber, minRankLevel: scope.minRankLevel }),
    countCrawlPlayers(db, region),
    getLatestPatch(db, region, tftData.setNumber).catch(() => null),
    listSeasonRosterTiers(db, region, tftData.setNumber).catch(() => [] as string[]),
  ]);
  // A newer patch in the crawled games replaces the dataset's label (titles follow the live game)
  adoptObservedPatch(latestPatch);

  const { counts, windowDays, weighted: weightedWindow } = headline;
  const hasData = counts.matchesCount > 0;
  const status: MetaSyncStatus = {
    region,
    matchesSampled: counts.matchesCount,
    participantsSampled: counts.participantsCount,
    lastSyncAt: stateRow?.last_sync_at || null,
    patchLabel: tftData.patchLabel,
    setNumber: tftData.setNumber,
    isSyncing: Boolean(stateRow?.is_syncing),
    source: hasData ? 'live-sqlite' : 'bootstrap',
    matchesTotal: totals.matchesCount,
    windowDays,
    weightedWindow,
    ladderPlayers,
    lastError: stateRow?.last_error || null,
    topRankLevel: seasonTopRankLevel(seasonTiers),
  };
  await writeApiSnapshot(db, syncCountsKey(region, bracket), { status, latestPatch: latestPatch ?? null } satisfies StoredSyncCounts);
  return status;
}

/**
 * Tier list of a server/rank. Today's S+ picks (daily job: our numbers + public tier-list consensus,
 * src/lib/consensus) are laid over the stored tiers here, at read time, so a new pick shows without a rebuild.
 * Same for variant merging and the rare-comp S/A floor (src/lib/consensus/archetype-merge.ts).
 *
 * With `served` (the Worker's requests) the finished list comes from its stored row while nothing behind it changed,
 * see served-comps.ts; without it (cron, scripts, dev server) it is computed on every call.
 */
export async function getClusteredMetaComps(
  db: DbAdapter,
  options?: CompsQuery
): Promise<{ comps: MetaComp[]; sync: MetaSyncStatus }> {
  const query = resolveCompsQuery(options);
  const served = await loadServedComps(db, query, options?.served);
  if (served) return { comps: served.comps ?? (JSON.parse(served.compsJson) as MetaComp[]), sync: served.sync };
  return computeClusteredMetaComps(db, query);
}

/** The same list as JSON text, for a response that only passes it on: a stored list is neither parsed nor rebuilt. */
export async function getServedCompsJson(db: DbAdapter, options?: CompsQuery): Promise<{ compsJson: string; sync: MetaSyncStatus }> {
  const query = resolveCompsQuery(options);
  const served = await loadServedComps(db, query, options?.served);
  if (served) return { compsJson: served.compsJson, sync: served.sync };
  const { comps, sync } = await computeClusteredMetaComps(db, query);
  return { compsJson: JSON.stringify(comps), sync };
}

interface CompsQuery {
  region?: StatsRegion;
  tier?: string;
  lang?: 'vi' | 'en';
  ranks?: string | null;
  served?: ServedOption;
}
interface ResolvedCompsQuery {
  region: StatsRegion;
  bracket: RankBracket;
  /** A free rank pick that is no bracket */
  customLevels: number[] | null;
}

function resolveCompsQuery(options?: CompsQuery): ResolvedCompsQuery {
  // A free rank pick (`ranks=4,7`): the bracket of its lowest tier, then its own headline numbers and tiers
  const rankSet = parseRankSet(options?.ranks);
  return {
    region: options?.region || 'VN2',
    bracket: parseRankBracket(rankSet ? bracketForFloor(rankSet[0]) : options?.tier),
    customLevels: rankSet && !isBracketSet(rankSet) ? rankSet : null,
  };
}

/**
 * The finished list from its stored row, or computed and stored when the row's stamp is not today's. Null when it has
 * to be computed as usual: a free rank pick, a list borrowed from GLOBAL or the seeds, or stamps that did not read.
 * `comps` only when it was computed here.
 */
async function loadServedComps(
  db: DbAdapter,
  query: ResolvedCompsQuery,
  served: ServedOption | undefined
): Promise<{ compsJson: string; comps?: MetaComp[]; sync: MetaSyncStatus } | null> {
  if (!served || query.customLevels) return null;
  const { region, bracket } = query;
  // Before any of the data. The sync status also settles the patch label, which the stamp holds
  const [inputs, sync] = await Promise.all([
    readServedInputs(db, region, bracket).catch(() => null),
    getMetaSyncStatus(db, region, bracket),
  ]);
  if (!inputs?.built || sync.matchesSampled <= 0) return null;
  const stamp = servedStamp(inputs, served.codeVersion, tftData.patchLabel, Date.now());
  const stored = openServed(inputs.body, stamp);
  if (stored !== null) return { compsJson: stored, sync };

  let storable = true;
  const { comps, sync: computedSync } = await computeClusteredMetaComps(db, query, { sync, onFallback: () => (storable = false) });
  const compsJson = JSON.stringify(comps);
  if (storable) served.waitUntil(writeServed(db, region, bracket, compsJson, stamp));
  return { compsJson, comps, sync: computedSync };
}

/**
 * @param fresh for a list that will be stored: the sync status already read, every input straight from D1 rather than
 *   from this isolate's memory, and `onFallback` called when one did not read and its usual fallback was used
 */
async function computeClusteredMetaComps(
  db: DbAdapter,
  { region, bracket, customLevels }: ResolvedCompsQuery,
  fresh?: { sync: MetaSyncStatus; onFallback(): void }
): Promise<{ comps: MetaComp[]; sync: MetaSyncStatus }> {
  const orFallback = <T,>(read: Promise<T>, fallback: () => Promise<T>) =>
    read.catch(() => {
      fresh?.onFallback();
      return fallback();
    });
  const [loaded, overlay] = await Promise.all([
    loadClusteredMetaComps(db, { region, tier: bracket }, fresh?.sync),
    fresh ? orFallback(readSplusOverlay(db, { fresh: true }), () => readSplusOverlay(db)) : readSplusOverlay(db),
  ]);
  const res = customLevels ? await applyRankSetHeadline(db, region, loaded, customLevels) : loaded;
  let comps = finishTierListReadPass(res.comps, overlay);
  // Up / down arrows vs yesterday: snapshots exist for each server's default bracket only
  if (!customLevels && bracket === DEFAULT_RANK_BRACKET) {
    const finished = comps;
    const usual = () => applyTierMoves(db, region, finished);
    comps = await (fresh ? orFallback(applyFreshTierMoves(db, region, finished), usual) : usual());
  }
  // Hand-kept augment picks, laid over at read time: a new pick shows without a rebuild (src/lib/augment-comps.ts)
  return { ...res, comps: comps.map((c) => ({ ...c, bestAugments: withAugmentPicks(c) })) };
}

/**
 * Knobs of the read-time pass below. Production uses the defaults (the constants in archetype-merge.ts /
 * rare-comp.ts); `npm run audit:merge-vs-metatft` replays stored tier lists with other values and scores
 * each against MetaTFT's clusters before a constant is changed.
 */
export interface TierListReadRules {
  /** mergeArchetypeVariants: largest placement gap between variants of one archetype with the same carry (production: none) */
  variantPlaceGap?: number;
  /** mergeSameLineupComps: largest placement gap on the same-core path (same carry and item holders; production: none) */
  corePlaceGap?: number;
  /** mergeSameLineupComps: presence cosine from which two rows with the same carry are one comp (1.01 = off) */
  samePresence?: number;
  /** capRareTopTiers / fillSecondTier: % of boards a comp needs to hold S / A */
  rareMinPick?: number;
}

/**
 * The read-time steps that turn a stored tier list into the one served (pure: no DB, no clock), so the audit
 * script and tests run exactly what getClusteredMetaComps serves. Variants of one archetype become one row;
 * then the rare-comp S/A floor, today's S+ picks, the sample floors, enough S under the S+ picks, the list
 * order and the guide hexes.
 */
export function finishTierListReadPass(
  input: MetaComp[],
  overlay: { archetypes: ArchetypeFrame[]; picks: string[] },
  rules: TierListReadRules = {}
): MetaComp[] {
  const rankTier = (avg: number, games: number) => tierFromAvgPlace(shrunkAvgPlace(avg, games), 4.5);
  // Rows showing the same units are one comp (MetaTFT counts by units, not by who holds the items)
  const merged = mergeSameLineupComps(
    mergeArchetypeVariants(input, overlay.archetypes, rankTier, rules.variantPlaceGap),
    rankTier,
    undefined,
    rules.corePlaceGap,
    rules.samePresence
  );
  // A name that carried a second champion only to tell variants apart gets the plain name back
  // (and so does a stored row named after a champion its real board does not field: stale-seed-identity.ts)
  const comps = merged === input && !input.some((c) => !c.curated && namesAbsentUnit(c)) ? input : disambiguateCompNames(merged);
  // Letters come from our own numbers only: no nudge toward the other sites' tiers (owner 14/12/2026: the list
  // sorted by avg place showed A above S+ and B above S because the nudge moved letters off the numbers)
  const nudged = capRareTopTiers(comps, rules.rareMinPick);
  // S+ is picked once a day on the GLOBAL numbers: every list keeps a pick only if its own numbers pass too
  const picks = bracketSplusPicks(nudged, overlay.picks);
  // The S ≥ 100 / A ≥ 40 games floors over the finished tiers (weighting, merging and the site nudge set
  // tiers without them). fillTopTier only lifts comps with ≥ 100 games, so the floors still hold after it.
  // fillSecondTier then refills A from the best B comps when lifting to S emptied it (19.2 launch, 16/12/2026)
  const filled = fillSecondTier(fillTopTier(capTiersBySample(applySplusPicks(nudged, picks)), tierPlacement), tierPlacement, rules.rareMinPick)
    .slice()
    .sort(compareCompsForTierList);
  // Hex positions from the matching TFT Academy guide (Riot's match data has none: reference-board.ts)
  // A full build or none on every unit, whatever path built the lineup (observed-lineup fullBuildsOnly):
  // a 1–2 item partial read as the comp's build (Ionic Spark Jazz Jinx's swappable Smeech, 21/12/2026)
  return applyReferenceBoards(filled, overlay.archetypes).map((c) => {
    const units = fullBuildsOnly(c.units);
    return units === c.units ? c : { ...c, units };
  });
}

/**
 * A stored tier-list payload the way the list serves it: English fields, the owner's current definition of a
 * curated comp, and the main board aligned with who players field (lineup-presence-align.ts), also on payloads
 * stored before that pass. Undefined for a comp the owner has since hidden.
 */
export function prepareStoredComp(parsed: MetaComp): MetaComp | undefined {
  if (HIDDEN_COMP_IDS.has(parsed.id)) return undefined; // stored before the owner hid it
  const { nameEn, subtitleEn } = localizeCompEnglishFields(parsed);
  const alignedRaw = carriesAtTwoStars(alignLineupWithPresence(withCuratedDefinition({ ...parsed, nameEn, subtitleEn })));
  // Olaf's Hero Augment marksman in the back row, also on payloads stored before ranged-hero-positioning.ts
  const heroBack = keepRangedHeroesBack(alignedRaw.units, isDamageItem);
  const aligned = heroBack.every((u, i) => u === alignedRaw.units[i]) ? alignedRaw : { ...alignedRaw, units: keepLoneUnitsApart(heroBack) };
  // Payloads built before level-boards' own-lineup rule can list another comp's lineup under a level
  const levelBoards = dropForeignLevelLineups(aligned.levelBoards, aligned.units);
  return levelBoards === aligned.levelBoards ? aligned : { ...aligned, levelBoards };
}

/**
 * Headline numbers + tier of every comp for an exact set of rank levels (a free pick, not "<tier> and above"),
 * on the comp list of the set's lowest bracket. Same recency-weighted totals and tier cut as a rebuild
 * (readWeightedCompStats → tierFromAvgPlace(shrunk) capped by sample); detail blocks stay the bracket's.
 * A comp with no games in those ranks is marked lowSample (the list hides it). The read-time steps after
 * this (merging, site nudges, S+, sample floors) run on these numbers as usual.
 */
async function applyRankSetHeadline(
  db: DbAdapter,
  region: StatsRegion,
  res: { comps: MetaComp[]; sync: MetaSyncStatus },
  levels: readonly number[]
): Promise<{ comps: MetaComp[]; sync: MetaSyncStatus }> {
  const nowMs = Date.now();
  const balanceDays = await readBalanceMidpatchDays(db).catch(() => [] as number[]);
  const compOf = new Map<string, string>();
  for (const c of res.comps) for (const id of c.clusterIds ?? [c.id]) compOf.set(id, c.id);
  const win = await chooseReadWindow(db, region, tftData.setNumber, levels, nowMs);
  const weighted = await readWeightedCompStats(db, region, tftData.setNumber, levels, nowMs, (id) => compOf.get(id), balanceDays, win);
  if (weighted.size === 0) return res; // nothing folded yet: keep the bracket's numbers
  const comps = res.comps
    .map((c) => {
      if (c.pbeBlended) return c;
      const w = weighted.get(c.id);
      if (!w) return { ...c, gamesSampled: 0, lowSample: true };
      return {
        ...c,
        avgPlace: w.avgPlace,
        top4Rate: w.top4Rate,
        winRate: w.winRate,
        pickRate: w.pickRate,
        placeHist: w.placeHist,
        gamesSampled: w.games,
        lowSample: w.games < MIN_RELIABLE_GAMES,
        contested: w.pickRate >= 6.5 ? 'Cao' : w.pickRate >= 3.0 ? 'Trung bình' : 'Thấp',
        tier: c.curated ? c.tier : capTierBySample(tierFromAvgPlace(shrunkAvgPlace(w.avgPlace, w.effGames), 4.5), w.games),
      } as MetaComp;
    })
    .sort(compareCompsForTierList);
  const counts = await readAggregateCounts(db, region, {
    setNumber: tftData.setNumber,
    sinceMs: nowMs - win.maxAgeDays * 86_400_000,
    rankLevels: levels,
  }).catch(() => null);
  const sync = counts
    ? { ...res.sync, matchesSampled: counts.matchesCount, participantsSampled: counts.participantsCount }
    : res.sync;
  return { comps, sync };
}

/** The placement a comp's tier is cut on: its sample-shrunk average (no other-site blend since 14/12/2026) */
function tierPlacement(c: MetaComp): number {
  if (!(c.gamesSampled && c.gamesSampled > 0)) return Number.POSITIVE_INFINITY;
  return shrunkAvgPlace(c.avgPlace, c.gamesSampled);
}

async function loadClusteredMetaComps(
  db: DbAdapter,
  options?: { region?: StatsRegion; tier?: string; lang?: 'vi' | 'en' },
  /** Already read by the caller */
  knownSync?: MetaSyncStatus
): Promise<{ comps: MetaComp[]; sync: MetaSyncStatus }> {
  const region = options?.region || 'VN2';
  const bracket = parseRankBracket(options?.tier);
  const [storedRows, sync] = await Promise.all([
    getRegionMetaClusters(db, region, bracket),
    knownSync ?? getMetaSyncStatus(db, region, bracket),
  ]);

  if (storedRows.length > 0 && sync.matchesSampled > 0) {
    const comps: MetaComp[] = [];
    for (const r of storedRows) {
      try {
        const prepared = prepareStoredComp(JSON.parse(r.payload_json) as MetaComp);
        if (prepared) comps.push(prepared);
      } catch {
        // skip corrupted
      }
    }
    if (comps.length > 0) {
      // meta_clusters is read back by avg_place; restore the tier-list order rebuild produced
      return { comps: comps.sort(compareCompsForTierList), sync };
    }
  }

  if (sync.matchesSampled > 0) {
    return rebuildRegionAnalytics(db, region, bracket);
  }

  // Nothing in this server/rank yet: show the pooled view (same rank, then all ranks) rather than
  // the hand-authored seed numbers below
  if (region !== 'GLOBAL') {
    return loadClusteredMetaComps(db, { ...options, region: 'GLOBAL' });
  }
  if (bracket !== DEFAULT_RANK_BRACKET) {
    return loadClusteredMetaComps(db, { ...options, region: 'GLOBAL', tier: DEFAULT_RANK_BRACKET });
  }

  return {
    // Seeds carry no numbers: list them in the editorial tier order
    comps: META_COMPS.map((c) => enrichSeededCompFallback(c)).sort(compareCompsForTierList),
    sync,
  };
}

export function computeEntityStatsFromBoards(
  allBoards: ParsedBoardRecord[],
  entityType: StatsEntityType,
  options?: { withUnit?: string; withTrait?: string; withItem?: string }
): EntityStatRow[] {
  const rawWithUnit = options?.withUnit?.trim() || '';
  const rawWithTrait = options?.withTrait?.trim() || '';
  const rawWithItem = options?.withItem?.trim() || '';
  const filterUnitId = rawWithUnit ? resolveMatchUnitId(rawWithUnit) : '';
  const filterTraitId = rawWithTrait
    ? traitByName.get(rawWithTrait)?.apiName || resolveMatchTraitId(rawWithTrait)
    : '';
  const filterItemId = rawWithItem ? resolveCanonicalItemId(resolveMatchItemId(rawWithItem)) : '';

  const filteredBoards = allBoards.filter((b) => {
    if (filterUnitId) {
      const hasUnit = b.units.some((u) => !u.isSummon && u.champId === filterUnitId);
      if (!hasUnit) return false;
    }
    if (filterTraitId) {
      const hasTrait = b.traits.some(
        (t) => t.style > 0 && resolveMatchTraitId(t.apiName) === filterTraitId
      );
      if (!hasTrait) return false;
    }
    if (filterItemId) {
      const hasItem = b.units.some(
        (u) => !u.isSummon && u.items.some((raw) => resolveCanonicalItemId(raw) === filterItemId)
      );
      if (!hasItem) return false;
    }
    return true;
  });

  // No boards, no stats: the bundled seed values were never observed, so none are shown
  if (filteredBoards.length === 0) return [];

  const totalSampleBoards = filteredBoards.length;
  // Units / augments: the lobby mean (4.5), or the filtered boards' mean. Items and traits: the mean of
  // their own rows (set after counting, below): a board that lasts longer finishes more items and turns
  // on more traits, so against 4.5 every one of them looked good (VN2: 39/39 items under 4.5, 36/39 "clearly
  // better", the "only what helps" filter kept 37/39; audit 10/12/2026 P2-4).
  let baselineAvg =
    filterUnitId || filterTraitId || filterItemId
      ? round2(
          filteredBoards.reduce((acc, b) => acc + b.placement, 0) /
            Math.max(1, filteredBoards.length)
        )
      : 4.5;

  interface EntityAcc {
    places: number[];
    pairings: Map<string, number[]>;
  }

  const accMap = new Map<string, EntityAcc>();

  const recordHit = (entityId: string, placement: number, pairIds: string[]) => {
    let acc = accMap.get(entityId);
    if (!acc) {
      acc = { places: [], pairings: new Map() };
      accMap.set(entityId, acc);
    }
    acc.places.push(placement);
    for (const pid of pairIds) {
      if (!pid || pid === entityId) continue;
      const pArr = acc.pairings.get(pid) ?? [];
      pArr.push(placement);
      acc.pairings.set(pid, pArr);
    }
  };

  for (const b of filteredBoards) {
    const coreUnits = b.units.filter((u) => !u.isSummon && champById.has(u.champId));
    const uniqueBoardChamps = Array.from(new Set(coreUnits.map((u) => u.champId)));

    if (entityType === 'units') {
      const seenUnit = new Set<string>();
      for (const u of coreUnits) {
        if (seenUnit.has(u.champId)) continue;
        seenUnit.add(u.champId);
        const equippedCraftables = u.items
          .map((id) => resolveCanonicalItemId(id))
          .filter((id) => {
            const it = itemById.get(id);
            return Boolean(it && it.category !== 'component');
          });
        recordHit(u.champId, b.placement, Array.from(new Set(equippedCraftables)));
      }
    } else if (entityType === 'items') {
      const seenItemOnBoard = new Map<string, Set<string>>();
      for (const u of coreUnits) {
        for (const rawIt of u.items) {
          const cid = resolveCanonicalItemId(rawIt);
          const itemDef = itemById.get(cid);
          if (!itemDef || itemDef.category === 'component') continue;
          const holders = seenItemOnBoard.get(cid) ?? new Set<string>();
          holders.add(u.champId);
          seenItemOnBoard.set(cid, holders);
        }
      }
      for (const [itemId, holders] of seenItemOnBoard.entries()) {
        recordHit(itemId, b.placement, Array.from(holders));
      }
    } else if (entityType === 'traits') {
      const seenTrait = new Set<string>();
      for (const t of b.traits) {
        if (t.style <= 0) continue;
        const tid = resolveMatchTraitId(t.apiName);
        if (!traitById.has(tid) || seenTrait.has(tid)) continue;
        seenTrait.add(tid);
        const traitDef = traitById.get(tid)!;
        const matchingChamps = uniqueBoardChamps.filter((cid) =>
          champById.get(cid)?.traits.includes(traitDef.name)
        );
        recordHit(tid, b.placement, matchingChamps.length > 0 ? matchingChamps : uniqueBoardChamps);
      }
    } else if (entityType === 'augments') {
      // Riot's match API does not report augments (b.augments is usually empty), so this stays empty
      // until real augment picks show up. Never infer them from the comp or a hash.
      for (const augId of b.augments) {
        if (!augmentById.has(augId)) continue;
        recordHit(augId, b.placement, uniqueBoardChamps);
      }
    }
  }

  if (entityType === 'items' || entityType === 'traits') {
    let hits = 0;
    let placeSum = 0;
    for (const acc of accMap.values()) {
      hits += acc.places.length;
      for (const p of acc.places) placeSum += p;
    }
    if (hits > 0) baselineAvg = round2(placeSum / hits);
  }

  const scoredRows: Array<{ row: EntityStatRow; shrunkAvg: number }> = [];
  for (const [id, acc] of accMap.entries()) {
    const games = acc.places.length;
    if (games === 0) continue;

    const rawAvg = acc.places.reduce((a, b) => a + b, 0) / games;
    const k = 10;
    const shrunkAvg = (rawAvg * games + baselineAvg * k) / (games + k);
    const displayPrior = games < 5 ? 3 : 0;
    const avgPlace = round2(
      (rawAvg * games + baselineAvg * displayPrior) / (games + displayPrior)
    );
    const placeDelta = round2(avgPlace - baselineAvg);
    const top4Rate = round1((acc.places.filter((p) => p <= 4).length / games) * 100);
    const winRate = round1((acc.places.filter((p) => p === 1).length / games) * 100);
    const pickRate = round1((games / Math.max(1, totalSampleBoards)) * 100);
    const placeHist = computePlaceHist(acc.places);

    const observedPairings = Array.from(acc.pairings.entries())
      .filter(([pid]) => {
        if (entityType === 'units') {
          const canon = resolveCanonicalItemId(pid);
          const it = itemById.get(canon);
          return Boolean(it && it.category !== 'component');
        }
        const ch = champById.get(pid);
        return Boolean(ch && !ch.isSummon);
      })
      // "Best combination": 239/399 pairs had under 5 games (median 3) and were shrunk by only 2 games
      .filter(([, pPlaces]) => pPlaces.length >= PAIR_MIN_GAMES)
      .map(([pid, pPlaces]) => {
        const pGames = pPlaces.length;
        const pAvg = pPlaces.reduce((a, b) => a + b, 0) / pGames;
        const shrunkPairAvg = (pAvg * pGames + avgPlace * PAIR_PRIOR_GAMES) / (pGames + PAIR_PRIOR_GAMES);
        return {
          id: entityType === 'units' ? resolveCanonicalItemId(pid) : pid,
          games: pGames,
          avgPlace: round2(shrunkPairAvg),
          delta: round2(shrunkPairAvg - avgPlace),
        };
      })
      .filter((p) => p.delta <= 0.02)
      .sort((a, b) => a.delta - b.delta || b.games - a.games);

    // Observed pairings only: those that placed better first, then near-neutral ones to fill the row
    const topPairings = observedPairings.filter((p) => p.delta <= 0).slice(0, 3);
    for (const nearNeutral of observedPairings) {
      if (topPairings.length >= 3) break;
      if (!topPairings.some((p) => p.id === nearNeutral.id)) topPairings.push(nearNeutral);
    }
    topPairings.sort((a, b) => a.delta - b.delta || b.games - a.games);

    let cost: number | undefined;
    let category: string | undefined;
    if (entityType === 'units') {
      const ch = champById.get(id);
      cost = ch?.cost;
      category = ch?.role;
    } else if (entityType === 'items') {
      category = itemById.get(id)?.category;
    } else if (entityType === 'augments') {
      const aug = augmentById.get(id);
      cost = aug?.tierLevel;
      category = aug?.category || 'Giao tranh';
    }

    scoredRows.push({
      shrunkAvg,
      row: {
        id,
        entityType,
        tier: tierFromAvgPlace(shrunkAvg, baselineAvg),
        games,
        avgPlace,
        placeDelta,
        top4Rate,
        winRate,
        pickRate,
        placeHist,
        topPairings: topPairings.slice(0, 3),
        ...(cost !== undefined ? { cost } : {}),
        ...(category !== undefined ? { category } : {}),
      },
    });
  }

  scoredRows.sort((a, b) => a.shrunkAvg - b.shrunkAvg || b.row.games - a.row.games);
  return scoredRows.map((x) => x.row);
}

export async function computeEntityStats(
  db: DbAdapter,
  params: {
    type: StatsEntityType;
    region?: StatsRegion;
    withUnit?: string;
    withTrait?: string;
    /** Only boards where a unit holds this item (apiName) */
    withItem?: string;
    /** Rank bracket (URL `tier` value); defaults to Master+ */
    tier?: string;
  }
): Promise<{ rows: EntityStatRow[]; sync: MetaSyncStatus }> {
  const region = params.region || 'VN2';
  const bracket = parseRankBracket(params.tier);
  const withUnit = params.withUnit?.trim() || '';
  const withTrait = params.withTrait?.trim() || '';
  const withItem = params.withItem?.trim() || '';

  // Unfiltered views are precomputed by rebuildRegionAnalytics after every sync — read them instead of re-parsing boards
  if (!withUnit && !withTrait && !withItem) {
    const [stored, sync] = await Promise.all([
      getRegionEntityStats(db, region, bracket, params.type),
      getMetaSyncStatus(db, region, bracket),
    ]);
    if (stored.length > 0 && sync.matchesSampled > 0) {
      const rows: EntityStatRow[] = [];
      for (const r of stored) {
        try {
          rows.push(JSON.parse(r.payload_json) as EntityStatRow);
        } catch {
          // skip corrupted row
        }
      }
      if (rows.length > 0) return { rows, sync };
    }
    // The rebuild stores all four types from the same boards. When it stored others for this view,
    // an empty type is the answer (augments: Riot's match data carries none), not a missing
    // precompute: re-parsing every board would take ~2.5 s only to find nothing again.
    if (stored.length === 0 && sync.matchesSampled > 0 && (await hasRegionEntityStats(db, region, bracket))) {
      return { rows: [], sync };
    }
  }

  const { scope } = await resolveAnalysisScope(db, region, bracket);
  const [boards, sync] = await Promise.all([
    loadAnalysisBoards(db, region, scope),
    getMetaSyncStatus(db, region, bracket),
  ]);

  if (boards.length === 0) return { rows: [], sync };

  const rows = computeEntityStatsFromBoards(boards, params.type, { withUnit, withTrait, withItem });
  return { rows, sync };
}

/* ==================== FULL-LADDER CRAWLER (ALL RANKS) ==================== */

/** Re-read the Challenger/Grandmaster/Master ladders this often */
const LADDER_REFRESH_MS = 6 * 3_600_000;
/** Master can hold thousands of players; keep the highest-LP slice so rotation stays fresh */
const MASTER_ROSTER_CAP = 1_000;
/** Sub-Master ladders are sampled page by page (tiers × divisions × first N pages), cursor persisted */
const LOWER_TIERS = ['DIAMOND', 'EMERALD', 'PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'IRON'] as const;
const DIVISIONS = ['I', 'II', 'III', 'IV'] as const;
const PAGES_PER_DIVISION = 2;
const LADDER_STEPS = LOWER_TIERS.length * DIVISIONS.length * PAGES_PER_DIVISION;
const LADDER_PAGES_PER_CALL = 2;
/** Lower-ladder paging cadence per server */
const LOWER_LADDER_EVERY_MS = 55 * 60_000;
/** Sub-Master players not re-seen by paging for this long may have changed rank */
const LOWER_ROSTER_MAX_AGE_MS = 3 * 86_400_000;
/** First crawl of a player looks back this far; later crawls only ask for games since the last one */
const FIRST_CRAWL_LOOKBACK_SEC = 3 * 86_400;
const MATCH_IDS_PER_PLAYER = 30;
/** Queue entries (pending or skipped) older than this are forgotten */
const CRAWL_QUEUE_MAX_AGE_MS = 7 * 86_400_000;

/**
 * Share of player picks per rank group. Roughly even so every "<tier>+" bracket fills up; high elo is
 * slightly over-weighted because its ladders are small and the top brackets need their own sample.
 */
const CRAWL_GROUPS: ReadonlyArray<{ tiers: readonly string[]; weight: number }> = [
  { tiers: ['CHALLENGER', 'GRANDMASTER'], weight: 0.12 },
  { tiers: ['MASTER'], weight: 0.12 },
  { tiers: ['DIAMOND'], weight: 0.15 },
  { tiers: ['EMERALD'], weight: 0.15 },
  { tiers: ['PLATINUM'], weight: 0.14 },
  { tiers: ['GOLD'], weight: 0.13 },
  { tiers: ['SILVER', 'BRONZE', 'IRON'], weight: 0.19 },
];

function pickCrawlGroup(exclude: Set<number>): number | null {
  const open = CRAWL_GROUPS.map((g, i) => ({ ...g, i })).filter((g) => !exclude.has(g.i));
  if (open.length === 0) return null;
  const total = open.reduce((acc, g) => acc + g.weight, 0);
  let roll = Math.random() * total;
  for (const g of open) {
    roll -= g.weight;
    if (roll <= 0) return g.i;
  }
  return open[open.length - 1].i;
}

/** Errors that make further requests this tick pointless: rate limited, or the key is expired / invalid */
function crawlStopReason(err: unknown): string | null {
  if (err instanceof RiotApiRateLimitError) return 'Riot API rate limit — crawl paused until next tick';
  if (err instanceof RiotApiHttpError) {
    if (err.status === 401 || err.status === 403) {
      return `Riot API key rejected (HTTP ${err.status}) — development keys expire every 24h`;
    }
    if (err.status === 429) return 'Riot API rate limit — crawl paused until next tick';
  }
  return null;
}

async function refreshHighEloRoster(
  db: DbAdapter,
  riotClient: RiotApiClient,
  region: RegionCode,
  maxRequests: number
): Promise<{ requests: number; stop: string | null }> {
  const players: Array<{ puuid: string; tier: string; lp: number }> = [];
  let requests = 0;
  let stop: string | null = null;
  let challengerOk = false;
  for (const tier of ['challenger', 'grandmaster', 'master'] as const) {
    if (requests >= maxRequests) break;
    requests += 1;
    try {
      const league = await riotClient.getLeagueByTier(region, tier);
      const entries = (Array.isArray(league.entries) ? league.entries : [])
        .filter((e): e is typeof e & { puuid: string } => Boolean(e.puuid))
        .sort((x, y) => y.leaguePoints - x.leaguePoints);
      const kept = tier === 'master' ? entries.slice(0, MASTER_ROSTER_CAP) : entries;
      for (const e of kept) {
        players.push({ puuid: e.puuid, tier: tier.toUpperCase(), lp: Number(e.leaguePoints) || 0 });
      }
      if (tier === 'challenger') challengerOk = true;
    } catch (err) {
      stop = crawlStopReason(err);
      if (stop) break;
    }
  }
  // Only replace the roster when the top ladder actually loaded, otherwise a hiccup would wipe it
  if (challengerOk && players.length > 0) {
    await replaceHighEloCrawlPlayers(db, region, players, Date.now());
  }
  return { requests, stop };
}

/** Advance the persisted cursor over sub-Master ladder pages, adding the players found */
async function pageLowerLadder(
  db: DbAdapter,
  riotClient: RiotApiClient,
  region: RegionCode,
  maxRequests: number
): Promise<{ requests: number; stop: string | null }> {
  let step = (await getLadderCursor(db, region)) % LADDER_STEPS;
  let requests = 0;
  let stop: string | null = null;
  while (requests < maxRequests && !stop) {
    // Tier varies fastest, so every lower tier gets players within the first few calls
    const tier = LOWER_TIERS[step % LOWER_TIERS.length];
    const division = DIVISIONS[Math.floor(step / LOWER_TIERS.length) % DIVISIONS.length];
    const page = Math.floor(step / (LOWER_TIERS.length * DIVISIONS.length)) + 1;
    requests += 1;
    let entries: Array<{ puuid?: string; tier?: string; leaguePoints?: number }> = [];
    try {
      entries = await riotClient.getLeagueEntriesPage(region, tier, division, page);
    } catch (err) {
      stop = crawlStopReason(err);
      if (stop) break;
    }
    const players = (Array.isArray(entries) ? entries : [])
      .filter((e): e is typeof e & { puuid: string } => Boolean(e.puuid))
      .map((e) => ({ puuid: e.puuid, tier: String(e.tier || tier).toUpperCase(), lp: Number(e.leaguePoints) || 0 }));
    await upsertCrawlPlayers(db, region, players, Date.now());
    step += 1;
    if (step >= LADDER_STEPS) {
      step = 0;
      await pruneStaleCrawlPlayers(db, region, Date.now() - LOWER_ROSTER_MAX_AGE_MS);
    }
  }
  await setLadderCursor(db, region, step, Date.now());
  return { requests, stop };
}

/**
 * Crawl ranked matches across every rank within a fixed request budget.
 *
 * Each call: refresh the Master+ roster when stale and page a little further through the lower
 * ladders → drain the persistent match-ID queue (newest first) → when the queue is empty, ask the
 * least-recently-crawled players of a weighted-random rank group for their games since the last crawl.
 * Every queued match is tagged with its finder's rank level, which drives the per-rank brackets.
 * Only Ranked TFT games of the current set are stored. `fetchBudget` caps Riot requests (Workers
 * subrequest limits); IDs found but not fetched stay queued for the next call.
 */
export async function syncRegionMatches(
  db: DbAdapter,
  riotClient: RiotApiClient,
  region: RegionCode = 'VN2',
  fetchBudget = 16,
  /** Rebuild the region's tier list after adding matches (the cron rebuilds on its own schedule) */
  options: { rebuild?: boolean } = {}
): Promise<{ addedMatches: number; sync: MetaSyncStatus }> {
  const budget = Math.max(1, Math.min(5_000, Math.floor(fetchBudget)));
  const setScope = { setNumber: tftData.setNumber };
  const prevCounts = await countRegion(db, region, setScope);

  if (!riotClient.hasValidKey) {
    const sync = await getMetaSyncStatus(db, region);
    return { addedMatches: 0, sync };
  }

  await upsertSyncStateRow(db, {
    region,
    last_sync_at: null,
    matches_count: prevCounts.matchesCount,
    participants_count: prevCounts.participantsCount,
    is_syncing: 1,
    last_error: null,
  });

  const tickStart = Date.now();
  let used = 0;
  let addedMatches = 0;
  let stop: string | null = null;

  try {
    const roster = await getHighEloRosterInfo(db, region);
    if (roster.players === 0 || tickStart - roster.refreshedAt > LADDER_REFRESH_MS) {
      const res = await refreshHighEloRoster(db, riotClient, region, Math.min(3, budget));
      used += res.requests;
      stop = res.stop;
    }
    // Small budgets go to matches first; ladder paging only takes a slice when there is room, at most
    // hourly per server (each page re-stamps ~200 players: paging on every 10-min tick of every server
    // would be ~700k D1 rows written a day). A full pass still finishes in ~28 h, inside the 3-day age-out.
    const ladder = await getLadderCursorState(db, region);
    if (!stop && budget - used >= 8 && tickStart - ladder.updatedAt >= LOWER_LADDER_EVERY_MS) {
      const res = await pageLowerLadder(db, riotClient, region, LADDER_PAGES_PER_CALL);
      used += res.requests;
      stop = res.stop;
    }

    // Before the live set's ranked launch every queued or listed game is an old-set game we'd skip:
    // keep paging the ladders (that roster seeds launch day) but spend nothing on matches.
    const rankedOpen = tickStart >= LIVE_SET_RANKED_START_MS;
    // IDs queued before launch can only be old-set games; drop them so launch-day budget goes to new ones
    if (rankedOpen && LIVE_SET_RANKED_START_MS > 0) {
      await skipQueuedMatchesBefore(db, region, LIVE_SET_RANKED_START_MS);
    }
    const rankedStartSec = Math.floor(LIVE_SET_RANKED_START_MS / 1000);

    const seasonLadderStart = (await getSeasonLadderStarts(db, tftData.setNumber)).get(region) ?? null;
    const exhaustedGroups = new Set<number>();
    while (rankedOpen && !stop && used < budget) {
      const pending = await takePendingMatchIds(db, region, Math.min(25, budget - used));

      if (pending.length === 0) {
        const groupIdx = pickCrawlGroup(exhaustedGroups);
        if (groupIdx === null) break;
        const players = await pickCrawlPlayers(db, region, CRAWL_GROUPS[groupIdx].tiers, Math.min(5, budget - used));
        // Group empty, or every player in it was already visited during this call
        if (players.length === 0 || players[0].last_crawled_at >= tickStart) {
          exhaustedGroups.add(groupIdx);
          continue;
        }
        for (const pl of players) {
          if (stop || used >= budget) break;
          used += 1;
          // Never ask for games older than the live set's ranked launch (they'd all be skipped)
          const sinceSec = Math.max(
            rankedStartSec,
            pl.last_crawled_at > 0
              ? Math.floor(pl.last_crawled_at / 1000) - 3_600
              : Math.floor(tickStart / 1000) - FIRST_CRAWL_LOOKBACK_SEC
          );
          try {
            const ids = await riotClient.getMatchIdsByPuuid(region, pl.puuid, MATCH_IDS_PER_PLAYER, sinceSec);
            // A tier recorded before this server's season ladder started is last season's (the reset
            // ladder hasn't re-listed the player yet): their games still count, but only for all ranks
            const seasonTier = seasonLadderStart != null && pl.updated_at >= seasonLadderStart;
            await enqueueMatchIds(db, region, ids, seasonTier ? RANK_LEVEL[pl.tier] ?? 1 : 1, Date.now());
            await markCrawlPlayerCrawled(db, region, pl.puuid, Date.now());
          } catch (err) {
            stop = crawlStopReason(err);
            // Unknown failure for this player: move on so one bad account can't block the rotation
            if (!stop) await markCrawlPlayerCrawled(db, region, pl.puuid, Date.now());
          }
        }
        continue;
      }

      for (const { matchId, rankLevel } of pending) {
        if (stop || used >= budget) break;
        used += 1;
        try {
          const { match } = await riotClient.getMatchById(region, matchId);
          const qId = Number(match?.info?.queue_id ?? match?.info?.queueId ?? 0);
          const setNum = Number(match?.info?.tft_set_number ?? 0);
          // Newer sets are stored too: on launch day the new set's games pile up before the deploy
          // that makes it live, so its tier list has data from the first hour. Analytics stay
          // scoped to the live set (MatchScope.setNumber), so the extra rows never mix in.
          const wanted = qId === RANKED_TFT_QUEUE_ID && setNum >= tftData.setNumber;
          const ingested = wanted ? await ingestRiotMatch(db, match, region, rankLevel) : false;
          await resolveQueuedMatch(db, matchId, ingested ? 'ingested' : 'skipped');
          if (ingested) addedMatches += 1;
        } catch (err) {
          stop = crawlStopReason(err);
          // 404 / malformed payloads: skip for good. Rate-limit / auth: leave queued for next call.
          if (!stop) await resolveQueuedMatch(db, matchId, 'skipped');
        }
      }
    }

    await pruneCrawlQueue(db, region, Date.now(), CRAWL_QUEUE_MAX_AGE_MS);
    if (addedMatches > 0 && options.rebuild !== false) await rebuildAllBrackets(db, region);
    const afterCounts = await countRegion(db, region, setScope);
    await upsertSyncStateRow(db, {
      region,
      last_sync_at: new Date().toISOString(),
      matches_count: afterCounts.matchesCount,
      participants_count: afterCounts.participantsCount,
      is_syncing: 0,
      last_error: stop,
    });
    const sync = await getMetaSyncStatus(db, region);
    return { addedMatches, sync };
  } catch (err) {
    const afterCounts = await countRegion(db, region, setScope);
    await upsertSyncStateRow(db, {
      region,
      last_sync_at: new Date().toISOString(),
      matches_count: afterCounts.matchesCount,
      participants_count: afterCounts.participantsCount,
      is_syncing: 0,
      last_error: err instanceof Error ? err.message.slice(0, 200) : 'Sync failed',
    });
    const sync = await getMetaSyncStatus(db, region);
    return { addedMatches, sync };
  }
}

/* ==================== LIVE 6-REGION PLAYER PROFILE & LEADERBOARD SERVICE ==================== */

const TIER_VI_LABELS: Record<string, string> = {
  CHALLENGER: 'Thách Đấu',
  GRANDMASTER: 'Đại Cao Thủ',
  MASTER: 'Cao Thủ',
  DIAMOND: 'Kim Cương',
  EMERALD: 'Lục Bảo',
  PLATINUM: 'Bạch Kim',
  GOLD: 'Vàng',
  SILVER: 'Bạc',
  BRONZE: 'Đồng',
  IRON: 'Sắt',
};

const TIER_EN_LABELS: Record<string, string> = {
  CHALLENGER: 'Challenger',
  GRANDMASTER: 'Grandmaster',
  MASTER: 'Master',
  DIAMOND: 'Diamond',
  EMERALD: 'Emerald',
  PLATINUM: 'Platinum',
  GOLD: 'Gold',
  SILVER: 'Silver',
  BRONZE: 'Bronze',
  IRON: 'Iron',
};


export function formatTimeAgo(epochMs?: number, lang: 'vi' | 'en' = 'vi'): string {
  if (!epochMs) return lang === 'en' ? 'Just now' : 'Gần đây';
  const diffMin = Math.max(1, Math.floor((Date.now() - epochMs) / 60_000));
  if (diffMin < 60) return lang === 'en' ? `${diffMin}m ago` : `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'en' ? `${diffHr}h ago` : `${diffHr} giờ trước`;
  const diffDays = Math.floor(diffHr / 24);
  return lang === 'en' ? `${diffDays}d ago` : `${diffDays} ngày trước`;
}

export function localizeTimeAgoString(rawTimeAgo: string, lang: 'vi' | 'en' = 'vi'): string {
  const s = String(rawTimeAgo || '').trim();
  if (!s) return lang === 'en' ? 'Just now' : 'Gần đây';
  if (lang === 'en') {
    const minMatch = s.match(/^(\d+)\s*phút\s*trước$/i);
    if (minMatch) return `${minMatch[1]}m ago`;
    const hrMatch = s.match(/^(\d+)\s*giờ\s*trước$/i);
    if (hrMatch) return `${hrMatch[1]}h ago`;
    const dayMatch = s.match(/^(\d+)\s*ngày\s*trước$/i);
    if (dayMatch) return `${dayMatch[1]}d ago`;
    const wkMatch = s.match(/^(\d+)\s*tuần\s*trước$/i);
    if (wkMatch) return `${wkMatch[1]}w ago`;
    if (/^(gần đây|vừa xong)$/i.test(s)) return 'Just now';
    return s;
  }
  const mEn = s.match(/^(\d+)m\s*ago$/i);
  if (mEn) return `${mEn[1]} phút trước`;
  const hEn = s.match(/^(\d+)h\s*ago$/i);
  if (hEn) return `${hEn[1]} giờ trước`;
  const dEn = s.match(/^(\d+)d\s*ago$/i);
  if (dEn) return `${dEn[1]} ngày trước`;
  if (/^just now$/i.test(s)) return 'Gần đây';
  return s;
}

export function localizeTierName(tierNameOrKey: string, lang: 'vi' | 'en' = 'vi'): string {
  const raw = String(tierNameOrKey || '').trim();
  if (!raw) return lang === 'en' ? 'Unranked' : 'Chưa xếp hạng';
  const upper = raw.toUpperCase();
  const divMatch = raw.match(/\b(IV|III|II|I)\b/);
  const divSuffix = divMatch ? ` ${divMatch[1]}` : '';

  if (lang === 'en') {
    if (upper.includes('CHALLENGER') || upper.includes('THÁCH ĐẤU')) return 'Challenger';
    if (upper.includes('GRANDMASTER') || upper.includes('ĐẠI CAO THỦ')) return 'Grandmaster';
    if (upper.includes('MASTER') || upper.includes('CAO THỦ')) return 'Master';
    if (upper.includes('DIAMOND') || upper.includes('KIM CƯƠNG')) return `Diamond${divSuffix}`;
    if (upper.includes('EMERALD') || upper.includes('LỤC BẢO')) return `Emerald${divSuffix}`;
    if (upper.includes('PLATINUM') || upper.includes('BẠCH KIM')) return `Platinum${divSuffix}`;
    if (upper.includes('GOLD') || upper.includes('VÀNG')) return `Gold${divSuffix}`;
    if (upper.includes('SILVER') || upper.includes('BẠC')) return `Silver${divSuffix}`;
    if (upper.includes('BRONZE') || upper.includes('ĐỒNG')) return `Bronze${divSuffix}`;
    if (upper.includes('IRON') || upper.includes('SẮT')) return `Iron${divSuffix}`;
    if (upper.includes('CHƯA XẾP HẠNG') || upper.includes('PROVISIONAL') || upper.includes('UNRANKED')) {
      return 'Unranked';
    }
    return raw;
  }

  if (TIER_VI_LABELS[upper]) return TIER_VI_LABELS[upper];
  return raw;
}

export function localizeQueueType(queueType: string, lang: 'vi' | 'en' = 'vi'): string {
  const s = String(queueType || '').trim();
  if (lang === 'en') {
    if (/xếp hạng|ranked/i.test(s)) return 'Ranked';
    if (/cặp đôi|double up/i.test(s)) return 'Double Up';
    if (/siêu tốc|hyper/i.test(s)) return 'Hyper Roll';
    if (/thường|normal/i.test(s)) return 'Normal';
    return s || 'Ranked';
  }
  if (/^ranked$/i.test(s)) return 'Xếp hạng';
  if (/^normal$/i.test(s)) return 'Thường';
  return s || 'Xếp hạng';
}

const VI_COMP_PHRASE_MAP: Array<[string, string]> = [
  ['Đội hình Tự Do', 'Flex Board'],
  ['Flex Mùa 18', 'Set 18 Flex'], // legacy stored names
  [`Flex Mùa ${tftData.setNumber}`, `Set ${tftData.setNumber} Flex`],
  ['Ấn Đại Ngàn', 'Elderwood Emblem'],
  ['Ấn Hủy Diệt', 'Ruination Emblem'],
  ['Ấn Huyết Nguyệt', 'Blood Moon Emblem'],
  ['Thế Thần Ngũ Hoàng', 'Avatar Five-Cost Cap'],
  ['Săn Thưởng', 'Cashout'],
  ['Bá Chủ', 'Apex'],
  ['Liên Xạ', 'Rapidfire'],
  ['Hạng Nặng', 'Heavyweight'],
  ['Cóc & Sói', 'Gromp & Wolf'],
  ['Lục Bảo', 'Emerald'],
  ['Kim Cương', 'Prismatic'],
  ['Bạch Kim', 'Platinum'],
  ['Độc Nhất', 'Unique'],
  ['Hoàng Kim', 'Gold'],
  ['Tự Do', 'Flex'],
  ['Đội hình', 'Comp'],
  ['Mùa 18', 'Set 18'],
  [`Mùa ${tftData.setNumber}`, `Set ${tftData.setNumber}`],
  ['Cấp ', 'Lv '],
  ['Ấn', 'Emblem'],
];

let cachedTraitTranslations: Array<[string, string]> | null = null;
function getTraitTranslationPairs(): Array<[string, string]> {
  if (cachedTraitTranslations) return cachedTraitTranslations;
  const pairs: Array<[string, string]> = [];
  for (const t of tftData.traits) {
    if (t.name && t.nameEn && t.name !== t.nameEn) {
      pairs.push([t.name, t.nameEn]);
    }
  }
  for (const c of tftData.champions) {
    if (c.name && c.nameEn && c.name !== c.nameEn) {
      pairs.push([c.name, c.nameEn]);
    }
  }
  pairs.sort((a, b) => b[0].length - a[0].length);
  cachedTraitTranslations = pairs;
  return pairs;
}

export function localizeCompTitle(
  compName: string,
  units?: BoardUnit[],
  lang: 'vi' | 'en' = 'vi'
): string {
  const trimmed = String(compName || '').trim();
  if (lang !== 'en') {
    if (!trimmed && units && units.length > 0) return inferCompTitleFromUnits(units, 'vi');
    return trimmed || 'Đội hình Tự Do';
  }

  const matched = META_COMPS.find(
    (c) => c.name === trimmed || c.id === trimmed || (c.nameEn && c.nameEn === trimmed)
  );
  if (matched) {
    return localizeCompEnglishFields(matched).nameEn;
  }

  if (!trimmed) {
    return units && units.length > 0 ? inferCompTitleFromUnits(units, 'en') : `Set ${tftData.setNumber} Flex`;
  }

  let translated = trimmed;
  for (const [viPhrase, enPhrase] of VI_COMP_PHRASE_MAP) {
    if (translated.includes(viPhrase)) {
      translated = translated.split(viPhrase).join(enPhrase);
    }
  }
  for (const [viName, enName] of getTraitTranslationPairs()) {
    if (translated.includes(viName)) {
      translated = translated.split(viName).join(enName);
    }
  }

  // Deduplicate adjacent identical words (e.g., "Elderwood Elderwood Emblem" -> "Elderwood Emblem")
  translated = translated.replace(/\b(\w+(?:\s+\w+)?)\s+\1\b/gi, '$1').replace(/\s{2,}/g, ' ').trim();

  if (/[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(translated)) {
    if (units && units.length > 0) {
      return inferCompTitleFromUnits(units, 'en');
    }
  }
  return translated || `Set ${tftData.setNumber} Flex`;
}

export function normalizeDisplayBoardUnits(
  rawUnits?: Array<{ character_id?: string; champId?: string; tier?: number; stars?: number; itemNames?: string[]; items?: string[]; row?: number; col?: number; luxElement?: string }>
): BoardUnit[] {
  const out: BoardUnit[] = [];
  let fCol = 1;
  let bCol = 6;

  for (const u of rawUnits || []) {
    const rawId = u.character_id || u.champId || '';
    if (!rawId) continue;
    const resolved = lookupMatchUnit(rawId);
    const cid = resolved.canonicalId;
    const range = resolved.champion?.stats.range ?? 1;
    const row = typeof u.row === 'number' ? u.row : range >= 3 ? 3 : 0;
    const col =
      typeof u.col === 'number'
        ? u.col
        : range >= 3
          ? Math.max(0, bCol--)
          : Math.min(6, fCol++);
    const rawItems = Array.isArray(u.itemNames)
      ? u.itemNames
      : Array.isArray(u.items)
        ? u.items
        : [];
    const canonicalItems = rawItems
      .map((it) => resolveCanonicalItemId(resolveMatchItemId(it)))
      .filter(Boolean)
      .slice(0, 3);
    const starsVal = u.stars ?? u.tier ?? 1;
    out.push({
      champId: cid,
      row,
      col,
      stars: (starsVal === 3 ? 3 : starsVal === 2 ? 2 : 1) as 1 | 2 | 3,
      items: canonicalItems,
      ...(resolved.luxElement || u.luxElement
        ? { luxElement: resolved.luxElement || u.luxElement }
        : {}),
    });
  }
  return out;
}

export function inferCompTitleFromUnits(units: BoardUnit[], lang: 'vi' | 'en' = 'vi'): string {
  const unitSet = new Set(units.map((u) => u.champId));
  let best: { comp: MetaComp | null; score: number } = { comp: null, score: 0 };
  for (const c of META_COMPS) {
    let overlap = 0;
    for (const u of c.units) {
      if (unitSet.has(u.champId)) overlap += 1;
    }
    if (overlap > best.score) best = { comp: c, score: overlap };
  }
  if (best.comp && best.score >= 3) {
    return lang === 'en' ? localizeCompEnglishFields(best.comp).nameEn : best.comp.name;
  }

  const traitCounts = new Map<string, number>();
  let carryVi = '';
  let carryEn = '';
  let maxWeight = -1;
  for (const u of units) {
    const ch = champById.get(u.champId);
    if (!ch || ch.isSummon) continue;
    for (const t of ch.traits) traitCounts.set(t, (traitCounts.get(t) ?? 0) + 1);
    const w = ch.cost * 2 + u.items.length * 3;
    if (w > maxWeight) {
      maxWeight = w;
      carryVi = ch.name;
      carryEn = ch.nameEn || ch.name;
    }
  }
  const topTraitVi = Array.from(traitCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  if (lang === 'en') {
    const topTraitEn =
      (topTraitVi ? traitByName.get(topTraitVi)?.nameEn || topTraitVi : '') || 'Flex';
    return carryEn ? `${topTraitEn} ${carryEn}` : `${topTraitEn} Board`;
  }
  const resolvedTraitVi = topTraitVi || 'Tự Do';
  return carryVi ? `${resolvedTraitVi} ${carryVi}` : `Đội hình ${resolvedTraitVi}`;
}

export function inferCompNameFromUnits(units: BoardUnit[], lang: 'vi' | 'en' = 'vi'): string {
  return inferCompTitleFromUnits(units, lang);
}

export function normalizePlayerProfileItems(profile: PlayerProfile): PlayerProfile {
  return {
    ...profile,
    matches: (profile.matches || []).map((m) => ({
      ...m,
      units: normalizeDisplayBoardUnits(m.units),
      ...(m.lobby
        ? {
            lobby: m.lobby.map((lp) => ({
              ...lp,
              units: normalizeDisplayBoardUnits(lp.units),
            })),
          }
        : {}),
    })),
  };
}

export function localizePlayerProfile(
  profile: PlayerProfile,
  lang: 'vi' | 'en' = 'vi'
): PlayerProfile {
  const normalized = normalizePlayerProfileItems(profile);
  return {
    ...normalized,
    tierName: localizeTierName(normalized.tierName || normalized.tierKey || '', lang),
    matches: (normalized.matches || []).map((m) => ({
      ...m,
      timeAgo: localizeTimeAgoString(m.timeAgo, lang),
      queueType: localizeQueueType(m.queueType, lang),
      compName: localizeCompTitle(m.compName, m.units, lang),
      ...(m.lobby
        ? {
            lobby: m.lobby.map((lp) => ({
              ...lp,
              riotId:
                lang === 'en'
                  ? lp.riotId.replace(/^Kỳ thủ Hạng #(\d+)$/i, 'Player #$1')
                  : lp.riotId,
            })),
          }
        : {}),
    })),
  };
}

/** Rank entry as the profile needs it (Riot league entry, or a stored ladder snapshot). */
interface ProfileRankEntry {
  tier?: string;
  rank?: string;
  leaguePoints?: number;
  wins?: number;
  losses?: number;
}

/** Builds the profile shown on a player page from that player's match payloads (newest first). */
function buildPlayerProfileFromMatches(args: {
  region: RegionCode;
  puuid: string;
  resolvedId: string;
  rankedEntry?: ProfileRankEntry;
  profileIconId?: number;
  matchDtos: Array<{ mid: string; dto: RiotMatchDto }>;
}): PlayerProfile {
  const { region, puuid, resolvedId, rankedEntry, profileIconId, matchDtos } = args;
  const queueMap = new Map((tftData.queues || []).map((q) => [q.id, q.name]));
  const tacMap = new Map((tftData.tacticians || []).map((t) => [t.id, t.icon]));

  const matches: MatchParticipant[] = [];
  const placements: number[] = [];

  for (const { mid, dto } of matchDtos) {
    const info = dto.info;
    const me = info?.participants?.find((p) => p.puuid === puuid);
    if (!info || !me) continue;

    placements.push(me.placement);
    const sortedLobby = [...(info.participants || [])].sort(
      (a, b) => (a.placement || 8) - (b.placement || 8)
    );

    let meUnits: BoardUnit[] = [];
    const lobby: LobbyParticipant[] = sortedLobby.map((p, idx) => {
      const pUnits = normalizeDisplayBoardUnits(p.units);
      const isMe = p.puuid === puuid;
      if (isMe) meUnits = pUnits;

      const pGn = typeof p.riotIdGameName === 'string' ? p.riotIdGameName.trim() : '';
      const pTl =
        typeof p.riotIdTagline === 'string'
          ? p.riotIdTagline.trim()
          : typeof p.riotIdTagLine === 'string'
            ? p.riotIdTagLine.trim()
            : '';
      const pPlace = p.placement || idx + 1;
      const pRiotId = isMe
        ? resolvedId
        : pGn && pTl
          ? `${pGn}#${pTl}`
          : `Kỳ thủ Hạng #${pPlace}`;

      return {
        placement: pPlace,
        riotId: pRiotId,
        ...(p.puuid ? { puuid: p.puuid } : {}),
        level: p.level || 8,
        goldLeft: p.gold_left || 0,
        damageDealt: p.total_damage_to_players || 0,
        augments: Array.isArray(p.augments) ? p.augments : [],
        units: pUnits,
        ...(isMe ? { isMe: true } : {}),
        ...(p.last_round ? { lastRound: p.last_round } : {}),
      };
    });

    if (meUnits.length === 0) {
      meUnits = normalizeDisplayBoardUnits(me.units);
    }

    const durSec = Math.round(info.game_length || 1800);
    const durMin = Math.floor(durSec / 60);
    const durRem = String(durSec % 60).padStart(2, '0');
    const qId = Number(info.queue_id ?? info.queueId ?? 1100);
    const tacId = me.companion?.item_ID ? String(me.companion.item_ID) : '';

    matches.push({
      matchId: mid,
      placement: me.placement,
      level: me.level || 8,
      timeAgo: formatTimeAgo(info.game_datetime, 'vi'),
      duration: `${durMin}:${durRem}`,
      queueType: queueMap.get(qId) || (qId === 1160 ? 'Double Up' : 'Xếp hạng'),
      queueId: qId,
      ...(typeof info.tft_set_number === 'number' && info.tft_set_number > 0 ? { setNumber: info.tft_set_number } : {}),
      tacticianIcon: tacMap.get(tacId),
      compName: inferCompTitleFromUnits(meUnits, 'vi'),
      augments: Array.isArray(me.augments) ? me.augments : [],
      units: meUnits,
      damageDealt: me.total_damage_to_players || 0,
      goldLeft: me.gold_left || 0,
      ...(me.last_round ? { lastRound: me.last_round } : {}),
      lobby,
    });
  }

  const tierKey = rankedEntry?.tier
    ? rankedEntry.tier.charAt(0).toUpperCase() + rankedEntry.tier.slice(1).toLowerCase()
    : 'Provisional';
  const tierVi = rankedEntry?.tier
    ? `${TIER_VI_LABELS[rankedEntry.tier] || TIER_EN_LABELS[rankedEntry.tier] || rankedEntry.tier}${
        ['CHALLENGER', 'GRANDMASTER', 'MASTER'].includes(rankedEntry.tier)
          ? ''
          : ` ${rankedEntry.rank || ''}`
      }`.trim()
    : 'Chưa xếp hạng';

  const lp = rankedEntry?.leaguePoints ?? 0;
  const wins = rankedEntry?.wins ?? 0;
  const losses = rankedEntry?.losses ?? 0;
  const totalGames = wins + losses || matches.length;
  const avgPlace =
    placements.length > 0
      ? round2(placements.reduce((a, b) => a + b, 0) / placements.length)
      : 4.5;
  const top4Rate =
    placements.length > 0
      ? round1((placements.filter((p) => p <= 4).length / placements.length) * 100)
      : 50;
  const winRate =
    placements.length > 0
      ? round1((placements.filter((p) => p === 1).length / placements.length) * 100)
      : 12.5;

  const profile: PlayerProfile = {
    riotId: resolvedId,
    puuid,
    profileIconUrl: profileIconId
      ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/${profileIconId}.jpg`
      : undefined,
    region,
    tierName: tierVi,
    tierKey,
    lp,
    gamesPlayed: totalGames,
    avgPlace,
    top4Rate,
    winRate,
    recentPlacements: placements,
    matches,
    source: 'live',
  };
  return profile;
}

export async function lookupOrFetchPlayerProfile(
  db: DbAdapter,
  riotClient: RiotApiClient,
  region: RegionCode,
  gameName: string,
  tagLine: string,
  lang: 'vi' | 'en' = 'vi',
  /** Off on the second pass, after the server was already switched to the player's own */
  detectRegion = true
): Promise<{ mode: 'live' | 'demo'; profile?: PlayerProfile }> {
  const riotIdLower = `${gameName.toLowerCase()}#${tagLine.toLowerCase()}`;
  const cached = await getCachedPlayerRow(db, region, riotIdLower);
  const now = Date.now();

  if (cached && now - cached.updated_at <= 3 * 60_000) {
    try {
      const parsed = localizePlayerProfile(JSON.parse(cached.profile_json) as PlayerProfile, lang);
      return { mode: 'live', profile: parsed };
    } catch {
      // continue to live fetch
    }
  }

  if (!riotClient.hasValidKey) {
    const offline = await readOfflinePlayerProfile(db, region, `${gameName}#${tagLine}`, cached);
    return offline ? { mode: 'live', profile: localizePlayerProfile(offline, lang) } : { mode: 'demo' };
  }

  try {
    const acc = await riotClient.getAccountByRiotId(region, gameName, tagLine);
    const puuid = acc.puuid;
    const resolvedId = `${acc.gameName}#${acc.tagLine}`;
    // Players often search with the wrong server picked: look up the one they actually play TFT on.
    // A failed lookup keeps the requested server.
    const detected = detectRegion ? await riotClient.getActiveTftRegion(region, puuid).catch(() => null) : null;
    if (detected && detected !== region) {
      return lookupOrFetchPlayerProfile(db, riotClient, detected, gameName, tagLine, lang, false);
    }

    const [summRes, entriesRes, matchIdsRes] = await Promise.allSettled([
      riotClient.getSummonerByPuuid(region, puuid),
      riotClient.getLeagueEntriesByPuuid(region, puuid),
      riotClient.getMatchIdsByPuuid(region, puuid, 16),
    ]);

    const summoner = summRes.status === 'fulfilled' ? summRes.value : null;
    const entries = entriesRes.status === 'fulfilled' ? entriesRes.value : [];
    const matchIds = matchIdsRes.status === 'fulfilled' ? matchIdsRes.value.slice(0, 16) : [];

    // Ranked TFT only: no fallback to the first entry (a Double Up tier is not the player's rank)
    const rankedEntry = rankedTftEntry(entries);

    const matchDtos: Array<{ mid: string; dto: RiotMatchDto }> = [];
    for (const mid of matchIds) {
      try {
        const { match, fromDb } = await riotClient.getMatchById(region, mid, db);
        if (!fromDb) {
          // Tag with the looked-up player's ladder tier so the match lands in the right rank bracket
          await ingestRiotMatch(db, match, region, rankLevelOf(rankedEntry?.tier));
        }
        matchDtos.push({ mid, dto: match });
      } catch {
        // continue with available matches
      }
    }

    const profile = buildPlayerProfileFromMatches({
      region,
      puuid,
      resolvedId,
      rankedEntry,
      profileIconId: summoner?.profileIconId,
      matchDtos,
    });

    await upsertCachedPlayerRow(db, {
      region,
      riot_id_lower: riotIdLower,
      puuid,
      riot_id: resolvedId,
      tier: profile.tierKey ?? null,
      lp: profile.lp,
      profile_json: JSON.stringify(profile),
      updated_at: now,
    });

    // No analytics rebuild here: the next cron sync folds these matches in (a rebuild per lookup is too heavy)

    return { mode: 'live', profile: localizePlayerProfile(profile, lang) };
  } catch (err) {
    // Riot unreachable (expired key, rate limit, outage): show the last copy we hold instead of an error.
    // A real "no such player" (404 with a working key) still surfaces as not-found.
    if (err instanceof RiotApiHttpError && err.status === 404) throw err;
    const offline = await readOfflinePlayerProfile(db, region, `${gameName}#${tagLine}`, cached).catch(() => null);
    if (offline) return { mode: 'live', profile: localizePlayerProfile(offline, lang) };
    throw err;
  }
}

/**
 * The player's last known profile without calling Riot: the cached profile if we have one, else one
 * rebuilt from the matches the crawler already stored for this Riot ID. Marked stale.
 */
async function readOfflinePlayerProfile(
  db: DbAdapter,
  region: RegionCode,
  riotId: string,
  cached: { profile_json: string; updated_at: number } | null
): Promise<PlayerProfile | null> {
  let cachedProfile: PlayerProfile | null = null;
  if (cached?.profile_json) {
    try {
      cachedProfile = { ...(JSON.parse(cached.profile_json) as PlayerProfile), stale: true, dataUpdatedAt: cached.updated_at };
    } catch {
      // corrupt cache row: rebuild from stored matches below
    }
  }
  const stored = await buildStoredPlayerProfile(db, region, riotId).catch(() => null);
  if (!stored) return cachedProfile;
  if (!cachedProfile) return stored;
  // The crawler may hold games newer than the cached lookup: take those, keep the cached icon and rank
  // when the stored copy has no ladder snapshot
  if ((stored.dataUpdatedAt ?? 0) <= (cachedProfile.dataUpdatedAt ?? 0)) return cachedProfile;
  return {
    ...stored,
    profileIconUrl: stored.profileIconUrl ?? cachedProfile.profileIconUrl,
    ...(stored.tierKey === 'Provisional'
      ? { tierName: cachedProfile.tierName, tierKey: cachedProfile.tierKey, lp: cachedProfile.lp }
      : {}),
  };
}

/** Profile rebuilt from stored match payloads (newest 16) plus the latest ladder snapshot for the rank. */
export async function buildStoredPlayerProfile(
  db: DbAdapter,
  region: RegionCode,
  riotId: string
): Promise<PlayerProfile | null> {
  await db.ensureInitialized();
  const rows = await db.queryAll<{
    match_id: string;
    puuid: string;
    riot_id: string | null;
    raw_json: string;
    game_datetime: number | null;
  }>(
    `SELECT g.match_id, g.puuid, g.riot_id, m.raw_json, g.game_datetime
       FROM player_games g JOIN matches m ON m.match_id = g.match_id
      WHERE g.region = ? AND g.riot_id_lower = ?
      ORDER BY g.game_datetime DESC
      LIMIT 16`,
    [region, riotId.toLowerCase()]
  );
  if (rows.length === 0) return null;
  const puuid = rows[0].puuid;

  const matchDtos: Array<{ mid: string; dto: RiotMatchDto }> = [];
  for (const r of rows) {
    try {
      matchDtos.push({ mid: r.match_id, dto: await decodeRawMatch<RiotMatchDto>(r.raw_json) });
    } catch {
      // skip an undecodable row
    }
  }
  if (matchDtos.length === 0) return null;

  const snap =
    (await db
      .queryFirst<{ tier: string; rank: string | null; lp: number }>(
        'SELECT tier, rank, lp FROM rank_snapshots WHERE puuid = ? AND region = ? ORDER BY captured_at DESC LIMIT 1',
        [puuid, region]
      )
      .catch(() => null)) ??
    (await db
      .queryFirst<{ tier: string; rank: null; lp: number }>(
        'SELECT tier, NULL AS rank, lp FROM crawl_players WHERE region = ? AND puuid = ? LIMIT 1',
        [region, puuid]
      )
      .catch(() => null));

  const profile = buildPlayerProfileFromMatches({
    region,
    puuid,
    resolvedId: rows[0].riot_id || riotId,
    rankedEntry: snap ? { tier: snap.tier.toUpperCase(), rank: snap.rank ?? undefined, leaguePoints: snap.lp } : undefined,
    matchDtos,
  });
  return { ...profile, stale: true, dataUpdatedAt: rows[0].game_datetime ?? Date.now() };
}

export const getPlayerProfileFromRiotOrCache = lookupOrFetchPlayerProfile;

/** puuid → "Name#TAG". Riot IDs rarely change, so a day-long in-memory cache is safe. */
const RIOT_ID_TTL_MS = 24 * 60 * 60 * 1000;
const LEADERBOARD_NAME_LOOKUPS = 30; // response is cached 10 min upstream, so ≤31 calls per refresh
const riotIdCache = new Map<string, { riotId: string; at: number }>();

/** puuid → profile icon id for ladder rows; icons change rarely, same TTL as names */
const profileIconCache = new Map<string, { iconId: number; at: number }>();
/** Every ladder row shows the player's icon; the saved ladder primes the cache, so a refresh only asks
 *  Riot (summoner-v1, 1600/min) for players new to the board */
const LEADERBOARD_ICON_ROWS = 30;

/**
 * Seeds the name / icon caches from a saved ladder (the server's own copy), so a refresh only asks
 * Riot for players it has not seen: a cron isolate starts with empty in-memory caches.
 */
export function primeLeaderboardCaches(entries: Array<Pick<LeaderboardEntry, 'puuid' | 'riotId' | 'profileIconId'>>, at: number): void {
  for (const e of entries) {
    if (!e.puuid) continue;
    if (e.riotId && !/^(Kỳ Thủ #|Top #)/.test(e.riotId) && !riotIdCache.has(e.puuid)) {
      riotIdCache.set(e.puuid, { riotId: e.riotId, at });
    }
    if (typeof e.profileIconId === 'number' && !profileIconCache.has(e.puuid)) {
      profileIconCache.set(e.puuid, { iconId: e.profileIconId, at });
    }
  }
}

function readCachedRiotId(puuid: string): string | null {
  const hit = riotIdCache.get(puuid);
  if (!hit) return null;
  if (Date.now() - hit.at > RIOT_ID_TTL_MS) {
    riotIdCache.delete(puuid);
    return null;
  }
  return hit.riotId;
}

/** Rows shown on the ladder page */
const LEADERBOARD_SIZE = 30;
/**
 * Early in a set nobody is Master+ yet: the ladder falls back to the highest divisions that have
 * players, top down. Stops at Platinum IV (12 calls at most; the answer is edge-cached 10 min).
 */
const EARLY_SEASON_DIVISIONS: Array<[tier: string, division: 'I' | 'II' | 'III' | 'IV']> = (
  ['DIAMOND', 'EMERALD', 'PLATINUM'] as const
).flatMap((t) => (['I', 'II', 'III', 'IV'] as const).map((d) => [t, d] as [string, 'I' | 'II' | 'III' | 'IV']));

type LadderRow = { puuid?: string; leaguePoints: number; wins: number; losses: number; tierKey: string; division?: string };

export interface RegionLeaderboard {
  mode: 'live' | 'demo';
  entries?: LeaderboardEntry[];
  /** 'apex' = Challenger/GM/Master ladder; 'division' = early season, highest populated divisions */
  scope?: 'apex' | 'division';
  /** Riot answered, but nobody has a ranked placement high enough yet (first hours of a set) */
  empty?: boolean;
  /**
   * true: the Challenger call failed (the rows start at Grandmaster or lower), so "no Challenger row" means
   * "not loaded", never "nobody is Challenger yet" (audit 10/12/2026 P2-18). false: Riot answered it, so
   * the page may say Challenger is not open yet. Always set on a live ladder.
   */
  challengerFailed?: boolean;
}

export async function fetchRegionChallengerLeaderboard(
  riotClient: RiotApiClient,
  region: RegionCode
): Promise<RegionLeaderboard> {
  if (!riotClient.hasValidKey) {
    return { mode: 'demo' };
  }

  // Rows are built in ladder order: tier by tier, LP descending inside each tier. Early in a set the
  // top tiers hold only a handful of players (VN 05/12: 0 Challenger, 0 GM, 5 Master), so keep going
  // down the ladder until LEADERBOARD_SIZE rows are filled.
  const rows: LadderRow[] = [];
  const byLp = (a: { leaguePoints: number }, b: { leaguePoints: number }) => b.leaguePoints - a.leaguePoints;
  let riotAnswered = false;
  let challengerFailed = false;
  for (const [tierApi, label] of [
    ['challenger', 'Challenger'],
    ['grandmaster', 'Grandmaster'],
    ['master', 'Master'],
  ] as const) {
    try {
      const res = await riotClient.getLeagueByTier(region, tierApi);
      riotAnswered = true;
      rows.push(...(res.entries ?? []).sort(byLp).map((e) => ({ ...e, tierKey: label })));
    } catch {
      // try next; a missing Challenger tier is flagged so nobody reads it as "no Challenger yet"
      if (tierApi === 'challenger') challengerFailed = true;
    }
    if (rows.length >= LEADERBOARD_SIZE) break;
  }
  // Every apex call failed (expired key, outage): an error, never an "empty ladder"
  if (!riotAnswered) {
    throw new Error(`Không thể tải BXH Thách Đấu ${region}.`);
  }

  // 'division' = nobody is Master+ yet; a part-filled apex ladder stays 'apex' with sub-Master rows below
  const scope: 'apex' | 'division' = rows.length > 0 ? 'apex' : 'division';
  if (rows.length < LEADERBOARD_SIZE) {
    for (const [tier, division] of EARLY_SEASON_DIVISIONS) {
      let page: Awaited<ReturnType<typeof riotClient.getLeagueEntriesPage>>;
      try {
        page = await riotClient.getLeagueEntriesPage(region, tier, division, 1);
      } catch (err) {
        // With apex rows in hand, show what we have rather than failing the whole ladder
        if (rows.length === 0) throw err;
        break;
      }
      const tierKey = tier.charAt(0) + tier.slice(1).toLowerCase();
      rows.push(...page.sort(byLp).map((e) => ({ ...e, tierKey, division })));
      if (rows.length >= LEADERBOARD_SIZE) break;
    }
    if (rows.length === 0) return { mode: 'live', entries: [], scope, empty: true, challengerFailed };
  }

  const top30 = rows.slice(0, LEADERBOARD_SIZE);
  // Resolve at most LEADERBOARD_NAME_LOOKUPS uncached names per request (Riot rate limits);
  // cached names cost nothing, so the ladder fills in over a few loads.
  let lookupsLeft = LEADERBOARD_NAME_LOOKUPS;
  const entries: LeaderboardEntry[] = await Promise.all(
    top30.map(async (e, idx) => {
      let riotId = e.puuid ? `Kỳ Thủ #${idx + 1} (${e.puuid.slice(0, 6)})` : `Top #${idx + 1}`;
      if (e.puuid) {
        const cached = readCachedRiotId(e.puuid);
        if (cached) {
          riotId = cached;
        } else if (lookupsLeft > 0) {
          lookupsLeft -= 1;
          try {
            const acc = await riotClient.getAccountByPuuid(region, e.puuid);
            if (acc.gameName && acc.tagLine) {
              riotId = `${acc.gameName}#${acc.tagLine}`;
              riotIdCache.set(e.puuid, { riotId, at: Date.now() });
            }
          } catch {
            // keep fallback label
          }
        }
      }
      // Each row shows the player's own profile icon (summoner-v1), cached like names
      let profileIconId: number | undefined;
      if (e.puuid && idx < LEADERBOARD_ICON_ROWS) {
        const hit = profileIconCache.get(e.puuid);
        if (hit && Date.now() - hit.at <= RIOT_ID_TTL_MS) {
          profileIconId = hit.iconId;
        } else {
          try {
            const summoner = await riotClient.getSummonerByPuuid(region, e.puuid);
            if (typeof summoner.profileIconId === 'number') {
              profileIconId = summoner.profileIconId;
              profileIconCache.set(e.puuid, { iconId: profileIconId, at: Date.now() });
            }
          } catch {
            // no icon: the podium falls back to the tier crest
          }
        }
      }
      const total = Math.max(1, e.wins + e.losses);
      return {
        rank: idx + 1,
        riotId,
        puuid: e.puuid,
        ...(profileIconId !== undefined ? { profileIconId } : {}),
        lp: e.leaguePoints,
        wins: e.wins,
        losses: e.losses,
        winRate: round1((e.wins / total) * 100),
        tierKey: e.tierKey,
        ...(e.division ? { division: e.division } : {}),
      };
    })
  );

  return { mode: 'live', entries, scope, challengerFailed };
}

