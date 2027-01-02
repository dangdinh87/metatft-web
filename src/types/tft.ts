import type { CompContest } from '../lib/clustering/lobby-signals';
/** 'S+' is never computed from stats: only a comp the owner adds by hand (`MetaComp.curated`) carries it. */
export type TierRank = 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';

export type RegionCode = 'VN2' | 'KR' | 'NA1' | 'EUW1' | 'OC1' | 'JP1';

/** Region for aggregated stats: one server, or GLOBAL = every crawled server pooled (the default view) */
export type StatsRegion = RegionCode | 'GLOBAL';

/** Real Riot server behind a stats region (player lookups, ladders): GLOBAL falls back to Vietnam */
export function toServerRegion(region: StatsRegion): RegionCode {
  return region === 'GLOBAL' ? 'VN2' : region;
}

/** The site's home server: page URLs leave `?region=` out for it */
export const DEFAULT_URL_REGION: StatsRegion = 'VN2';

/**
 * `?region=` value for a page URL: none for VN2 (the default), `all` for every server pooled,
 * else the server code. Old links with `region=GLOBAL` still parse via {@link regionFromUrlParam}.
 */
export function regionToUrlParam(region: StatsRegion): string | null {
  if (region === DEFAULT_URL_REGION) return null;
  return region === 'GLOBAL' ? 'all' : region;
}

/** Every server the site crawls, in display order. Lives here (not in riot/client) so browser code can use it. */
export const REGION_CODES: readonly RegionCode[] = ['VN2', 'KR', 'NA1', 'EUW1', 'OC1', 'JP1'];

/** Inverse of {@link regionToUrlParam}; null when the value is missing or not a known region. */
export function regionFromUrlParam(raw: string | null | undefined): StatsRegion | null {
  const upper = (raw || '').trim().toUpperCase();
  if (!upper) return null;
  if (upper === 'ALL' || upper === 'GLOBAL') return 'GLOBAL';
  return (REGION_CODES as readonly string[]).includes(upper) ? (upper as RegionCode) : null;
}

export interface ChampionStats {
  armor: number;
  attackSpeed: number;
  critChance: number;
  critMultiplier: number;
  damage: number;
  hp: number;
  initialMana: number;
  magicResist: number;
  mana: number;
  range: number;
}

export interface ChampionAbility {
  name: string;
  desc: string;
  nameEn?: string;
  descEn?: string;
  icon: string;
  /** Riot's export has no ability variables for this unit, so the text lacks its numbers. */
  valuesMissing?: boolean;
}

export interface Champion {
  apiName: string;
  /** Presentation variant only when the source models one separately from the champion API ID. */
  variantId?: string;
  name: string;
  nameEn?: string;
  cost: number;
  slots?: number;
  traits: string[];
  traitsEn?: string[];
  role: string;
  roleLabel?: string;
  roleLabelEn?: string;
  isSummon?: boolean;
  teamPlannerCode?: number;
  tileIcon: string;
  squareIcon: string;
  splashIcon: string;
  stats: ChampionStats;
  ability: ChampionAbility;
  avgPlace: number;
  winRate: number;
  top4Rate: number;
  pickRate: number;
  tier: TierRank;
  recommendedItems: string[];
  /** Set 19+ unlockable units: in-game quest required before they appear in shop */
  unlockCondition?: string;
  unlockConditionEn?: string;
}

export interface TraitEffect {
  minUnits: number;
  maxUnits: number;
  style: number; // 1=Bronze, 3=Silver, 4=Unique, 5=Gold, 6=Prismatic
  /** Tier granted only by a quest (Set 19 Prismatic Quests), never by unit count. */
  questOnly?: boolean;
}

export interface Trait {
  apiName: string;
  /** Set 19: apiName of the Prismatic Tour augment whose quest unlocks this trait's Prismatic tier (Riot text). */
  prismaticQuest?: string;
  name: string;
  nameEn?: string;
  desc: string;
  descEn?: string;
  icon: string;
  effects: TraitEffect[];
  /** Origin (band) vs class, when the source data provides it (Set 19+) */
  kind?: 'origin' | 'class';
}

export type ItemCategory = 'component' | 'craftable' | 'emblem' | 'radiant' | 'artifact';

export interface TftItem {
  apiName: string;
  name: string;
  nameEn?: string;
  desc: string;
  descEn?: string;
  icon: string;
  category: ItemCategory;
  composition: string[];
  emblemTraitName?: string;
  emblemTraitNameEn?: string;
  effects: Record<string, number>;
  avgPlace: number;
  winRate: number;
  pickRate: number;
  tier: TierRank;
}

