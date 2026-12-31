// Datasets for every set in set-registry.ts. The active one is picked at load (browser → /pbe,
// ?set=, saved choice or live set; server and Worker → always the live set) and can be switched
// in place in the browser.
// Set 19 is PROVISIONAL (PBE) until official Riot data ships (regenerate: `npm run build-set19`).
// Bundles load per set (set-datasets.ts): the live set is in the first bundle, others on demand.
import { ACTIVE_SET_NUMBER, LIVE_SET_NUMBER, SETS, onActiveSetChange } from './set-registry';
import { loadSetBundle, loadedSetBundle } from './set-datasets';
import localArt from './local-art.json';
import { CHAMPION_PLACEHOLDER, resolveChampionAsset, type ChampionArtKind, type ChampionAssetRequest } from '../lib/champion-assets/registry';
import type {
  ActiveTrait,
  Augment,
  BoardUnit,
  Champion,
  TftItem,
  TftPortal,
  TftQueueInfo,
  TftSetDataset,
  TftWisp,
  Trait,
} from '../types/tft';

const assetDatasets = new WeakMap<TftSetDataset, TftSetDataset>();
const variantsByDataset = new WeakMap<TftSetDataset, Map<string, string>>();

export function championArtRequestForSet(setNumber: number, apiId: string, kind: ChampionArtKind, variantId?: string, patch?: string): ChampionAssetRequest | undefined {
  const set = SETS.find(entry => entry.setNumber === setNumber);
  if (!set) return undefined;
  const source = loadedSetBundle(setNumber)?.data;
  const isPbe = set.status === 'pbe';
  const sourcePatch = source && (assetDatasets.get(source) ?? source).patchLabel.match(/\d+\.\d+[a-z]?/i)?.[0];
  let variants = source && variantsByDataset.get(source);
  if (source && !variants) {
    variants = new Map(source.champions.flatMap(unit => unit.variantId ? [[unit.apiName, unit.variantId]] as const : []));
    variantsByDataset.set(source, variants);
  }
  return {
    setNumber, patch: patch ?? sourcePatch ?? set.patch, channel: isPbe ? 'pbe' : 'live', apiId, variantId: variantId ?? variants?.get(apiId), kind,
    allowPbePreview: isPbe || source?.provisional === true,
  };
}

export function getChampionArtRecordForSet(setNumber: number, apiId: string, kind: ChampionArtKind, variantId?: string, patch?: string) {
  const request = championArtRequestForSet(setNumber, apiId, kind, variantId, patch);
  if (!request) return undefined;
  // Sets synced before the hero kind existed (Set 18) only carry the shop splash: use that.
  return resolveChampionAsset(request) ?? (kind === 'hero' ? resolveChampionAsset({ ...request, kind: 'splash' }) : undefined);
}

export function getChampionArtForSet(setNumber: number, apiId: string, kind: ChampionArtKind, variantId?: string, patch?: string) {
  return getChampionArtRecordForSet(setNumber, apiId, kind, variantId, patch)?.url ?? CHAMPION_PLACEHOLDER;
}

export function getChampionArtRecord(apiId: string, kind: ChampionArtKind, variantId?: string) {
  return getChampionArtRecordForSet(ACTIVE_SET_NUMBER, apiId, kind, variantId);
}

export function getChampionArt(apiId: string, kind: ChampionArtKind, variantId?: string) {
  return getChampionArtForSet(ACTIVE_SET_NUMBER, apiId, kind, variantId);
}

function championImages(setNumber: number, patch: string | undefined, champion: Champion) {
  const image = (kind: ChampionArtKind) => patch
    ? getChampionArtForSet(setNumber, champion.apiName, kind, champion.variantId, patch)
    : CHAMPION_PLACEHOLDER;
  return { tileIcon: image('portrait'), squareIcon: image('square'), splashIcon: image('splash') };
}

