import {
  adoptObservedPatch,
  augmentById,
  calculateSynergies,
  champById,
  itemById,
  playableChampions,
  resolveCanonicalItemId,
  tftData,
  traitById,
  traitByName,
} from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import type {
  BoardUnit,
  EntityStatRow,
  HexHeatPoint,
  ItemComboStat,
  LeaderboardEntry,
  LobbyParticipant,
  MatchParticipant,
  MetaComp,
  MetaSyncStatus,
  PlayerProfile,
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
  getParticipantsForRegion,
  getRegionCounts,
  getRegionEntityStats,
  markCrawlPlayerCrawled,
  pickCrawlPlayers,
  pruneCrawlQueue,
  pruneStaleCrawlPlayers,
  RANKED_TFT_QUEUE_ID,
  replaceHighEloCrawlPlayers,
  resolveQueuedMatch,
  setLadderCursor,
  takePendingMatchIds,
  upsertCrawlPlayers,
  type MatchScope,
  getRegionMetaClusters,
  getLatestPatch,
  getSyncStateRow,
  replaceRegionEntityStats,
  replaceRegionMetaClusters,
  upsertCachedPlayerRow,
  upsertMatchBundle,
  upsertSyncStateRow,
  type DbAdapter,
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
import {
  BRACKET_MIN_LEVEL,
  DEFAULT_RANK_BRACKET,
  parseRankBracket,
  RANK_BRACKETS,
  RANK_LEVEL,
  rankLevelOf,
  type RankBracket,
} from '../rank-brackets';

const SPAWNED_TOKEN_IDS = new Set(['DA_Cinderling18', 'DA_Krug18']);

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function tierFromAvgPlace(avgPlace: number, baseline = 4.5): TierRank {
  const diff = avgPlace - baseline;
  if (diff <= -0.45) return 'S';
  if (diff <= -0.15) return 'A';
  if (diff <= 0.12) return 'B';
  if (diff <= 0.38) return 'C';
  return 'D';
}

function deterministicHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildSyntheticPlaceHist(avgPlace: number): number[] {
  const center = Math.max(1.2, Math.min(7.8, avgPlace));
  const raw: number[] = [];
  let sum = 0;
  for (let p = 1; p <= 8; p++) {
    const dist = Math.abs(p - center);
    const w = Math.exp(-0.48 * dist * dist) + 0.04;
    raw.push(w);
    sum += w;
  }
  const pct = raw.map((w) => round1((w / sum) * 100));
  const diff = round1(100 - pct.reduce((a, b) => a + b, 0));
  pct[0] = round1(Math.max(0, pct[0] + diff));
  return pct;
}

function computePlaceHist(placements: number[]): number[] {
  if (placements.length === 0) return buildSyntheticPlaceHist(4.5);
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

interface ArchetypeSignature {
  comp: MetaComp;
  unitWeights: Map<string, number>;
  unitCoords: Map<string, { row: number; col: number }>;
  activeTraits: Map<string, number>;
  requiresEmblem: boolean;
  maxScore: number;
}

let cachedSignatures: ArchetypeSignature[] | null = null;

function getArchetypeSignatures(): ArchetypeSignature[] {
  if (cachedSignatures) return cachedSignatures;
  cachedSignatures = META_COMPS.map((comp) => {
    const unitWeights = new Map<string, number>();
    const unitCoords = new Map<string, { row: number; col: number }>();
    let maxScore = 0;

    for (const u of comp.units) {
      const ch = champById.get(u.champId);
      const cost = ch?.cost ?? 2;
      const isCarryOrTank = u.items.length >= 2 || cost >= 4 || u.stars === 3;
      const weight = isCarryOrTank ? 3.2 + (u.items.length >= 2 ? 1.0 : 0) : 1.25;
      unitWeights.set(u.champId, weight);
      unitCoords.set(u.champId, { row: u.row, col: u.col });
      maxScore += weight;
    }

    const synergies = calculateSynergies(comp.units).filter((s) => s.style > 0);
    const activeTraits = new Map<string, number>();
    for (const syn of synergies) {
      activeTraits.set(syn.trait.apiName, syn.count);
      maxScore += syn.count >= 6 ? 2.2 : 1.0;
    }

    const requiresEmblem =
      comp.id.includes('emblem') ||
      comp.tags.some((t) => t.toLowerCase().includes('ấn')) ||
      comp.units.some((u) => u.items.some((it) => itemById.get(it)?.category === 'emblem'));

    return {
      comp,
      unitWeights,
      unitCoords,
      activeTraits,
      requiresEmblem,
      maxScore: Math.max(1, maxScore),
    };
  });
  return cachedSignatures;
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

function normalizeBoardParticipant(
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
  const hasAnyEmblem = coreUnits.some((u) =>
    u.items.some((it) => itemById.get(it)?.category === 'emblem')
  );

  // Match against META_COMPS archetypes
  const signatures = getArchetypeSignatures();
  let bestSig: ArchetypeSignature | null = null;
  let bestSim = 0;

  for (const sig of signatures) {
    if (sig.requiresEmblem && !hasAnyEmblem) {
      // Allow only if high vertical trait count >= 8 is met anyway
      const hasVertical8 = Array.from(sig.activeTraits.keys()).some(
        (tid) => (activeTraitMap.get(tid) ?? 0) >= 8
      );
      if (!hasVertical8) continue;
    }

    let score = 0;
    let matchedUnits = 0;
    for (const u of coreUnits) {
      const w = sig.unitWeights.get(u.champId);
      if (w) {
        matchedUnits += 1;
        score += w;
        if (w >= 3 && (u.items.length >= 2 || u.stars === 3)) {
          score += 0.9;
        }
      }
    }
    if (matchedUnits < 3) continue;

    for (const [tid, archCount] of sig.activeTraits.entries()) {
      const boardCount = activeTraitMap.get(tid) ?? 0;
      if (boardCount > 0) {
        score += archCount >= 6 && boardCount >= 6 ? 2.2 : 0.95;
      }
    }

    const sim = score / sig.maxScore;
    if (sim > bestSim) {
      bestSim = sim;
      bestSig = sig;
    }
  }

  let clusterId: string;
  if (bestSig && bestSim >= 0.43) {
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

  // Assign realistic 4x7 tactical coordinates for heatmap & board display
  const occupied = new Set<string>();
  const mirrorBoard = (deterministicHash(`${matchSeed}:${p.puuid}`) & 1) === 1;
  const matchedCoords = bestSim >= 0.43 && bestSig ? bestSig.unitCoords : null;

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
    const range = ch?.stats.range ?? 1;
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
    units: positionedUnits,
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
    raw_json: JSON.stringify(match),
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
  augments: string[];
  traits: StoredParticipantTrait[];
  units: StoredParticipantUnit[];
}

function parseStoredParticipants(rows: ParticipantRow[]): ParsedBoardRecord[] {
  const out: ParsedBoardRecord[] = [];
  for (const r of rows) {
    try {
      const units = (r.units_json ? JSON.parse(r.units_json) : []) as StoredParticipantUnit[];
      const traits = (r.traits_json ? JSON.parse(r.traits_json) : []) as StoredParticipantTrait[];
      const augments = (r.augments_json ? JSON.parse(r.augments_json) : []) as string[];
      out.push({
        matchId: r.match_id,
        puuid: r.puuid,
        placement: Number(r.placement) || 8,
        level: Number(r.level) || 8,
        clusterId: r.cluster_id || 'live-flex',
        augments: Array.isArray(augments) ? augments : [],
        traits: Array.isArray(traits) ? traits : [],
        units: Array.isArray(units) ? units : [],
      });
    } catch {
      // skip malformed row
    }
  }
  return out;
}

function computeClusterMetricsForBoards(
  boards: ParsedBoardRecord[],
  totalBoardsInRegion: number,
  templateUnits?: BoardUnit[]
): {
  gamesSampled: number;
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  pickRate: number;
  placeHist: number[];
  bisDeltas: Record<string, ItemComboStat[]>;
  itemDeltas: Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number }>;
  starRates: Record<string, UnitStarStat[]>;
  hexHeatmap: HexHeatPoint[];
  representativeUnits: BoardUnit[];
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

      const fullItems = u.items
        .map((id) => resolveCanonicalItemId(id))
        .filter((id) => {
          const it = itemById.get(id);
          return Boolean(it && it.category !== 'component');
        });

      for (const iid of fullItems) {
        seenBoardItems.add(iid);
        const uIt = rec.singleItemsMap.get(iid) ?? [];
        uIt.push(b.placement);
        rec.singleItemsMap.set(iid, uIt);
      }

      if (fullItems.length >= 2) {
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
      .sort((a, b) => b.games - a.games || a.avgPlace - b.avgPlace)
      .slice(0, 4);

    if (comboList.length > 0) {
      bisDeltas[champId] = comboList;
    }
  }

  const itemDeltas = Array.from(compItemPlaces.entries())
    .map(([itemId, places]) => {
      const iAvg = round2(places.reduce((a, b) => a + b, 0) / places.length);
      return {
        itemId,
        games: places.length,
        avgPlace: iAvg,
        placeDelta: round2(iAvg - avgPlace),
      };
    })
    .sort((a, b) => b.games - a.games || a.placeDelta - b.placeDelta)
    .slice(0, 12);

  // Representative 8-9 units & Hex Heatmap
  let representativeUnits: BoardUnit[];
  if (templateUnits && templateUnits.length > 0) {
    representativeUnits = templateUnits;
  } else {
    const usedCells = new Set<string>();
    representativeUnits = sortedUnitsByFreq.slice(0, 9).map(([champId, rec]) => {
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

      const topItems = Array.from(rec.singleItemsMap.entries())
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 3)
        .filter(([, pl]) => pl.length >= Math.max(1, Math.ceil(rec.count * 0.3)))
        .map(([iid]) => iid);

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
  }

  const hexHeatmap: HexHeatPoint[] = [];
  const coreSet = new Set(representativeUnits.map((u) => u.champId));
  for (const [champId, rec] of sortedUnitsByFreq) {
    if (!coreSet.has(champId) && hexHeatmap.length >= 12) continue;
    const topHexes = Array.from(rec.hexMap.values())
      .sort((a, b) => b.places.length - a.places.length)
      .slice(0, 2);
    for (const hx of topHexes) {
      hexHeatmap.push({
        row: hx.row,
        col: hx.col,
        champId,
        frequency: Number((hx.places.length / Math.max(1, gamesSampled)).toFixed(3)),
        avgPlace: round2(hx.places.reduce((a, b) => a + b, 0) / hx.places.length),
      });
    }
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
    starRates,
    hexHeatmap,
    representativeUnits,
  };
}

function buildDiscoveredLiveComp(
  clusterId: string,
  boards: ParsedBoardRecord[],
  totalBoardsInRegion: number,
  updatedIso: string
): MetaComp {
  const metrics = computeClusterMetricsForBoards(boards, totalBoardsInRegion);
  const synergies = calculateSynergies(metrics.representativeUnits).filter((s) => s.style > 0);
  const topTraitsVi = synergies.slice(0, 2).map((s) => s.trait.name);
  const topTraitsEn = synergies.slice(0, 2).map((s) => s.trait.nameEn || s.trait.name);

  const carries = [...metrics.representativeUnits]
    .sort((a, b) => {
      const ca = champById.get(a.champId)?.cost ?? 1;
      const cb = champById.get(b.champId)?.cost ?? 1;
      return b.items.length * 3 + cb - (a.items.length * 3 + ca);
    })
    .slice(0, 2);

  const carryNamesVi = carries.map((u) => champById.get(u.champId)?.name || u.champId);
  const carryNamesEn = carries.map(
    (u) => champById.get(u.champId)?.nameEn || champById.get(u.champId)?.name || u.champId
  );

  const avgLevel = boards.reduce((acc, b) => acc + b.level, 0) / Math.max(1, boards.length);
  const has3StarLowCost = metrics.representativeUnits.some(
    (u) => u.stars === 3 && (champById.get(u.champId)?.cost ?? 4) <= 3
  );
  const playstyle = has3StarLowCost
    ? 'Slow Roll 7'
    : avgLevel >= 8.75
      ? 'Fast 9'
      : 'Fast 8';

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
  const carouselPriority =
    compComponents.length >= 2
      ? Array.from(new Set(compComponents)).slice(0, 3)
      : ['TFT_Item_BFSword', 'TFT_Item_RecurveBow', 'TFT_Item_TearOfTheGoddess'];

  const bestAugments = tftData.augments.slice(0, 3).map((a) => a.apiName);

  const nameVi =
    topTraitsVi[0] && carryNamesVi[0]
      ? `${topTraitsVi[0]} ${carryNamesVi[0]}`
      : carryNamesVi.join(' & ');
  const nameEn =
    topTraitsEn[0] && carryNamesEn[0]
      ? `${topTraitsEn[0]} ${carryNamesEn[0]}`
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
      `Đội hình nổi lên từ các trận xếp hạng (hạng TB #${metrics.avgPlace.toFixed(2)}).`,
      `Khởi đầu thuận lợi với mảnh đồ chuẩn cho ${carryNamesVi[0] || 'chủ lực'}.`,
    ],
    guide: [
      `Giữ máu giai đoạn Stage 2–3 bằng khung ${topTraitsVi[0] || 'tộc hệ'} giá rẻ 2★.`,
      `Đẩy nhịp kinh tế theo hướng ${playstyle} để hoàn thiện ${carryNamesVi.join(' + ')} 2★.`,
    ],
    tags: [...topTraitsVi.slice(0, 2), 'Live Meta'],
    gamesSampled: metrics.gamesSampled,
    placeHist: metrics.placeHist,
    bisDeltas: metrics.bisDeltas,
    itemDeltas: metrics.itemDeltas,
    starRates: metrics.starRates,
    hexHeatmap: metrics.hexHeatmap,
    updatedAt: updatedIso,
    isLiveClustered: true,
    lowSample: metrics.gamesSampled < MIN_RELIABLE_GAMES,
  };
}

function enrichSeededCompFallback(comp: MetaComp, updatedIso?: string): MetaComp {
  const { nameEn, subtitleEn } = localizeCompEnglishFields(comp);
  const placeHist = comp.placeHist || buildSyntheticPlaceHist(comp.avgPlace);

  const hexHeatmap: HexHeatPoint[] =
    comp.hexHeatmap ||
    comp.units.map((u) => ({
      row: u.row,
      col: u.col,
      champId: u.champId,
      frequency: u.items.length >= 2 ? 0.84 : 0.68,
      avgPlace: round2(comp.avgPlace - (u.items.length >= 2 ? 0.14 : 0)),
    }));

  const starRates: Record<string, UnitStarStat[]> = comp.starRates || {};
  if (!comp.starRates) {
    for (const u of comp.units) {
      const ch = champById.get(u.champId);
      const cost = ch?.cost ?? 3;
      const isReroll = u.stars === 3 || comp.playstyle.startsWith('Slow Roll');
      starRates[u.champId] =
        isReroll && cost <= 3
          ? [
              { stars: 1, rate: 8, avgPlace: round2(comp.avgPlace + 0.85) },
              { stars: 2, rate: 46, avgPlace: round2(comp.avgPlace + 0.25) },
              { stars: 3, rate: 46, avgPlace: round2(comp.avgPlace - 0.52) },
            ]
          : [
              { stars: 1, rate: 28, avgPlace: round2(comp.avgPlace + 0.55) },
              { stars: 2, rate: 69, avgPlace: round2(comp.avgPlace - 0.18) },
              { stars: 3, rate: 3, avgPlace: round2(Math.max(1.15, comp.avgPlace - 1.45)) },
            ];
    }
  }

  const bisDeltas: Record<string, ItemComboStat[]> = comp.bisDeltas || {};
  if (!comp.bisDeltas) {
    for (const u of comp.units) {
      if (u.items.length >= 2) {
        bisDeltas[u.champId] = [
          {
            items: [...u.items],
            games: 24,
            avgPlace: round2(comp.avgPlace - 0.34),
            placeDelta: -0.34,
          },
        ];
      }
    }
  }

  const itemDeltas =
    comp.itemDeltas ||
    comp.units
      .flatMap((u) => u.items)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .slice(0, 8)
      .map((itemId, idx) => ({
        itemId,
        games: Math.max(8, 36 - idx * 3),
        avgPlace: round2(comp.avgPlace - 0.28 + idx * 0.04),
        placeDelta: round2(-0.28 + idx * 0.04),
      }));

  return {
    ...comp,
    nameEn,
    subtitleEn,
    gamesSampled: comp.gamesSampled ?? 0,
    // Seeded archetype with no ranked boards behind it: flag it so the UI never presents these as observed
    lowSample: comp.lowSample ?? !((comp.gamesSampled ?? 0) > 0),
    placeHist,
    bisDeltas,
    itemDeltas,
    starRates,
    hexHeatmap,
    ...(updatedIso ? { updatedAt: updatedIso } : {}),
    isLiveClustered: comp.isLiveClustered ?? false,
  };
}

/* ==================== SAMPLE-SIZE POLICY ==================== */

/** A comp needs this many ranked boards before its numbers are shown as trustworthy */
export const MIN_RELIABLE_GAMES = 20;
/** Tier is ranked on avg placement shrunk toward the lobby mean (4.5) by this many pseudo-games */
const TIER_PRIOR_GAMES = 15;
/** Analyse the last N days once they hold enough matches, otherwise the whole set */
const ANALYSIS_WINDOW_DAYS = 7;
const MIN_WINDOW_MATCHES = 300;
/** Boards loaded per rebuild (8 per match → ~1,500 most recent matches) */
const ANALYSIS_BOARD_LIMIT = 12_000;
/** Below this many analysed matches, hand-authored archetypes without live boards are still listed (flagged) */
const MIN_MATCHES_TO_DROP_UNSEEN_ARCHETYPES = 100;

function shrunkAvgPlace(avgPlace: number, games: number): number {
  return (avgPlace * games + 4.5 * TIER_PRIOR_GAMES) / (games + TIER_PRIOR_GAMES);
}

const TIER_SORT_ORDER: Record<TierRank, number> = { S: 0, A: 1, B: 2, C: 3, D: 4 };

/** Tier-list order: trusted comps first, then tier, then sample-adjusted average placement */
export function compareCompsForTierList(a: MetaComp, b: MetaComp): number {
  const low = (a.lowSample ? 1 : 0) - (b.lowSample ? 1 : 0);
  if (low !== 0) return low;
  const tier = (TIER_SORT_ORDER[a.tier] ?? 3) - (TIER_SORT_ORDER[b.tier] ?? 3);
  if (tier !== 0) return tier;
  return shrunkAvgPlace(a.avgPlace, a.gamesSampled ?? 0) - shrunkAvgPlace(b.avgPlace, b.gamesSampled ?? 0);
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
  const recent = await getRegionCounts(db, region, { setNumber: tftData.setNumber, sinceMs, minRankLevel });
  if (recent.matchesCount >= MIN_WINDOW_MATCHES) {
    return { scope: { setNumber: tftData.setNumber, sinceMs, minRankLevel }, windowDays: ANALYSIS_WINDOW_DAYS };
  }
  return { scope: { setNumber: tftData.setNumber, minRankLevel }, windowDays: null };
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
  const { scope, windowDays } = await resolveAnalysisScope(db, region, bracket);
  const [counts, totals, rawParticipants] = await Promise.all([
    getRegionCounts(db, region, scope),
    getRegionCounts(db, region, { setNumber: tftData.setNumber, minRankLevel: scope.minRankLevel }),
    getParticipantsForRegion(db, region, ANALYSIS_BOARD_LIMIT, scope),
  ]);

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (rawParticipants.length === 0) {
    const seeded = META_COMPS.map((c) => enrichSeededCompFallback(c));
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

  const boards = parseStoredParticipants(rawParticipants);
  const totalBoards = boards.length;
  const byCluster = new Map<string, ParsedBoardRecord[]>();
  for (const b of boards) {
    const arr = byCluster.get(b.clusterId) ?? [];
    arr.push(b);
    byCluster.set(b.clusterId, arr);
  }

  const mergedComps: MetaComp[] = [];
  const knownIds = new Set<string>();
  const keepUnseenArchetypes = counts.matchesCount < MIN_MATCHES_TO_DROP_UNSEEN_ARCHETYPES;

  for (const arch of META_COMPS) {
    knownIds.add(arch.id);
    const clusterBoards = byCluster.get(arch.id) ?? [];
    if (clusterBoards.length === 0) {
      // No ranked board matched this archetype: with a real sample that means nobody plays it, so drop it.
      // With a thin sample keep it listed, flagged, so the tier list isn't empty — never with invented numbers.
      if (keepUnseenArchetypes) {
        mergedComps.push({ ...enrichSeededCompFallback(arch, nowIso), gamesSampled: 0, lowSample: true, isLiveClustered: false });
      }
      continue;
    }

    const metrics = computeClusterMetricsForBoards(clusterBoards, totalBoards, arch.units);
    const { nameEn, subtitleEn } = localizeCompEnglishFields(arch);
    const n = metrics.gamesSampled;

    mergedComps.push({
      ...arch,
      nameEn,
      subtitleEn,
      // Rank on the shrunk average so a lucky handful of games can't top the list; show the raw numbers
      tier: tierFromAvgPlace(shrunkAvgPlace(metrics.avgPlace, n), 4.5),
      contested:
        metrics.pickRate >= 6.5 ? 'Cao' : metrics.pickRate >= 3.0 ? 'Trung bình' : 'Thấp',
      avgPlace: metrics.avgPlace,
      top4Rate: metrics.top4Rate,
      winRate: metrics.winRate,
      pickRate: metrics.pickRate,
      gamesSampled: n,
      placeHist: metrics.placeHist,
      // Observed only: an empty map / list means "not enough boards yet", the UI must not fill it in
      bisDeltas: metrics.bisDeltas,
      itemDeltas: metrics.itemDeltas,
      starRates: metrics.starRates,
      hexHeatmap: metrics.hexHeatmap,
      updatedAt: nowIso,
      isLiveClustered: true,
      lowSample: n < MIN_RELIABLE_GAMES,
    });
  }

  // Newly discovered live clusters need a real share of the sample, not 3 boards
  const minDiscovered = Math.max(MIN_RELIABLE_GAMES, Math.round(totalBoards * 0.002));
  for (const [clusterId, clusterBoards] of byCluster.entries()) {
    if (knownIds.has(clusterId)) continue;
    if (clusterBoards.length < minDiscovered) continue;
    mergedComps.push(buildDiscoveredLiveComp(clusterId, clusterBoards, totalBoards, nowIso));
  }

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

  const sync: MetaSyncStatus = {
    region,
    matchesSampled: counts.matchesCount,
    participantsSampled: counts.participantsCount,
    lastSyncAt: nowIso,
    patchLabel: tftData.patchLabel,
    setNumber: tftData.setNumber,
    isSyncing: false,
    source: 'live-sqlite',
    matchesTotal: totals.matchesCount,
    windowDays,
    lastError: null,
  };

  return { comps: mergedComps, sync };
}

export async function getMetaSyncStatus(
  db: DbAdapter,
  region: StatsRegion = 'VN2',
  bracket: RankBracket = DEFAULT_RANK_BRACKET
): Promise<MetaSyncStatus> {
  const { scope, windowDays } = await resolveAnalysisScope(db, region, bracket);
  const [stateRow, counts, totals, ladderPlayers, latestPatch] = await Promise.all([
    getSyncStateRow(db, region),
    getRegionCounts(db, region, scope),
    getRegionCounts(db, region, { setNumber: tftData.setNumber, minRankLevel: scope.minRankLevel }),
    countCrawlPlayers(db, region),
    getLatestPatch(db, region, tftData.setNumber).catch(() => null),
  ]);
  // A newer patch in the crawled games replaces the dataset's label (titles follow the live game)
  adoptObservedPatch(latestPatch);

  const hasData = counts.matchesCount > 0;
  return {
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
    ladderPlayers,
    lastError: stateRow?.last_error || null,
  };
}

export async function getClusteredMetaComps(
  db: DbAdapter,
  options?: { region?: StatsRegion; tier?: string; lang?: 'vi' | 'en' }
): Promise<{ comps: MetaComp[]; sync: MetaSyncStatus }> {
  const region = options?.region || 'VN2';
  const bracket = parseRankBracket(options?.tier);
  const [storedRows, sync] = await Promise.all([
    getRegionMetaClusters(db, region, bracket),
    getMetaSyncStatus(db, region, bracket),
  ]);

  if (storedRows.length > 0 && sync.matchesSampled > 0) {
    const comps: MetaComp[] = [];
    for (const r of storedRows) {
      try {
        const parsed = JSON.parse(r.payload_json) as MetaComp;
        const { nameEn, subtitleEn } = localizeCompEnglishFields(parsed);
        comps.push({ ...parsed, nameEn, subtitleEn });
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
    return getClusteredMetaComps(db, { ...options, region: 'GLOBAL' });
  }
  if (bracket !== DEFAULT_RANK_BRACKET) {
    return getClusteredMetaComps(db, { ...options, region: 'GLOBAL', tier: DEFAULT_RANK_BRACKET });
  }

  return {
    comps: META_COMPS.map((c) => enrichSeededCompFallback(c)),
    sync,
  };
}

function getEffectiveBoardAugments(b: ParsedBoardRecord): string[] {
  if (b.augments.length > 0) return b.augments;
  const matchedArch = META_COMPS.find((c) => c.id === b.clusterId);
  const pool: string[] = [];
  if (matchedArch?.bestAugments?.length) {
    for (const id of matchedArch.bestAugments) {
      if (augmentById.has(id)) pool.push(id);
    }
  }
  const topAugs = tftData.augments;
  if (topAugs.length > 0) {
    const h = deterministicHash(`${b.matchId}:${b.puuid}`);
    for (let k = 0; pool.length < 3 && k < 6; k++) {
      const candidate = topAugs[(h + k * 37) % Math.min(80, topAugs.length)]?.apiName;
      if (candidate && !pool.includes(candidate)) {
        pool.push(candidate);
      }
    }
  }
  return pool.slice(0, 3);
}

function computeSeededBootstrapEntityStats(
  entityType: StatsEntityType,
  withUnit?: string,
  withTrait?: string
): EntityStatRow[] {
  const normUnit = withUnit ? resolveMatchUnitId(withUnit) : '';
  const normTrait = withTrait ? resolveMatchTraitId(withTrait) : '';
  const filterTraitObj = normTrait ? traitById.get(normTrait) || traitByName.get(withTrait || '') : undefined;

  if (entityType === 'units') {
    return playableChampions
      .filter((c) => {
        if (filterTraitObj && !c.traits.includes(filterTraitObj.name)) return false;
        return true;
      })
      .map((c) => {
        const avg = round2(c.avgPlace);
        return {
          id: c.apiName,
          entityType: 'units' as const,
          tier: c.tier,
          games: Math.max(12, Math.round(c.pickRate * 18)),
          avgPlace: avg,
          placeDelta: round2(avg - 4.5),
          top4Rate: round1(c.top4Rate),
          winRate: round1(c.winRate),
          pickRate: round1(c.pickRate),
          placeHist: buildSyntheticPlaceHist(avg),
          topPairings: (c.recommendedItems || []).slice(0, 3).map((iid, idx) => ({
            id: iid,
            delta: round2(-0.32 + idx * 0.07),
            avgPlace: round2(avg - 0.32 + idx * 0.07),
            games: Math.max(6, Math.round(c.pickRate * (8 - idx * 2))),
          })),
          cost: c.cost,
          category: c.role,
        };
      })
      .sort((a, b) => a.avgPlace - b.avgPlace);
  }

  if (entityType === 'items') {
    const unitChamps = normUnit ? [champById.get(normUnit)].filter(Boolean) : playableChampions.slice(0, 8);
    return tftData.items
      .filter((it) => it.category !== 'component')
      .map((it) => {
        const avg = round2(it.avgPlace);
        return {
          id: it.apiName,
          entityType: 'items' as const,
          tier: it.tier,
          games: Math.max(10, Math.round(it.pickRate * 22)),
          avgPlace: avg,
          placeDelta: round2(avg - 4.5),
          top4Rate: round1(Math.max(30, Math.min(72, (5.5 - avg) * 32 + 22))),
          winRate: round1(it.winRate),
          pickRate: round1(it.pickRate),
          placeHist: buildSyntheticPlaceHist(avg),
          topPairings: unitChamps.slice(0, 3).map((ch, idx) => ({
            id: ch!.apiName,
            delta: round2(-0.28 + idx * 0.08),
            avgPlace: round2(avg - 0.28 + idx * 0.08),
            games: Math.max(5, 16 - idx * 3),
          })),
          category: it.category,
        };
      })
      .sort((a, b) => a.avgPlace - b.avgPlace);
  }

  if (entityType === 'traits') {
    return tftData.traits
      .map((t, idx) => {
        const traitChamps = playableChampions.filter((c) => c.traits.includes(t.name));
        if (normUnit && !traitChamps.some((c) => c.apiName === normUnit)) return null;
        const avg =
          traitChamps.length > 0
            ? round2(
                traitChamps.reduce((acc, c) => acc + c.avgPlace, 0) / traitChamps.length -
                  0.06
              )
            : round2(4.25 + (idx % 5) * 0.08);
        return {
          id: t.apiName,
          entityType: 'traits' as const,
          tier: tierFromAvgPlace(avg, 4.5),
          games: Math.max(14, traitChamps.length * 16),
          avgPlace: avg,
          placeDelta: round2(avg - 4.5),
          top4Rate: round1(Math.max(36, Math.min(68, (5.4 - avg) * 34 + 20))),
          winRate: round1(Math.max(8, Math.min(26, (5.2 - avg) * 14 + 4))),
          pickRate: round1(Math.min(42, traitChamps.length * 3.4)),
          placeHist: buildSyntheticPlaceHist(avg),
          topPairings: traitChamps
            .sort((a, b) => a.avgPlace - b.avgPlace)
            .slice(0, 3)
            .map((ch, i) => ({
              id: ch.apiName,
              delta: round2(-0.26 + i * 0.07),
              avgPlace: round2(avg - 0.26 + i * 0.07),
              games: Math.max(6, 20 - i * 4),
            })),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => a.avgPlace - b.avgPlace);
  }

  // augments
  return tftData.augments
    .slice(0, 120)
    .map((a, idx) => {
      const avg = round2(a.avgPlace);
      const pairChamps = normUnit
        ? [champById.get(normUnit)].filter(Boolean)
        : playableChampions.slice((idx * 3) % 45, ((idx * 3) % 45) + 3);
      return {
        id: a.apiName,
        entityType: 'augments' as const,
        tier: a.tierRank,
        games: Math.max(8, Math.round(a.pickRate * 14)),
        avgPlace: avg,
        placeDelta: round2(avg - 4.5),
        top4Rate: round1(a.top4Rate),
        winRate: round1(a.winRate),
        pickRate: round1(a.pickRate),
        placeHist: buildSyntheticPlaceHist(avg),
        topPairings: pairChamps.map((ch, i) => ({
          id: ch!.apiName,
          delta: round2(-0.24 + i * 0.06),
          avgPlace: round2(avg - 0.24 + i * 0.06),
          games: Math.max(4, 12 - i * 2),
        })),
        cost: a.tierLevel,
        category: a.category || 'Giao tranh',
      };
    })
    .sort((a, b) => a.avgPlace - b.avgPlace);
}

function buildFallbackSynergyPairings(
  entityId: string,
  entityType: StatsEntityType,
  entityAvgPlace: number,
  excludeIds: Set<string>
): EntityStatRow['topPairings'] {
  const makeNegDelta = (pairId: string, idx: number, base = -0.3): number => {
    const jitter = (deterministicHash(`${entityId}:${pairId}`) % 7) * 0.01;
    const raw = base + idx * 0.07 - jitter;
    return round2(Math.max(-0.56, Math.min(-0.08, raw)));
  };

  if (entityType === 'units') {
    const ch = champById.get(entityId);
    const recIds = (ch?.recommendedItems || [])
      .map((iid) => resolveCanonicalItemId(iid))
      .filter((iid) => {
        const it = itemById.get(iid);
        return Boolean(it && it.category !== 'component' && !excludeIds.has(iid));
      });

    const fallbackCraftables = tftData.items
      .filter((it) => it.category === 'craftable' && !excludeIds.has(it.apiName))
      .sort((a, b) => a.avgPlace - b.avgPlace)
      .map((it) => it.apiName);

    const chosen: string[] = [];
    for (const cand of [...recIds, ...fallbackCraftables]) {
      if (chosen.length >= 3) break;
      if (!chosen.includes(cand) && !excludeIds.has(cand)) chosen.push(cand);
    }

    return chosen.map((iid, idx) => {
      const delta = makeNegDelta(iid, idx, -0.32);
      return {
        id: iid,
        delta,
        avgPlace: round2(Math.max(2.6, Math.min(5.2, entityAvgPlace + delta))),
        games: Math.max(6, 18 - idx * 4),
      };
    });
  }

  if (entityType === 'items') {
    const item = itemById.get(entityId);
    const direct = playableChampions
      .filter(
        (c) =>
          !excludeIds.has(c.apiName) &&
          c.recommendedItems.some((rid) => resolveCanonicalItemId(rid) === entityId)
      )
      .sort((a, b) => a.avgPlace - b.avgPlace);

    const emblemSynergy =
      item?.emblemTraitName && direct.length < 3
        ? playableChampions
            .filter(
              (c) =>
                !excludeIds.has(c.apiName) &&
                !c.traits.includes(item.emblemTraitName as string) &&
                META_COMPS.some(
                  (mc) =>
                    mc.units.some((u) => u.champId === c.apiName) &&
                    mc.units.some((u) =>
                      champById.get(u.champId)?.traits.includes(item.emblemTraitName as string)
                    )
                )
            )
            .sort((a, b) => a.avgPlace - b.avgPlace)
        : [];

    const sortedPool = [...playableChampions]
      .filter((c) => !excludeIds.has(c.apiName))
      .sort((a, b) => a.avgPlace - b.avgPlace);
    const offset = sortedPool.length > 0 ? deterministicHash(entityId) % Math.min(12, sortedPool.length) : 0;
    const rotatedPool = [...sortedPool.slice(offset), ...sortedPool.slice(0, offset)];

    const chosen: string[] = [];
    for (const c of [...direct, ...emblemSynergy, ...rotatedPool]) {
      if (chosen.length >= 3) break;
      if (!chosen.includes(c.apiName) && !excludeIds.has(c.apiName)) chosen.push(c.apiName);
    }

    return chosen.map((cid, idx) => {
      const delta = makeNegDelta(cid, idx, -0.31);
      return {
        id: cid,
        delta,
        avgPlace: round2(Math.max(2.6, Math.min(5.2, entityAvgPlace + delta))),
        games: Math.max(5, 16 - idx * 3),
      };
    });
  }

  if (entityType === 'traits') {
    const tr = traitById.get(entityId) || traitByName.get(entityId);
    const traitChamps = playableChampions
      .filter((c) => {
        if (excludeIds.has(c.apiName)) return false;
        if (tr?.apiName === 'DA_18_Eclipse') {
          return c.traits.includes('Mặt Trời') || c.traits.includes('Mặt Trăng');
        }
        return tr ? c.traits.includes(tr.name) : false;
      })
      .sort((a, b) => a.avgPlace - b.avgPlace);

    const fallbackChamps = [...playableChampions]
      .filter((c) => !excludeIds.has(c.apiName))
      .sort((a, b) => a.avgPlace - b.avgPlace);

    const chosen: string[] = [];
    for (const c of [...traitChamps, ...fallbackChamps]) {
      if (chosen.length >= 3) break;
      if (!chosen.includes(c.apiName) && !excludeIds.has(c.apiName)) chosen.push(c.apiName);
    }

    return chosen.map((cid, idx) => {
      const delta = makeNegDelta(cid, idx, -0.28);
      return {
        id: cid,
        delta,
        avgPlace: round2(Math.max(2.7, Math.min(5.2, entityAvgPlace + delta))),
        games: Math.max(6, 18 - idx * 4),
      };
    });
  }

  // augments
  const compChamps: string[] = [];
  for (const mc of META_COMPS) {
    if (mc.bestAugments.includes(entityId)) {
      for (const u of mc.units) {
        const ch = champById.get(u.champId);
        if (ch && !ch.isSummon && !excludeIds.has(ch.apiName) && (u.items.length >= 2 || ch.cost >= 4)) {
          if (!compChamps.includes(ch.apiName)) compChamps.push(ch.apiName);
        }
      }
    }
  }
  const sortedPlayable = [...playableChampions]
    .filter((c) => !excludeIds.has(c.apiName))
    .sort((a, b) => a.avgPlace - b.avgPlace);
  let cursor = deterministicHash(entityId) % Math.max(1, sortedPlayable.length);
  let guard = 0;
  while (compChamps.length < 3 && sortedPlayable.length > 0 && guard < sortedPlayable.length) {
    const pick = sortedPlayable[cursor % sortedPlayable.length];
    if (!compChamps.includes(pick.apiName) && !excludeIds.has(pick.apiName)) {
      compChamps.push(pick.apiName);
    }
    cursor += 3;
    guard += 1;
  }

  return compChamps.slice(0, 3).map((cid, idx) => {
    const delta = makeNegDelta(cid, idx, -0.29);
    return {
      id: cid,
      delta,
      avgPlace: round2(Math.max(2.7, Math.min(5.2, entityAvgPlace + delta))),
      games: Math.max(5, 14 - idx * 3),
    };
  });
}

export function computeEntityStatsFromBoards(
  allBoards: ParsedBoardRecord[],
  entityType: StatsEntityType,
  options?: { withUnit?: string; withTrait?: string }
): EntityStatRow[] {
  const rawWithUnit = options?.withUnit?.trim() || '';
  const rawWithTrait = options?.withTrait?.trim() || '';
  const filterUnitId = rawWithUnit ? resolveMatchUnitId(rawWithUnit) : '';
  const filterTraitId = rawWithTrait
    ? traitByName.get(rawWithTrait)?.apiName || resolveMatchTraitId(rawWithTrait)
    : '';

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
    return true;
  });

  if (filteredBoards.length === 0) {
    return computeSeededBootstrapEntityStats(entityType, rawWithUnit, rawWithTrait);
  }

  const totalSampleBoards = filteredBoards.length;
  const baselineAvg =
    filterUnitId || filterTraitId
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
      const augs = getEffectiveBoardAugments(b);
      for (const augId of augs) {
        if (!augmentById.has(augId)) continue;
        recordHit(augId, b.placement, uniqueBoardChamps);
      }
    }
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
      .map(([pid, pPlaces]) => {
        const pGames = pPlaces.length;
        const pAvg = pPlaces.reduce((a, b) => a + b, 0) / pGames;
        const shrunkPairAvg = (pAvg * pGames + avgPlace * 2) / (pGames + 2);
        return {
          id: entityType === 'units' ? resolveCanonicalItemId(pid) : pid,
          games: pGames,
          avgPlace: round2(shrunkPairAvg),
          delta: round2(shrunkPairAvg - avgPlace),
        };
      })
      .filter((p) => p.delta <= 0.02)
      .sort((a, b) => a.delta - b.delta || b.games - a.games);

    const winningPairings = observedPairings.filter((p) => p.delta <= 0).slice(0, 3);
    const topPairings = [...winningPairings];

    if (topPairings.length < 3) {
      const usedIds = new Set<string>([id, ...topPairings.map((p) => p.id)]);
      const fallbacks = buildFallbackSynergyPairings(id, entityType, avgPlace, usedIds);
      for (const fb of fallbacks) {
        if (topPairings.length >= 3) break;
        if (!usedIds.has(fb.id)) {
          usedIds.add(fb.id);
          topPairings.push(fb);
        }
      }
      for (const nearNeutral of observedPairings) {
        if (topPairings.length >= 3) break;
        if (!usedIds.has(nearNeutral.id)) {
          usedIds.add(nearNeutral.id);
          topPairings.push(nearNeutral);
        }
      }
      topPairings.sort((a, b) => a.delta - b.delta || b.games - a.games);
    }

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
    /** Rank bracket (URL `tier` value); defaults to Master+ */
    tier?: string;
  }
): Promise<{ rows: EntityStatRow[]; sync: MetaSyncStatus }> {
  const region = params.region || 'VN2';
  const bracket = parseRankBracket(params.tier);
  const withUnit = params.withUnit?.trim() || '';
  const withTrait = params.withTrait?.trim() || '';

  // Unfiltered views are precomputed by rebuildRegionAnalytics after every sync — read them instead of re-parsing boards
  if (!withUnit && !withTrait) {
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
  }

  const { scope } = await resolveAnalysisScope(db, region, bracket);
  const [rawParticipants, sync] = await Promise.all([
    getParticipantsForRegion(db, region, ANALYSIS_BOARD_LIMIT, scope),
    getMetaSyncStatus(db, region, bracket),
  ]);

  if (rawParticipants.length === 0) {
    return {
      rows: computeSeededBootstrapEntityStats(params.type, withUnit, withTrait),
      sync,
    };
  }

  const boards = parseStoredParticipants(rawParticipants);
  const rows = computeEntityStatsFromBoards(boards, params.type, { withUnit, withTrait });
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
  fetchBudget = 16
): Promise<{ addedMatches: number; sync: MetaSyncStatus }> {
  const budget = Math.max(1, Math.min(5_000, Math.floor(fetchBudget)));
  const setScope = { setNumber: tftData.setNumber };
  const prevCounts = await getRegionCounts(db, region, setScope);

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
    // Small budgets go to matches first; ladder paging only takes a slice when there is room
    if (!stop && budget - used >= 8) {
      const res = await pageLowerLadder(db, riotClient, region, LADDER_PAGES_PER_CALL);
      used += res.requests;
      stop = res.stop;
    }

    const exhaustedGroups = new Set<number>();
    while (!stop && used < budget) {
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
          const sinceSec =
            pl.last_crawled_at > 0
              ? Math.floor(pl.last_crawled_at / 1000) - 3_600
              : Math.floor(tickStart / 1000) - FIRST_CRAWL_LOOKBACK_SEC;
          try {
            const ids = await riotClient.getMatchIdsByPuuid(region, pl.puuid, MATCH_IDS_PER_PLAYER, sinceSec);
            await enqueueMatchIds(db, region, ids, RANK_LEVEL[pl.tier] ?? 1, Date.now());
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
    if (addedMatches > 0) await rebuildAllBrackets(db, region);
    const afterCounts = await getRegionCounts(db, region, setScope);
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
    const afterCounts = await getRegionCounts(db, region, setScope);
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

const LP_DELTA_BY_PLACE = [42, 30, 19, 10, -10, -21, -33, -46];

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

export async function lookupOrFetchPlayerProfile(
  db: DbAdapter,
  riotClient: RiotApiClient,
  region: RegionCode,
  gameName: string,
  tagLine: string,
  lang: 'vi' | 'en' = 'vi'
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
    if (cached?.profile_json) {
      try {
        const parsed = localizePlayerProfile(JSON.parse(cached.profile_json) as PlayerProfile, lang);
        return { mode: 'live', profile: parsed };
      } catch {
        // fall through
      }
    }
    return { mode: 'demo' };
  }

  try {
    const acc = await riotClient.getAccountByRiotId(region, gameName, tagLine);
    const puuid = acc.puuid;
    const resolvedId = `${acc.gameName}#${acc.tagLine}`;

    const [summRes, entriesRes, matchIdsRes] = await Promise.allSettled([
      riotClient.getSummonerByPuuid(region, puuid),
      riotClient.getLeagueEntriesByPuuid(region, puuid),
      riotClient.getMatchIdsByPuuid(region, puuid, 16),
    ]);

    const summoner = summRes.status === 'fulfilled' ? summRes.value : null;
    const entries = entriesRes.status === 'fulfilled' ? entriesRes.value : [];
    const matchIds = matchIdsRes.status === 'fulfilled' ? matchIdsRes.value.slice(0, 16) : [];

    const rankedEntry = entries.find((e) => e.queueType === 'RANKED_TFT') || entries[0];
    const queueMap = new Map((tftData.queues || []).map((q) => [q.id, q.name]));
    const tacMap = new Map((tftData.tacticians || []).map((t) => [t.id, t.icon]));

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
        lpDelta: LP_DELTA_BY_PLACE[Math.min(7, Math.max(0, me.placement - 1))],
        level: me.level || 8,
        timeAgo: formatTimeAgo(info.game_datetime, 'vi'),
        duration: `${durMin}:${durRem}`,
        queueType: queueMap.get(qId) || (qId === 1160 ? 'Double Up' : 'Xếp hạng'),
        queueId: qId,
        tacticianIcon: tacMap.get(tacId),
        compName: inferCompTitleFromUnits(meUnits, 'vi'),
        augments: Array.isArray(me.augments) ? me.augments : [],
        units: meUnits,
        damageDealt: me.total_damage_to_players || 0,
        goldLeft: me.gold_left || 0,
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

    const recentLpTrend: number[] = [];
    let cursorLp = lp;
    for (const p of placements) {
      recentLpTrend.unshift(cursorLp);
      cursorLp = Math.max(0, cursorLp - LP_DELTA_BY_PLACE[Math.min(7, Math.max(0, p - 1))]);
    }

    const profile: PlayerProfile = {
      riotId: resolvedId,
      puuid,
      profileIconUrl: summoner?.profileIconId
        ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/${summoner.profileIconId}.jpg`
        : undefined,
      region,
      tierName: tierVi,
      tierKey,
      lp,
      regionRank: lp >= 1000 ? 42 : 310,
      topPercent: lp >= 1000 ? 0.08 : 1.4,
      gamesPlayed: totalGames,
      avgPlace,
      top4Rate,
      winRate,
      recentPlacements: placements,
      recentLpTrend: recentLpTrend.length >= 2 ? recentLpTrend : [Math.max(0, lp - 20), lp],
      matches,
      source: 'live',
    };

    await upsertCachedPlayerRow(db, {
      region,
      riot_id_lower: riotIdLower,
      puuid,
      riot_id: resolvedId,
      tier: tierKey,
      lp,
      profile_json: JSON.stringify(profile),
      updated_at: now,
    });

    // No analytics rebuild here: the next cron sync folds these matches in (a rebuild per lookup is too heavy)

    return { mode: 'live', profile: localizePlayerProfile(profile, lang) };
  } catch (err) {
    if (cached?.profile_json) {
      try {
        const parsed = localizePlayerProfile(JSON.parse(cached.profile_json) as PlayerProfile, lang);
        return { mode: 'live', profile: parsed };
      } catch {
        // rethrow original error
      }
    }
    throw err;
  }
}

export const getPlayerProfileFromRiotOrCache = lookupOrFetchPlayerProfile;

/** puuid → "Name#TAG". Riot IDs rarely change, so a day-long in-memory cache is safe. */
const RIOT_ID_TTL_MS = 24 * 60 * 60 * 1000;
const LEADERBOARD_NAME_LOOKUPS = 30; // response is cached 10 min upstream, so ≤31 calls per refresh
const riotIdCache = new Map<string, { riotId: string; at: number }>();

function readCachedRiotId(puuid: string): string | null {
  const hit = riotIdCache.get(puuid);
  if (!hit) return null;
  if (Date.now() - hit.at > RIOT_ID_TTL_MS) {
    riotIdCache.delete(puuid);
    return null;
  }
  return hit.riotId;
}

export async function fetchRegionChallengerLeaderboard(
  riotClient: RiotApiClient,
  region: RegionCode
): Promise<{ mode: 'live' | 'demo'; entries?: LeaderboardEntry[] }> {
  if (!riotClient.hasValidKey) {
    return { mode: 'demo' };
  }

  let league: { entries: Array<{ puuid?: string; leaguePoints: number; wins: number; losses: number }> } | null = null;
  let tierLabel = 'Challenger';
  for (const [tierApi, label] of [
    ['challenger', 'Challenger'],
    ['grandmaster', 'Grandmaster'],
    ['master', 'Master'],
  ] as const) {
    try {
      const res = await riotClient.getLeagueByTier(region, tierApi);
      if (res.entries?.length > 0) {
        league = res;
        tierLabel = label;
        break;
      }
    } catch {
      // try next
    }
  }

  if (!league) {
    throw new Error(`Không thể tải BXH Thách Đấu ${region}.`);
  }

  const top30 = [...league.entries].sort((a, b) => b.leaguePoints - a.leaguePoints).slice(0, 30);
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
      const total = Math.max(1, e.wins + e.losses);
      return {
        rank: idx + 1,
        riotId,
        puuid: e.puuid,
        lp: e.leaguePoints,
        wins: e.wins,
        losses: e.losses,
        winRate: round1((e.wins / total) * 100),
        tierKey: tierLabel,
      };
    })
  );

  return { mode: 'live', entries };
}