export interface Augment {
  apiName: string;
  name: string;
  nameEn?: string;
  desc: string;
  descEn?: string;
  icon: string;
  /** No official art yet: icon is the neutral "?" tile (/tft/augment-unknown.svg) */
  iconPending?: boolean;
  tierLevel: 1 | 2 | 3; // 1=Silver, 2=Gold, 3=Prismatic
  tierRank: TierRank;
  category?: 'Kinh tế' | 'Trang bị' | 'Giao tranh' | 'Tộc/Hệ';
  categoryEn?: 'Economy' | 'Items' | 'Combat' | 'Traits' | string;
  stages?: ('2-1' | '3-2' | '4-2')[];
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  pickRate: number;
}

export interface TftWisp {
  apiName: string;
  name: string;
  nameEn?: string;
  cost: number;
  desc: string;
  descEn?: string;
  upgradeDesc?: string;
  upgradeDescEn?: string;
  icon: string;
  category: 'economy' | 'combat' | 'summon';
  tier: TierRank;
}

export interface TftPortal {
  apiName: string;
  name: string;
  nameEn?: string;
  desc: string;
  descEn?: string;
  icon: string;
}

export interface TftCosmetic {
  id: string;
  name: string;
  tier?: string;
  icon: string;
}

export interface TftQueueInfo {
  id: number;
  name: string;
  queueType: string;
  icon: string;
}

export interface TftSetDataset {
  setNumber: number;
  setName: string;
  setNameEn?: string;
  patchLabel: string;
  patchLabelEn?: string;
  ddragonVersion: string;
  /** true when built before official Riot data exists (see scripts/build-set19-provisional.mjs) */
  provisional?: boolean;
  /** Provisional set whose bundled numbers come from PBE games (owner-approved, until ranked data lands) */
  pbeStats?: boolean;
  dataSources?: string[];
  luxForms: string[];
  luxFormsEn?: string[];
  generatedAt: string;
  itemAliases?: Record<string, string>;
  champions: Champion[];
  traits: Trait[];
  items: TftItem[];
  augments: Augment[];
  wisps: TftWisp[];
  portals: TftPortal[];
  regalia: Record<string, string>;
  tacticians: TftCosmetic[];
  arenas: TftCosmetic[];
  queues: TftQueueInfo[];
}

export interface BoardUnit {
  champId: string;
  row: number; // 0..3
  col: number; // 0..6
  stars: 1 | 2 | 3;
  items: string[]; // up to 3 item apiNames
  luxElement?: string;
}

export interface ActiveTrait {
  trait: Trait;
  count: number;
  style: number; // 0 if inactive, 1/3/4/5/6 if active
  nextBreakpoint: number | null;
  currentMin: number;
}

export type PlaystyleTag =
  | 'Fast 8'
  | 'Fast 9'
  | 'Slow Roll 8'
  | 'Slow Roll 7'
  | 'Slow Roll 6'
  | 'Slow Roll 5'
  | 'Standard';

export interface ItemComboStat {
  items: string[];
  games: number;
  avgPlace: number;
  placeDelta: number;
}

export interface UnitStarStat {
  stars: 1 | 2 | 3;
  rate: number;
  avgPlace: number;
}

export interface HexHeatPoint {
  row: number;
  col: number;
  champId: string;
  frequency: number;
  avgPlace: number;
}

/** A unit's share of a comp's observed boards, in % (0-100) */
export interface UnitPresence {
  champId: string;
  share: number;
  /** The comp's avg place on the boards that field this unit (absent: under UNIT_MIN_BOARDS of them) */
  avgPlace?: number;
  /** avgPlace minus the comp's avg place: negative = the comp places better with this unit */
  placeDelta?: number;
}

/** A comp's avg place on the latest patch against the patch before it (same comp, same analysis window) */
export interface CompPatchTrend {
  patch: string;
  prevPatch: string;
  avgPlace: number;
  prevAvgPlace: number;
  /** avgPlace - prevAvgPlace: negative means the comp places higher than on the previous patch */
  delta: number;
  /** Boards behind each side (absent on payloads built before 16/12/2026): a trend is only shown when the gap
   *  beats placement noise for these counts (isRealPatchTrend) */
  games?: number;
  prevGames?: number;
}

/** A unit wearing an item on a comp's analysed boards. */
export interface ItemHolder {
  champId: string;
  /** Boards where this unit wears the item */
  games: number;
}

/** A unit wearing an emblem on a comp's analysed boards (src/lib/clustering/emblem-use.ts) */
export interface EmblemUseHolder {
  /** Champion apiName, as in `units[].champId` */
  unitId: string;
  /** Copies of the emblem this unit wore in the sample */
  copies: number;
  /** The unit's most common full build (3 items) holding the emblem, emblem included; absent when no build is common */
  items?: string[];
}