/** Returns a loaded dataset with safe art projected for legacy readers of the Champion fields. */
export function datasetForSet(setNumber: number): TftSetDataset | undefined {
  const raw = loadedSetBundle(setNumber)?.data;
  if (!raw) return undefined;
  const existing = assetDatasets.get(raw);
  if (existing) return existing;
  const patch = raw.patchLabel.match(/\d+\.\d+[a-z]?/i)?.[0];
  const dataset = {
    ...raw,
    champions: raw.champions.map(champion => ({ ...champion, ...championImages(raw.setNumber, patch, champion) })),
  };
  assetDatasets.set(raw, dataset);
  return dataset;
}

/** Lookup tables for one set, built once per set and reused when switching back. */
export interface SetIndexes {
  dataset: TftSetDataset;
  playableChampions: Champion[];
  champById: Map<string, Champion>;
  /** Vietnamese AND English trait names (plus localized names patched in by entity-locale.ts) */
  traitByName: Map<string, Trait>;
  traitById: Map<string, Trait>;
  /** Canonical apiName AND every itemAliases key (DA_* -> TftItem) */
  itemById: Map<string, TftItem>;
  augmentById: Map<string, Augment>;
  wispById: Map<string, TftWisp>;
  portalById: Map<string, TftPortal>;
  queueById: Map<number, TftQueueInfo>;
  baseComponents: TftItem[];
  recipeMap: Map<string, TftItem>;
}

const BASE_COMPONENT_IDS = [
  'TFT_Item_BFSword',
  'TFT_Item_RecurveBow',
  'TFT_Item_NeedlesslyLargeRod',
  'TFT_Item_TearOfTheGoddess',
  'TFT_Item_ChainVest',
  'TFT_Item_NegatronCloak',
  'TFT_Item_GiantsBelt',
  'TFT_Item_SparringGloves',
  'TFT_Item_Spatula',
  'TFT_Item_FryingPan',
];

/** File key of a self-hosted art copy (scripts/build-art-thumbs.mjs uses the same rule). */
export const artKey = (apiName: string) => apiName.replace(/[^A-Za-z0-9_-]/g, '_');
const LOCAL_ITEMS = new Set(localArt.items);

/** Browser-only item optimization. Champion art is resolved from the versioned registry. */
function pointToLocalItemArt(dataset: TftSetDataset): void {
  if (typeof window === 'undefined') return;
  for (const it of dataset.items) {
    const key = artKey(it.apiName);
    if (it.icon && LOCAL_ITEMS.has(key)) it.icon = `/art/items/${key}.webp`;
  }
}

function buildSetIndexes(dataset: TftSetDataset): SetIndexes {
  pointToLocalItemArt(dataset);
  const traitByName = new Map<string, Trait>();
  for (const t of dataset.traits) {
    traitByName.set(t.name, t);
    if (t.nameEn) traitByName.set(t.nameEn, t);
  }

  const itemById = new Map<string, TftItem>();
  for (const item of dataset.items) itemById.set(item.apiName, item);
  if (dataset.itemAliases) {
    for (const [aliasId, canonicalId] of Object.entries(dataset.itemAliases)) {
      const target = itemById.get(canonicalId);
      if (target && !itemById.has(aliasId)) itemById.set(aliasId, target);
    }
  }

  const recipeMap = new Map<string, TftItem>();
  for (const item of dataset.items) {
    if (item.composition.length === 2) {
      const key = [...item.composition].sort().join('+');
      if (!recipeMap.has(key) || item.category === 'emblem') recipeMap.set(key, item);
    }
  }

  return {
    dataset,
    playableChampions: dataset.champions.filter((c) => !c.isSummon),
    champById: new Map(dataset.champions.map((c) => [c.apiName, c])),
    traitByName,
    traitById: new Map(dataset.traits.map((t) => [t.apiName, t])),
    itemById,
    augmentById: new Map(dataset.augments.map((a) => [a.apiName, a])),
    wispById: new Map((dataset.wisps || []).map((w) => [w.apiName, w])),
    portalById: new Map((dataset.portals || []).map((p) => [p.apiName, p])),
    queueById: new Map((dataset.queues || []).map((q) => [q.id, q])),
    baseComponents: BASE_COMPONENT_IDS.map((id) => itemById.get(id)).filter((x): x is TftItem => Boolean(x)),
    recipeMap,
  };
}

