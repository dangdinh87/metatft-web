// Match/CDragon id resolution against the active set's dataset (the live set on the server and Worker)
import { getChampionArtForSet, tftData } from '../../data/gameData';
import type {
  Augment,
  Champion,
  ItemCategory,
  TftItem,
  TftSetDataset,
  TierRank,
  Trait,
} from '../../types/tft';

const CDRAGON_VI_URL = 'https://raw.communitydragon.org/latest/cdragon/tft/vi_vn.json';
const CDRAGON_EN_URL = 'https://raw.communitydragon.org/latest/cdragon/tft/en_us.json';

const LUX_FORM_UNIT_MAP: Record<string, { canonicalId: string; luxElement: string }> = {
  DA_Lux18_Blackthorn: { canonicalId: 'DA_Lux18_Base', luxElement: 'Gai Đen' },
  DA_Lux18_Blossom: { canonicalId: 'DA_Lux18_Base', luxElement: 'Hoa Linh' },
  DA_18_Lux_Coven: { canonicalId: 'DA_Lux18_Base', luxElement: 'Tiên Hắc Ám' },
  DA_18_Lux_Elderwood: { canonicalId: 'DA_Lux18_Base', luxElement: 'Thần Rừng' },
  DA_18_Lux_Fae: { canonicalId: 'DA_Lux18_Base', luxElement: 'Tiên Linh' },
  DA_18_Lux_Inferno: { canonicalId: 'DA_Lux18_Base', luxElement: 'Hỏa Ngục' },
  DA_18_Lux_Moonbeam: { canonicalId: 'DA_Lux18_Base', luxElement: 'Mặt Trăng' },
  DA_18_Lux_Primal: { canonicalId: 'DA_Lux18_Base', luxElement: 'Nguyên Sinh' },
  DA_18_Lux_Sunbeam: { canonicalId: 'DA_Lux18_Base', luxElement: 'Mặt Trời' },
};

/**
 * Ids Riot's ranked match API sends that differ from the dataset apiName (seen in live Set 19
 * games on 2026-12-02). Only applied when the target exists in the dataset being resolved against.
 */
const MATCH_UNIT_ALIASES: Record<string, string> = {
  DA_19_Ahri: 'DA_Ahri19',
  DA_Seraphine19_Indie: 'DA_SeraphineIndie19',
};
/** Seraphine's unique trait changes name as it levels up (Indie → Rising Star → Superstar) */
const MATCH_TRAIT_ALIASES: Record<string, string> = {
  DA_Seraphine19_RisingStarTrait: 'DA_Seraphine19_IndieTrait',
  DA_Seraphine19_SuperstarTrait: 'DA_Seraphine19_IndieTrait',
};

const NON_SHOP_SUMMON_PATTERN =
  /Minion|Clone|Summon|Dummy|Turret|Golem|ArmoryKey|MercenaryChest|Voidspawn|RiftHerald/i;

interface CDragonRawSet {
  number?: number;
  name?: string;
  mutator?: string;
  champions?: CDragonRawChampion[];
  traits?: CDragonRawTrait[];
  items?: string[];
  augments?: string[];
}

interface CDragonRawChampion {
  apiName?: string;
  name?: string;
  cost?: number;
  role?: string;
  traits?: string[];
  tileIcon?: string;
  squareIcon?: string;
  icon?: string;
  stats?: Record<string, number>;
  ability?: {
    name?: string;
    desc?: string;
    icon?: string;
    variables?: Array<{ name?: string; value?: number[] | number }>;
  };
}

interface CDragonRawTrait {
  apiName?: string;
  name?: string;
  desc?: string;
  icon?: string;
  effects?: Array<{ minUnits?: number; maxUnits?: number; style?: number }>;
}

interface CDragonRawItem {
  apiName?: string;
  name?: string;
  desc?: string | null;
  icon?: string;
  composition?: string[];
  effects?: Record<string, number>;
  isAugment?: boolean;
}

interface CDragonRootPayload {
  items?: CDragonRawItem[];
  setData?: CDragonRawSet[];
}

interface DatasetIndexes {
  champById: Map<string, Champion>;
  champLowerMap: Map<string, string>;
  itemById: Map<string, TftItem>;
  itemLowerMap: Map<string, string>;
  traitById: Map<string, Trait>;
  traitLookupMap: Map<string, string>;
}

const indexCache = new WeakMap<TftSetDataset, DatasetIndexes>();