/**
 * How often a comp's boards carry one emblem and who wears it (Emblem Lab, drawer "Ấn hay ghép").
 * Two sample kinds count differently: the newest-boards sample counts boards with ≥ 1 copy ('board'); the
 * per-day detail totals only keep each unit's build, so a board with two copies counts twice ('copy', and
 * `boards` = `copies` there).
 */
export interface EmblemUse {
  /** Canonical emblem apiName (DA_..._Emblem) */
  itemId: string;
  /** Boards of the comp with ≥ 1 copy ('board'); copies on the 'copy' path */
  boards: number;
  /** Copies of the emblem over all its holders */
  copies: number;
  countedBy: 'board' | 'copy';
  /** `boards` / the comp's analysed boards (0..1) */
  share: number;
  /** Top 4 by copies, no share floor (readers pick their own) */
  holders: EmblemUseHolder[];
}

/** One artifact a comp's boards carry more often than the average board (src/lib/clustering/artifact-use.ts) */
export interface ArtifactUse {
  itemId: string;
  /** Boards of the comp carrying it, in the newest-boards sample */
  boards: number;
  /** `boards` over the comp's boards in that sample (0..1) */
  share: number;
  /** How many times the average board's rate, pulled toward 1 on small counts */
  lift: number;
  /** Units wearing it, most boards first; empty when no unit has a quarter of them */
  holders: ItemHolder[];
}

export interface MetaComp {
  id: string;
  /**
   * Stored clusters folded into this comp (comp_day_stats cluster ids), when they are not just `id`: a free rank
   * pick (src/lib/rank-set.ts) re-reads the comp's totals for its own levels and must sum the same clusters.
   */
  clusterIds?: string[];
  name: string;
  nameEn?: string;
  subtitle: string;
  subtitleEn?: string;
  tier: TierRank;
  /** Added by the site owner (src/data/curated-comps-set19.json): its tier is locked (S+) and live stats
   *  never drop it from the list, even before any ranked board matches it. */
  curated?: boolean;
  /** S+ from the daily pick (our numbers + public tier-list consensus, src/lib/consensus); set at read time */
  consensusPick?: boolean;
  /** Ids of variant comps folded into this one at read time (src/lib/consensus/archetype-merge.ts); their
   *  pages and links resolve here */
  mergedIds?: string[];
  /** Tier rose / fell since yesterday's 06:00 snapshot (src/lib/stats/tier-history.ts); set at read time */
  tierMove?: 'up' | 'down';
  playstyle: PlaystyleTag;
  difficulty: 'Dễ' | 'Trung bình' | 'Khó';
  contested?: 'Cao' | 'Trung bình' | 'Thấp';
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  pickRate: number;
  units: BoardUnit[];
  earlyUnits: string[];
  carouselPriority: string[];
  bestAugments: string[];
  whenToPlay?: string[];
  guide: string[];
  tags: string[];
  gamesSampled?: number;
  placeHist?: number[];
  bisDeltas?: Record<string, ItemComboStat[]>;
  /** Final levels players end this comp at (share + avg place) and the most common lineups at each;
   *  observed only (src/lib/clustering/level-boards.ts) */
  levelBoards?: import('../lib/clustering/level-boards').LevelBoardStat[];
  /** Boards in the analysed sample behind bisDeltas / levelBoards (gamesSampled may be the larger
   *  recency-weighted season total, so per-build shares must divide by this one) */
  analysedBoards?: number;
  /**
   * 'GLOBAL' when the detail blocks (stars, builds, items) come from every server pooled, because this
   * server alone had too few boards of the comp (meta-engine, DETAIL_MIN_BOARDS).
   */
  detailScope?: 'GLOBAL';
  /**
   * Items on the analysed boards: boards holding each, average placement with it, and who wears it
   * (`holders`: the units carrying it, most boards first; absent on snapshots built before 12/12/2026).
   */
  itemDeltas?: Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number; holders?: ItemHolder[] }>;
  /**
   * Every emblem of the live set worn on enough of the analysed boards, most used first. `[]` = measured and
   * none qualifies; absent = not measured (payloads built before 21/12/2026, or the count failed).
   */
  emblemUse?: EmblemUse[];
  /** Artifacts the comp's boards carry clearly more often than the average board, biggest lift first (artifact-use.ts) */
  artifactUse?: ArtifactUse[];
  starRates?: Record<string, UnitStarStat[]>;
  /** Units on at least 80% of the comp's observed boards, most common first. Absent without a reliable sample */
  coreUnits?: UnitPresence[];
  /** Units on 30-80% of them. Absent without a reliable sample */
  flexUnits?: UnitPresence[];
  /** Units on 10-30% of the boards, with their avg place (MetaTFT's unit options). Absent without a reliable sample */
  optionUnits?: UnitPresence[];
  /** From the comp's lobbies: how often another player plays it too, and its avg place then vs alone */
  contestStats?: CompContest;
  /** Only when two patches both have a reliable sample for this comp */
  patchTrend?: CompPatchTrend;
  hexHeatmap?: HexHeatPoint[];
  updatedAt?: string;
  isLiveClustered?: boolean;
  /** Live rates still blended with the bundled PBE rates (provisional set with pbeStats) */
  pbeBlended?: boolean;
  /** Too few ranked boards for the stats to be trusted — UI should de-emphasise and say so */
  lowSample?: boolean;
  /**
   * "Bài dị": an off-meta comp the owner adds by hand (src/data/offbeat-comps-set19.json). Listed in its
   * own block above the tier list, never ranked: `tier` and the rates are placeholders no page shows.
   */
  offbeat?: {
    hook: string;
    hookEn: string;
    /** Live patch it was added on ("19.1"): listed during that patch only, hidden once a newer one is live. */
    addedPatch: string;
    /** When it went up (Vietnam time, "YYYY-MM-DDTHH:mm", the TikTok post time when there is a video): shown
     *  on the /bai-di page and drives its newest/oldest sort. */
    addedAt?: string;
    /** The comp's tell (carry + its key item): its live item stats are shown when the API has them. */
    signature?: { unit: string; item: string };
    /** Our own TikTok guide video for this comp (@metatft.cc) */
    videoUrl?: string;
    /** The same guide on our Facebook Page Metatft.cc (reel link); every bài dị from 10/12/2026 has one */
    fbUrl?: string;
    /** How to get there: hand-written, every bài dị has one (test-comp-stage-boards). */
    opening?: OffbeatOpening;
    /** Units to add past the lineup, most wanted first */
    capUnits?: string[];
  };
}