const INDEXES_BY_SET = new Map<number, SetIndexes>();

export function indexesForSet(setNumber: number): SetIndexes {
  let ix = INDEXES_BY_SET.get(setNumber);
  if (!ix) {
    const dataset = datasetForSet(setNumber);
    if (!dataset) throw new Error(`Set ${setNumber} data is not loaded (call loadSetBundle first)`);
    ix = buildSetIndexes(dataset);
    INDEXES_BY_SET.set(setNumber, ix);
  }
  return ix;
}

// Active-set bindings. `export let` keeps them live: importers see the new set after a switch
// (set-registry.ts). Read them when called, never copy them into module-level constants.
export let tftData: TftSetDataset;
export let playableChampions: Champion[];
export let champById: Map<string, Champion>;
export let traitByName: Map<string, Trait>;
export let traitById: Map<string, Trait>;
export let itemById: Map<string, TftItem>;
export let augmentById: Map<string, Augment>;
export let wispById: Map<string, TftWisp>;
export let portalById: Map<string, TftPortal>;
export let queueById: Map<number, TftQueueInfo>;
export let baseComponents: TftItem[];
export let recipeMap: Map<string, TftItem>;

function bindActiveSet(setNumber: number): void {
  const ix = indexesForSet(setNumber);
  tftData = ix.dataset;
  playableChampions = ix.playableChampions;
  champById = ix.champById;
  traitByName = ix.traitByName;
  traitById = ix.traitById;
  itemById = ix.itemById;
  augmentById = ix.augmentById;
  wispById = ix.wispById;
  portalById = ix.portalById;
  queueById = ix.queueById;
  baseComponents = ix.baseComponents;
  recipeMap = ix.recipeMap;
}

// A page opened on a lazily loaded set (/pbe, ?set=19) waits for that set's chunk here; on the
// live set the data is already in memory and nothing waits.
if (!loadedSetBundle(ACTIVE_SET_NUMBER)) {
  try {
    await loadSetBundle(ACTIVE_SET_NUMBER);
  } catch (err) {
    // The chunk for a ?set= / saved set failed (stale tab after a deploy, flaky network): this top-level
    // await would reject the whole module graph and the app would never mount. Reload once on the
    // default set instead; if there's no ?set= to drop, let the boot error surface as before.
    const url = typeof window !== 'undefined' ? new URL(window.location.href) : null;
    if (url?.searchParams.has('set')) {
      url.searchParams.delete('set');
      window.location.replace(url.toString());
      await new Promise(() => undefined); // the page is navigating away; keep the graph from booting
    }
    throw err;
  }
}
bindActiveSet(ACTIVE_SET_NUMBER);
onActiveSetChange(bindActiveSet);

// ---------------------------------------------------------------------------
// Live patch: the dataset's patchLabel is only refreshed by `npm run sync-data`, but Riot ships a
// patch every ~2 weeks. When ranked games of the live set report a newer patch (game_version), the
// live dataset adopts it in place, so titles, FAQ and copy say "18.8" the day it lands, no deploy.
// ---------------------------------------------------------------------------

const PATCH_NUMBER = /\d+\.\d+/;
const patchListeners = new Set<() => void>();
const observedPatchStorageKey = `metatft:observed-patch:${LIVE_SET_NUMBER}`;

function matchesLiveSetPatch(patch: string | null | undefined): patch is string {
  return !!patch && /^\d{1,2}\.\d{1,2}$/.test(patch) && Number(patch.split('.')[0]) === LIVE_SET_NUMBER;
}

function readObservedPatch(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.sessionStorage.getItem(observedPatchStorageKey);
    return matchesLiveSetPatch(saved) ? saved : null;
  } catch {
    return null;
  }
}

let observedLivePatch = readObservedPatch();

export function getObservedLivePatch(): string | null {
  return observedLivePatch;
}

/** Runs `fn` whenever the live set's patch label changes (page-seo rebinds its copy context). */
export function onLivePatchChange(fn: () => void): () => void {
  patchListeners.add(fn);
  return () => { patchListeners.delete(fn); };
}