let liveDatasetCache: { dataset: TftSetDataset; fetchedAt: number } | null = null;
let inflightLiveSync: Promise<TftSetDataset> | null = null;
const LIVE_CACHE_TTL_MS = 30 * 60 * 1000;

function getIndexes(ds: TftSetDataset): DatasetIndexes {
  const existing = indexCache.get(ds);
  if (existing) return existing;

  const champById = new Map<string, Champion>();
  const champLowerMap = new Map<string, string>();
  for (const c of ds.champions) {
    champById.set(c.apiName, c);
    champLowerMap.set(c.apiName.toLowerCase(), c.apiName);
  }

  const itemById = new Map<string, TftItem>();
  const itemLowerMap = new Map<string, string>();
  for (const it of ds.items) {
    itemById.set(it.apiName, it);
    itemLowerMap.set(it.apiName.toLowerCase(), it.apiName);
  }
  if (ds.itemAliases) {
    for (const [alias, canonical] of Object.entries(ds.itemAliases)) {
      const target = itemById.get(canonical);
      if (target) {
        if (!itemById.has(alias)) itemById.set(alias, target);
        itemLowerMap.set(alias.toLowerCase(), canonical);
      }
    }
  }

  const traitById = new Map<string, Trait>();
  const traitLookupMap = new Map<string, string>();
  for (const t of ds.traits) {
    traitById.set(t.apiName, t);
    traitLookupMap.set(t.apiName.toLowerCase(), t.apiName);
    traitLookupMap.set(t.name.toLowerCase(), t.apiName);
    if (t.nameEn) {
      traitLookupMap.set(t.nameEn.toLowerCase(), t.apiName);
    }
    const shortSuffix = t.apiName
      .replace(/^(DA_\d+_|DA_|TFT\d+_|Set\d+_)/i, '')
      .replace(/\d+$/g, '')
      .toLowerCase();
    if (shortSuffix && !traitLookupMap.has(shortSuffix)) {
      traitLookupMap.set(shortSuffix, t.apiName);
    }
  }

  const built: DatasetIndexes = {
    champById,
    champLowerMap,
    itemById,
    itemLowerMap,
    traitById,
    traitLookupMap,
  };
  indexCache.set(ds, built);
  return built;
}

export function getStaticDataset(): TftSetDataset {
  return tftData;
}

export function isSummonUnitId(rawUnitId: string, dataset: TftSetDataset = tftData): boolean {
  if (!rawUnitId) return true;
  if (LUX_FORM_UNIT_MAP[rawUnitId]) return false;
  const idx = getIndexes(dataset);
  const exact = idx.champById.get(rawUnitId);
  if (exact) return Boolean(exact.isSummon);
  const ci = idx.champLowerMap.get(rawUnitId.toLowerCase());
  if (ci) return Boolean(idx.champById.get(ci)?.isSummon);
  if (
    NON_SHOP_SUMMON_PATTERN.test(rawUnitId) ||
    rawUnitId.startsWith('TFT_') ||
    rawUnitId.startsWith('TFT9_')
  ) {
    return true;
  }
  return false;
}

export function resolveMatchUnitId(
  rawUnitId: string,
  dataset: TftSetDataset = tftData
): string {
  if (!rawUnitId) return '';
  const luxForm = LUX_FORM_UNIT_MAP[rawUnitId];
  if (luxForm) return luxForm.canonicalId;
  if (/Lux/i.test(rawUnitId) && rawUnitId !== 'DA_Lux18_Base') {
    const idx = getIndexes(dataset);
    if (idx.champById.has('DA_Lux18_Base')) return 'DA_Lux18_Base';
  }
  const idx = getIndexes(dataset);
  if (idx.champById.has(rawUnitId)) return rawUnitId;
  const alias = MATCH_UNIT_ALIASES[rawUnitId];
  if (alias && idx.champById.has(alias)) return alias;
  const ci = idx.champLowerMap.get(rawUnitId.toLowerCase());
  return ci ?? rawUnitId;
}

export function lookupMatchUnit(
  rawUnitId: string,
  dataset: TftSetDataset = tftData
): { canonicalId: string; champion?: Champion; isSummon: boolean; luxElement?: string } {
  const luxForm = LUX_FORM_UNIT_MAP[rawUnitId];
  const canonicalId = resolveMatchUnitId(rawUnitId, dataset);
  const idx = getIndexes(dataset);
  const champion = idx.champById.get(canonicalId);
  return {
    canonicalId,
    champion,
    isSummon: champion ? Boolean(champion.isSummon) : isSummonUnitId(rawUnitId, dataset),
    ...(luxForm ? { luxElement: luxForm.luxElement } : {}),
  };
}