/**
 * The early game of a bài dị (owner 31/12/2026: "cần hướng dẫn user def đầu game, user ko biết đầu game chơi gì"):
 * its board at each level below the final one and what to do stage by stage.
 */
export interface OffbeatOpening {
  /** Who holds the carry's / main tank's items until they are on the board: the first one present does */
  carry: string[];
  tank: string[];
  /** Whose items `carry` holds when it is not the comp's first carry (Samira keeps Jhin's, not Vladimir's) */
  carryOf?: string;
  /** An item `from` holds until `to` joins the board, then passes on (Malzahar's Blue Buff goes to Baron) */
  handOver?: { item: string; from: string; to: string };
  /** Carousel order the stage steps ask for, when the early holder builds other items than the comp's carry (Jinx's, not Nunu's) */
  carousel?: string[];
  boards: Array<{ level: number; units: string[] }>;
  steps: Array<{ stage: number; vi: string; en: string }>;
}

export type StatsEntityType = 'units' | 'items' | 'traits' | 'augments';

export interface EntityStatRow {
  id: string;
  entityType: StatsEntityType;
  tier: TierRank;
  games: number;
  avgPlace: number;
  placeDelta: number;
  top4Rate: number;
  winRate: number;
  pickRate: number;
  placeHist: number[];
  topPairings: Array<{ id: string; delta: number; avgPlace: number; games: number }>;
  cost?: number;
  category?: string;
}

export interface MetaSyncStatus {
  region: StatsRegion;
  matchesSampled: number;
  participantsSampled: number;
  lastSyncAt: string | null;
  patchLabel: string;
  setNumber: number;
  isSyncing: boolean;
  source: 'live-sqlite' | 'bootstrap';
  /** Ranked matches of the current set stored for this region (all time) — matchesSampled is the analysed window */
  matchesTotal?: number;
  /**
   * Days behind the headline numbers (avg place, Top 4, tiers): 3 once the recency-weighted running
   * totals have caught up (newer games weigh more: the weight halves every day, games before the
   * latest balance mid-patch count a quarter), with matchesSampled the games of those days; before that
   * the 7-day board window. null = whole set (not enough recent matches yet). Detail blocks read a
   * smaller sample of recent boards (analysedBoards).
   */
  windowDays?: number | null;
  /** windowDays is the recency-weighted window (both are 7 days: the number alone cannot tell them apart) */
  weightedWindow?: boolean;
  /** Ladder players (Master+) the crawler rotates through */
  ladderPlayers?: number;
  /** Last crawl problem (e.g. expired Riot key), null when healthy */
  lastError?: string | null;
  /**
   * Highest ladder tier anyone has reached this season (RANK_LEVEL, 1 = Iron … 10 = Challenger), from the
   * crawler's roster. Rank brackets above it have no real games yet; the rank picker greys them out.
   */
  topRankLevel?: number;
  /**
   * /api/tft/comps only: when each rank bracket of this region last rebuilt (ISO, keys 'ALL', 'MASTER'…).
   * The rank picker marks the stale ones (audit P1-6).
   */
  bracketBuiltAt?: Partial<Record<string, string>>;
}