function isNewerPatch(next: string, current: string): boolean {
  const [na, nb] = next.split('.').map(Number);
  const [ca, cb] = current.split('.').map(Number);
  return na > ca || (na === ca && nb > cb);
}

/** Adopts a patch seen in live-set ranked games when it is newer than the label. Returns true if changed. */
export function adoptObservedPatch(patch: string | null | undefined): boolean {
  if (!matchesLiveSetPatch(patch)) return false;
  const live = datasetForSet(LIVE_SET_NUMBER);
  const current = live ? PATCH_NUMBER.exec(live.patchLabel)?.[0] : undefined;
  if (!live || !current) return false;
  const observedChanged = !observedLivePatch || isNewerPatch(patch, observedLivePatch);
  if (observedChanged) {
    observedLivePatch = patch;
    if (typeof window !== 'undefined') {
      try { window.sessionStorage.setItem(observedPatchStorageKey, patch); } catch { /* storage can be blocked */ }
    }
  }
  const patchChanged = isNewerPatch(patch, current);
  if (patchChanged) {
    live.patchLabel = live.patchLabel.replace(PATCH_NUMBER, patch);
    if (live.patchLabelEn) live.patchLabelEn = live.patchLabelEn.replace(PATCH_NUMBER, patch);
    for (const champion of live.champions) Object.assign(champion, championImages(live.setNumber, patch, champion));
  }
  if (patchChanged || observedChanged) for (const fn of patchListeners) fn();
  return patchChanged;
}

export function resolveCanonicalItemId(rawId: string): string {
  if (!rawId) return rawId;
  return tftData.itemAliases?.[rawId] ?? rawId;
}

/**
 * Tier crests are self-hosted (public/art/regalia, 192px WebP from Data Dragon's tft-regalia): the
 * ddragon host answers in ~0.9s and they show on every ladder row. Unknown URLs pass through.
 */
const localRegaliaCache = new WeakMap<object, Record<string, string>>();
function localRegalia(reg: Record<string, string> | undefined): Record<string, string> {
  if (!reg) return {};
  const hit = localRegaliaCache.get(reg);
  if (hit) return hit;
  const out: Record<string, string> = {};
  for (const [k, url] of Object.entries(reg)) {
    const file = /\/tft-regalia\/(TFT_Regalia_\w+)\.png$/.exec(url)?.[1];
    out[k] = file ? `/art/regalia/${file}.webp` : url;
  }
  localRegaliaCache.set(reg, out);
  return out;
}

export function getRegaliaUrl(tierNameOrKey: string): string {
  const reg = localRegalia(tftData.regalia);
  const t = tierNameOrKey.toLowerCase();
  if (t.includes('challenger') || t.includes('thách đấu')) return reg.Challenger || '';
  if (t.includes('grandmaster') || t.includes('đại cao thủ')) return reg.Grandmaster || '';
  if (t.includes('master') || t.includes('cao thủ')) return reg.Master || '';
  if (t.includes('diamond') || t.includes('kim cương')) return reg.Diamond || '';
  if (t.includes('emerald') || t.includes('lục bảo')) return reg.Emerald || '';
  if (t.includes('platinum') || t.includes('bạch kim')) return reg.Platinum || '';
  if (t.includes('gold') || t.includes('vàng')) return reg.Gold || '';
  if (t.includes('silver') || t.includes('bạc')) return reg.Silver || '';
  if (t.includes('bronze') || t.includes('đồng')) return reg.Bronze || '';
  if (t.includes('iron') || t.includes('sắt')) return reg.Iron || '';
  return reg.Challenger || reg.Provisional || '';
}

export function countBoardSlots(units: BoardUnit[]): number {
  return units.reduce((acc, u) => acc + (champById.get(u.champId)?.slots ?? 1), 0);
}

export function mirrorBoardUnits(units: BoardUnit[]): BoardUnit[] {
  return units.map((u) => ({
    ...u,
    col: Math.max(0, Math.min(6, 6 - u.col)),
    items: [...u.items],
  }));
}