export function resolveMatchItemId(
  rawItemId: string,
  dataset: TftSetDataset = tftData
): string {
  if (!rawItemId) return '';
  const directAlias = dataset.itemAliases?.[rawItemId];
  if (directAlias) return directAlias;

  const idx = getIndexes(dataset);
  if (idx.itemById.has(rawItemId)) {
    return idx.itemById.get(rawItemId)!.apiName;
  }

  const ci = idx.itemLowerMap.get(rawItemId.toLowerCase());
  if (ci) return ci;

  if (rawItemId.startsWith('DA_Component_')) {
    const compFallback = rawItemId.replace(/^DA_Component_/, 'TFT_Item_');
    if (idx.itemById.has(compFallback)) return compFallback;
  }

  return rawItemId;
}

export function lookupMatchItem(
  rawItemId: string,
  dataset: TftSetDataset = tftData
): TftItem | undefined {
  const canonical = resolveMatchItemId(rawItemId, dataset);
  return getIndexes(dataset).itemById.get(canonical);
}

export function resolveMatchTraitId(
  rawTraitId: string,
  dataset: TftSetDataset = tftData
): string {
  if (!rawTraitId) return '';
  const idx = getIndexes(dataset);
  if (idx.traitById.has(rawTraitId)) return rawTraitId;
  const alias = MATCH_TRAIT_ALIASES[rawTraitId];
  if (alias && idx.traitById.has(alias)) return alias;

  const lower = rawTraitId.toLowerCase();
  const direct = idx.traitLookupMap.get(lower);
  if (direct) return direct;

  const stripped = lower
    .replace(/^(da_\d+_|da_|tft\d+_|set\d+_)/i, '')
    .replace(/\d+$/g, '');
  return idx.traitLookupMap.get(stripped) ?? rawTraitId;
}

export function lookupMatchTrait(
  rawTraitId: string,
  dataset: TftSetDataset = tftData
): Trait | undefined {
  const canonical = resolveMatchTraitId(rawTraitId, dataset);
  return getIndexes(dataset).traitById.get(canonical);
}

function toPngUrl(rawPath?: string | null): string {
  if (
    !rawPath ||
    typeof rawPath !== 'string' ||
    rawPath.includes('{') ||
    /^(none|null)$/i.test(rawPath.trim()) ||
    !rawPath.includes('/')
  ) {
    return '';
  }
  return `https://raw.communitydragon.org/latest/game/${rawPath
    .toLowerCase()
    .replace(/\.(tex|dds)$/i, '.png')}`;
}