export interface SavedComp {
  id: string;
  name: string;
  updatedAt: string;
  units: BoardUnit[];
}

export interface LobbyParticipant {
  placement: number;
  riotId: string;
  puuid?: string;
  level: number;
  goldLeft: number;
  damageDealt: number;
  augments: string[];
  units: BoardUnit[];
  isMe?: boolean;
  /** Round the player went out in, as Riot counts it (5 = stage 2-1); absent in profiles cached before it was stored */
  lastRound?: number;
}

export interface MatchParticipant {
  matchId?: string;
  placement: number;
  /** Riot's match API has no LP change: only set when known, never estimated from placement. */
  lpDelta?: number;
  level: number;
  timeAgo: string;
  duration: string;
  queueType: 'Xếp hạng' | 'Thường' | 'Double Up' | string;
  queueId?: number;
  /** TFT set the game was played in (Riot's info.tft_set_number); absent in profiles cached before it was stored */
  setNumber?: number;
  tacticianIcon?: string;
  compName: string;
  augments: string[];
  units: BoardUnit[];
  damageDealt: number;
  goldLeft: number;
  /** Same as LobbyParticipant.lastRound */
  lastRound?: number;
  lobby?: LobbyParticipant[];
}

export interface PlayerProfile {
  riotId: string;
  puuid?: string;
  profileIconUrl?: string;
  region: RegionCode;
  tierName: string;
  tierKey?: string;
  lp: number;
  /** Only when a real ladder position is known (never estimated). */
  regionRank?: number;
  topPercent?: number;
  gamesPlayed: number;
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  recentPlacements: number[];
  /** Only from real LP snapshots; RankHistoryChart reads rank_snapshots instead. */
  recentLpTrend?: number[];
  matches: MatchParticipant[];
  source?: 'live' | 'demo';
  /** Served from the site's own copy because Riot could not be reached (e.g. expired key) */
  stale?: boolean;
  /** When the served copy was built (ms epoch); set together with stale */
  dataUpdatedAt?: number;
}

export interface LeaderboardEntry {
  rank: number;
  riotId: string;
  puuid?: string;
  lp: number;
  wins: number;
  losses: number;
  winRate: number;
  tierKey: string;
  /** I–IV for sub-Master rows (early-season ladder) */
  division?: string;
  /** Riot profile icon id; image from CommunityDragon profile-icons */
  profileIconId?: number;
}

export interface SpotAnalysisRequest {
  imageBase64?: string;
  mimeType?: string;
  spot: {
    stage: string;
    level: number;
    gold: number;
    hp: number;
    components: string[];
    currentChamps: string[];
    notes?: string;
  };
}

export interface SpotAnalysisResult {
  source: 'gemini-4-hydrogen' | 'heuristic-set18';
  boardDiagnosis: string;
  tempoCall: {
    action: 'ROLL' | 'LEVEL' | 'ECON';
    headline: string;
    reason: string;
  };
  slamRecommendations: {
    itemApiName: string;
    itemName: string;
    componentsUsed: [string, string];
    holderSuggestion: string;
    reason: string;
  }[];
  pivotLines: {
    compId: string;
    compName: string;
    tier: TierRank;
    matchScore: number;
    reason: string;
  }[];
  extractedFromImage?: {
    detectedStage?: string;
    detectedGold?: number;
    detectedHp?: number;
    detectedLevel?: number;
    summary?: string;
  };
}

export interface RadarScores {
  economy: number;
  itemization: number;
  flexibility: number;
  tempo: number;
  endgame: number;
}

export interface LeakFinderResult {
  source: 'gemini-4-hydrogen' | 'heuristic-set18';
  headline: string;
  radar: RadarScores;
  leaks: {
    severity: 'CAO' | 'TRUNG BÌNH' | 'TỐT';
    title: string;
    evidence: string;
    fix: string;
    /** Which weakness, with its numbers: the page writes it in its own language (leak-text.ts) */
    kind?: 'gold' | 'utility' | 'pool';
    numbers?: Record<string, number>;
  }[];
  strongestStyle: string;
}