export function lookupRecipe(compA: string, compB: string): TftItem | undefined {
  const normA = resolveCanonicalItemId(compA);
  const normB = resolveCanonicalItemId(compB);
  const key = [normA, normB].sort().join('+');
  return recipeMap.get(key);
}

/**
 * Calculates active and inactive traits from placed board units:
 * - Unique champions contribute to their base traits once
 * - Emblems grant +1 to matching trait (K/DA: the holder's star level, which is what Riot counted on 178 of 183
 *   real boards where the two readings differ)
 * - Set 19 K/DA counts total star levels of unique K/DA champions (Riot Set 19 overview)
 * Set 18-only rules (Elder Dragon +2, Lux elemental forms, Eclipse) only fire when those
 * units/traits exist in the active dataset, so they are inert for Set 19.
 * Not modelled (Set 19): Prismatic Quest tiers, Sona's Producer band choice.
 */
export const STAR_LEVEL_COUNTED_TRAITS: ReadonlySet<string> = new Set(['DA_KDA19']);

export function calculateSynergies(units: BoardUnit[]): ActiveTrait[] {
  const seenChamps = new Set<string>();
  const counts = new Map<string, number>();
  // Star-counted traits use each unique champion's BEST copy (a 1★ and a 2★ Ahri count as 2)
  const maxStars = new Map<string, number>();
  for (const u of units) maxStars.set(u.champId, Math.max(maxStars.get(u.champId) ?? 0, u.stars));
  // Traits count unique champions, so an emblem trait counts once per champion: the same emblem on two
  // copies of a unit, or twice on one unit, adds 1, not 2
  const emblemGrants = new Set<string>();

  for (const unit of units) {
    const champ = champById.get(unit.champId);
    if (!champ) continue;

    if (!seenChamps.has(unit.champId)) {
      seenChamps.add(unit.champId);
      for (const traitName of champ.traits) {
        const traitApi = traitByName.get(traitName)?.apiName ?? '';
        const contribution = STAR_LEVEL_COUNTED_TRAITS.has(traitApi) ? maxStars.get(unit.champId) ?? unit.stars : 1;
        counts.set(traitName, (counts.get(traitName) ?? 0) + contribution);
      }
      if (unit.champId === 'DA_18_ElderDragon') {
        counts.set('Quái Rừng', (counts.get('Quái Rừng') ?? 0) + 2);
      }
      if (unit.champId === 'DA_Lux18_Base') {
        const chosen = unit.luxElement || 'Hoa Linh';
        counts.set(chosen, (counts.get(chosen) ?? 0) + 2);
      }
    }

    for (const itemId of unit.items) {
      const item = itemById.get(itemId);
      if (item?.emblemTraitName && !champ.traits.includes(item.emblemTraitName)) {
        const grant = `${unit.champId}|${item.emblemTraitName}`;
        if (emblemGrants.has(grant)) continue;
        emblemGrants.add(grant);
        const traitApi = traitByName.get(item.emblemTraitName)?.apiName ?? '';
        const contribution = STAR_LEVEL_COUNTED_TRAITS.has(traitApi) ? maxStars.get(unit.champId) ?? unit.stars : 1;
        counts.set(item.emblemTraitName, (counts.get(item.emblemTraitName) ?? 0) + contribution);
      }
    }
  }

  const solarCount = counts.get('Mặt Trời') ?? 0;
  const lunarCount = counts.get('Mặt Trăng') ?? 0;
  if (solarCount >= 1 && solarCount === lunarCount) {
    counts.set('Thiên Thực', solarCount);
  }

  const activeList: ActiveTrait[] = [];

  for (const [traitName, count] of counts.entries()) {
    const trait = traitByName.get(traitName);
    if (!trait || trait.effects.length === 0) continue;

    let style = 0;
    let currentMin = 0;
    let nextBreakpoint: number | null = null;

    for (const eff of trait.effects) {
      if (eff.questOnly) continue; // e.g. Set 19 Prismatic tiers: a quest grants them, not unit count
      if (count >= eff.minUnits) {
        style = eff.style;
        currentMin = eff.minUnits;
      } else if (nextBreakpoint === null) {
        nextBreakpoint = eff.minUnits;
      }
    }

    activeList.push({
      trait,
      count,
      style,
      nextBreakpoint,
      currentMin,
    });
  }

  // Sort: active traits first (by style desc, count desc), then inactive (closest to activation)
  activeList.sort((a, b) => {
    const aActive = a.style > 0 ? 1 : 0;
    const bActive = b.style > 0 ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    if (a.style !== b.style) return b.style - a.style;
    if (a.count !== b.count) return b.count - a.count;
    return a.trait.name.localeCompare(b.trait.name, 'vi');
  });

  return activeList;
}