function stripTagsSimple(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/@[^@]+@/g, '')
    .replace(/%i:[^%]+%/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function detectActiveSet(
  setData: CDragonRawSet[] | undefined,
  preferredSetNumber?: number
): CDragonRawSet | undefined {
  if (!Array.isArray(setData) || setData.length === 0) return undefined;
  if (preferredSetNumber != null) {
    const exact = setData.find(
      (s) => s.number === preferredSetNumber && /^TFTSet\d+$/i.test(String(s.mutator || ''))
    );
    if (exact) return exact;
  }
  const mainSets = setData.filter(
    (s) =>
      typeof s.number === 'number' &&
      /^TFTSet\d+$/i.test(String(s.mutator || '')) &&
      Array.isArray(s.champions) &&
      s.champions.length >= 40
  );
  if (mainSets.length === 0) return setData[setData.length - 1];
  mainSets.sort((a, b) => (b.number ?? 0) - (a.number ?? 0));
  return mainSets[0];
}

function tierFromAvg(avg: number): TierRank {
  if (avg <= 4.08) return 'S';
  if (avg <= 4.35) return 'A';
  if (avg <= 4.62) return 'B';
  if (avg <= 4.85) return 'C';
  return 'D';
}

function buildDynamicSetDataset(
  setVi: CDragonRawSet,
  setEn: CDragonRawSet | undefined,
  itemsVi: CDragonRawItem[],
  itemsEn: CDragonRawItem[]
): TftSetDataset {
  const setNum = setVi.number ?? tftData.setNumber;
  // Live CDragon may still be on an OLDER set than the bundled dataset (Set 19 went live before
  // CDragon shipped it, from Riot's overview + PBE fill) — never downgrade. Rebuild for a newer
  // set, or for the same set when the bundled one is only provisional (official CDragon data wins).
  const sameSetButOfficial = setNum === tftData.setNumber && tftData.provisional;
  if (setNum <= tftData.setNumber && !sameSetButOfficial) {
    return {
      ...tftData,
      generatedAt: new Date().toISOString(),
    };
  }

  const enTraitMap = new Map<string, CDragonRawTrait>();
  for (const t of setEn?.traits || []) {
    if (t.apiName) enTraitMap.set(t.apiName, t);
  }
  const enChampMap = new Map<string, CDragonRawChampion>();
  for (const c of setEn?.champions || []) {
    if (c.apiName) enChampMap.set(c.apiName, c);
  }
  const viItemMap = new Map<string, CDragonRawItem>();
  for (const it of itemsVi) {
    if (it.apiName) viItemMap.set(it.apiName, it);
  }
  const enItemMap = new Map<string, CDragonRawItem>();
  for (const it of itemsEn) {
    if (it.apiName) enItemMap.set(it.apiName, it);
  }

  const traits: Trait[] = [];
  const traitViToEn = new Map<string, string>();
  for (const t of setVi.traits || []) {
    if (!t.apiName || !t.name) continue;
    const effects = (t.effects || [])
      .filter((e) => typeof e.minUnits === 'number' && e.minUnits >= 1)
      .map((e) => ({
        minUnits: e.minUnits!,
        maxUnits: typeof e.maxUnits === 'number' ? e.maxUnits : 25,
        style: typeof e.style === 'number' ? e.style : 1,
      }));
    if (effects.length === 0) continue;
    const tEn = enTraitMap.get(t.apiName);
    const nameEn = tEn?.name?.trim() || t.name;
    traitViToEn.set(t.name, nameEn);
    traits.push({
      apiName: t.apiName,
      name: t.name,
      nameEn,
      desc: stripTagsSimple(t.desc),
      descEn: stripTagsSimple(tEn?.desc) || stripTagsSimple(t.desc),
      icon: toPngUrl(t.icon),
      effects,
    });
  }

  const items: TftItem[] = [];
  for (const itemId of setVi.items || []) {
    const it = viItemMap.get(itemId);
    if (!it?.apiName || !it.name || !it.icon || it.isAugment) continue;
    const itEn = enItemMap.get(itemId);
    const comp = Array.isArray(it.composition) ? it.composition : [];
    const category: ItemCategory = itemId.includes('Emblem')
      ? 'emblem'
      : itemId.includes('Radiant')
        ? 'radiant'
        : itemId.includes('Artifact')
          ? 'artifact'
          : comp.length === 2
            ? 'craftable'
            : 'component';
    items.push({
      apiName: itemId,
      name: it.name.trim(),
      nameEn: (itEn?.name || it.name).trim(),
      desc: stripTagsSimple(it.desc),
      descEn: stripTagsSimple(itEn?.desc) || stripTagsSimple(it.desc),
      icon: toPngUrl(it.icon),
      category,
      composition: comp,
      effects: it.effects || {},
      avgPlace: 4.25,
      winRate: 13.5,
      pickRate: 1.5,
      tier: tierFromAvg(4.25),
    });
  }

  const champions: Champion[] = [];
  for (const c of setVi.champions || []) {
    if (!c.apiName || !c.name) continue;
    const cost = typeof c.cost === 'number' ? c.cost : 1;
    const champTraits = Array.isArray(c.traits) ? c.traits : [];
    const isSummon =
      cost < 1 ||
      cost > 5 ||
      champTraits.length === 0 ||
      NON_SHOP_SUMMON_PATTERN.test(c.apiName);
    if (isSummon) continue;

    const cEn = enChampMap.get(c.apiName);
    champions.push({
      apiName: c.apiName,
      name: c.name,
      nameEn: (cEn?.name || c.name).trim(),
      cost,
      slots: 1,
      traits: champTraits,
      traitsEn: champTraits.map((tv, i) => traitViToEn.get(tv) || cEn?.traits?.[i] || tv),
      role: c.role || 'APCaster',
      roleLabel: 'Chủ lực',
      roleLabelEn: 'Carry',
      isSummon: false,
      tileIcon: getChampionArtForSet(setNum, c.apiName, 'portrait'),
      squareIcon: getChampionArtForSet(setNum, c.apiName, 'square'),
      splashIcon: getChampionArtForSet(setNum, c.apiName, 'splash'),
      stats: {
        armor: Math.round(c.stats?.armor ?? 30),
        attackSpeed: Number((c.stats?.attackSpeed ?? 0.7).toFixed(2)),
        critChance: Number((c.stats?.critChance ?? 0.25).toFixed(2)),
        critMultiplier: Number((c.stats?.critMultiplier ?? 1.4).toFixed(2)),
        damage: Math.round(c.stats?.damage ?? 50),
        hp: Math.round(c.stats?.hp ?? 650),
        initialMana: Math.round(c.stats?.initialMana ?? 0),
        magicResist: Math.round(c.stats?.magicResist ?? 30),
        mana: Math.round(c.stats?.mana ?? 70),
        range: Math.round(c.stats?.range ?? 1),
      },
      ability: {
        name: c.ability?.name || 'Kỹ năng',
        desc: stripTagsSimple(c.ability?.desc),
        nameEn: cEn?.ability?.name || c.ability?.name || 'Ability',
        descEn: stripTagsSimple(cEn?.ability?.desc) || stripTagsSimple(c.ability?.desc),
        icon: toPngUrl(c.ability?.icon),
      },
      avgPlace: 4.3,
      winRate: 13.0,
      top4Rate: 51.5,
      pickRate: 14.0,
      tier: 'B',
      recommendedItems: [],
    });
  }

  const augments: Augment[] = [];
  for (const augId of setVi.augments || []) {
    const a = viItemMap.get(augId);
    if (!a?.name || !a.icon) continue;
    const aEn = enItemMap.get(augId);
    augments.push({
      apiName: augId,
      name: a.name.trim(),
      nameEn: (aEn?.name || a.name).trim(),
      desc: stripTagsSimple(a.desc),
      descEn: stripTagsSimple(aEn?.desc) || stripTagsSimple(a.desc),
      icon: toPngUrl(a.icon),
      tierLevel: 2,
      tierRank: 'B',
      avgPlace: 4.3,
      top4Rate: 51.0,
      winRate: 13.0,
      pickRate: 3.5,
    });
  }

  return {
    ...tftData,
    setNumber: setNum,
    setName: setVi.name ? `Mùa ${setNum}: ${setVi.name}` : `Mùa ${setNum}`,
    setNameEn: setEn?.name ? `Set ${setNum}: ${setEn.name}` : `Set ${setNum}`,
    patchLabel: `Mùa ${setNum} Live`,
    patchLabelEn: `Set ${setNum} Live`,
    generatedAt: new Date().toISOString(),
    champions,
    traits,
    items: items.length > 0 ? items : tftData.items,
    augments: augments.length > 0 ? augments : tftData.augments,
  };
}

export async function fetchLiveCDragonSet(options?: {
  timeoutMs?: number;
  forceRefresh?: boolean;
  preferredSetNumber?: number;
}): Promise<TftSetDataset> {
  const now = Date.now();
  if (
    !options?.forceRefresh &&
    liveDatasetCache &&
    now - liveDatasetCache.fetchedAt < LIVE_CACHE_TTL_MS
  ) {
    return liveDatasetCache.dataset;
  }

  if (inflightLiveSync && !options?.forceRefresh) {
    return inflightLiveSync;
  }

  const timeoutMs = options?.timeoutMs ?? 6000;

  inflightLiveSync = (async () => {
    try {
      const [viRes, enRes] = await Promise.all([
        fetch(CDRAGON_VI_URL, {
          headers: { 'User-Agent': 'MetaTFT-EdgeSync/2.0' },
          signal: AbortSignal.timeout(timeoutMs),
        }),
        fetch(CDRAGON_EN_URL, {
          headers: { 'User-Agent': 'MetaTFT-EdgeSync/2.0' },
          signal: AbortSignal.timeout(timeoutMs),
        }),
      ]);

      if (!viRes.ok || !enRes.ok) {
        return tftData;
      }

      const [viPayload, enPayload] = (await Promise.all([
        viRes.json(),
        enRes.json(),
      ])) as [CDragonRootPayload, CDragonRootPayload];

      const activeVi = detectActiveSet(viPayload.setData, options?.preferredSetNumber);
      if (!activeVi) {
        return tftData;
      }
      const activeEn = enPayload.setData?.find((s) => s.mutator === activeVi.mutator);
      const synced = buildDynamicSetDataset(
        activeVi,
        activeEn,
        viPayload.items || [],
        enPayload.items || []
      );
      liveDatasetCache = { dataset: synced, fetchedAt: Date.now() };
      return synced;
    } catch {
      // Instant fallback to bundled dataset on edge Workers or offline environments
      return tftData;
    } finally {
      inflightLiveSync = null;
    }
  })();

  return inflightLiveSync;
}