/**
 * THE cost palette (in-game shop colours). Every cost-coloured thing on the site reads it:
 * portrait frames, cost pills, tooltips, cost filters, text. `text` is a light tint of the same hue
 * for numbers/labels on dark surfaces; `badgeText` is the readable ink on a solid `border` fill.
 *
 * Costs 2–5 are pixel-sampled from Riot's own client art (CommunityDragon
 * plugins/rcp-fe-lol-tft-team-planner/global/default/images/myteams_championborder_tier{2..5}.png):
 * 2 #00A741 pure green (not the teal #11B288 MetaTFT/lolchess use), 3 #2C7FFC, 4 #EF38FF, 5 #F4B71A.
 * Cost 1 stays a lighter slate: Riot's #3C3C41 vanishes on our dark surfaces. These fills are bright,
 * Pill ink is white on 1–4 like the in-game shop numbers (a dark ink read as a black blob — Định 14/12;
 * no TFT site does it: MetaTFT, tactics.tools, op.gg all keep numbers light), with BADGE_INK_SHADOW for
 * the lighter fills; only the gold 5 keeps a dark ink, white on it is 1.7:1.
 */
export const COST_HUES: Record<number, { border: string; text: string; badgeText: string; rgb: string }> = {
  1: { border: '#7A8699', text: '#CBD3DE', badgeText: '#F8FAFC', rgb: '122,134,153' },
  2: { border: '#00A741', text: '#74E2A0', badgeText: '#FFFFFF', rgb: '0,167,65' },
  3: { border: '#2C7FFC', text: '#9CC5FF', badgeText: '#FFFFFF', rgb: '44,127,252' },
  4: { border: '#EF38FF', text: '#F7B2FF', badgeText: '#FFFFFF', rgb: '239,56,255' },
  5: { border: '#F4B71A', text: '#FAD674', badgeText: '#1F1400', rgb: '244,183,26' },
  // Cost 7 (Set 19 unlockables): prismatic like the "Kim Cương" trait tier (see COST7_PRISMATIC); solid
  // fallbacks = its lavender, for places that can only take one colour.
  7: { border: '#CEB4FF', text: '#E9DEFF', badgeText: '#1E1438', rgb: '206,180,255' },
};

/**
 * Cost 7 (Set 19 unlockables) wears the PRISMATIC look of the in-game shop card, the same pastel
 * holographic sheen as the "Kim Cương" trait tier (sampled from the client's trait-chromatic texture:
 * ice #A7E9FF, lavender #CEB4FF, pink #F498F4, cream #F5FED7, mint #C0FCC1). Định 08/12/2026.
 */
export const COST7_PRISMATIC =
  'conic-gradient(from 210deg at 50% 50%, #A7E9FF, #CEB4FF, #F498F4, #F5FED7, #C0FCC1, #A7E9FF)';
/** Fill for a cost pill / badge: the prismatic sheen for cost 7, the flat rarity colour otherwise. */
export function getCostFill(cost: number): string {
  return cost === 7 ? COST7_PRISMATIC : getCostColor(cost).border;
}

/** Soft dark halo under white pill numbers so they hold on the brighter Riot fills (green/magenta). */
export const BADGE_INK_SHADOW = '0 1px 1.5px rgba(0,0,0,0.55)';
const isLightInk = (c: string) => /^#f/i.test(c);

/** Solid cost pill/badge: fill + text. `fg` is the text on 1–5 (default the palette's badge ink); cost 7
 *  always takes a dark ink, the prismatic sheen is too light for white. */
export function costFillStyle(cost: number, fg?: string): { background: string; color: string; textShadow?: string } {
  if (cost === 7) return { background: COST7_PRISMATIC, color: '#1E1438' };
  const color = fg ?? getCostColor(cost).badgeText;
  return { background: getCostColor(cost).border, color, ...(isLightInk(color) ? { textShadow: BADGE_INK_SHADOW } : {}) };
}

/** Cost-coloured frame around a portrait. Cost 7 draws the prismatic sheen with the gradient-border trick
 *  (gradient on the border box under a solid padding box), so `inner` must be the box's own background. */
export function costRingStyle(cost: number, width = 1.5, inner = '#181B22'): { border: string; background?: string } {
  return cost === 7
    ? { border: `${width}px solid transparent`, background: `linear-gradient(${inner}, ${inner}) padding-box, ${COST7_PRISMATIC} border-box` }
    : { border: `${width}px solid ${getCostColor(cost).border}` };
}

export function getCostColor(cost: number): {
  border: string;
  bg: string;
  text: string;
  glow: string;
  badgeText: string;
} {
  const h = COST_HUES[cost] ?? COST_HUES[Math.min(Math.max(cost, 1), 5)] ?? COST_HUES[5];
  return {
    border: h.border,
    bg: `rgba(${h.rgb},0.22)`,
    text: h.text,
    glow: `rgba(${h.rgb},0.35)`,
    badgeText: h.badgeText,
  };
}

/** Tier pill colors: amber ladder for S/A, neutral greys below (DESIGN.md "Color meaning"). */
export function getTierColor(tier: string): string {
  switch (tier) {
    case 'S':
      return 'bg-[#F5A623]/15 text-[#F5A623] border-[#F5A623]/40';
    case 'A':
      return 'bg-[#F5C451]/10 text-[#F5C451] border-[#F5C451]/30';
    case 'B':
      return 'bg-white/[0.06] text-[#E5E7EB] border-white/[0.14]';
    case 'C':
      return 'bg-white/[0.04] text-[#9CA3AF] border-white/[0.10]';
    case 'D':
    default:
      return 'bg-white/[0.03] text-[#848B98] border-white/[0.08]';
  }
}

/** Avg place: teal when strong (≤4.15), neutral around the mean, muted red when weak. */
export function getPlaceTextColor(avgPlace: number): string {
  if (avgPlace <= 4.15) return '#2DD4BF';
  if (avgPlace <= 4.6) return '#E5E7EB';
  return '#F87171';
}

/** Placement delta: green = places higher, red = places lower, grey = no real change. */
export function getDeltaTextColor(delta: number): string {
  if (delta <= -0.03) return '#10B981';
  if (delta >= 0.03) return '#F43F5E';
  return '#9CA3AF';
}

export function getTraitStyleBadge(style: number): {
  bg: string;
  border: string;
  text: string;
  label: string;
} {
  switch (style) {
    case 6: // Prismatic
      return {
        bg: '#23162b',
        border: '#c084fc',
        text: '#f5d0fe',
        label: 'Kim Cương',
      };
    case 5: // Gold
      return {
        bg: '#231b0e',
        border: '#d4a853',
        text: '#f5d388',
        label: 'Vàng',
      };
    case 4: // Unique
      return {
        bg: '#24160e',
        border: '#ea580c',
        text: '#fed7aa',
        label: 'Độc Nhất',
      };
    case 3: // Silver
      return {
        bg: '#191e28',
        border: '#94a3b8',
        text: '#e2e8f0',
        label: 'Bạc',
      };
    case 1: // Bronze
      return {
        bg: '#1f160f',
        border: '#b45309',
        text: '#fde68a',
        label: 'Đồng',
      };
    default: // Inactive
      return {
        bg: '#101217',
        border: '#212631',
        text: '#6e7787',
        label: 'Chưa kích',
      };
  }
}
