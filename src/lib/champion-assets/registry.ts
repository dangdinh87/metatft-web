import manifest from './manifest.json';
import previewManifest from './pbe-manifest.json';

export const CHAMPION_PLACEHOLDER = '/art/champion-placeholder.svg';
/**
 * splash = the 256×152 shop-card texture (Riot's _pc file; only that size exists).
 * hero   = Riot's 512×512 _mobile texture of the same painting, for banners that are wider than
 *          the shop card (tooltips, detail heroes). Upscaling the shop texture there looked blurry.
 */
export const CHAMPION_ART_KINDS = ['square', 'portrait', 'splash', 'hero', 'board'] as const;
export type ChampionArtKind = typeof CHAMPION_ART_KINDS[number];
export type ChampionAssetChannel = 'live' | 'pbe';
export type AssetAuditStatus = 'verified' | 'provisional' | 'missing' | 'invalid' | 'wrongSet' | 'wrongVariant';

export interface ChampionAssetRequest {
  setNumber: number;
  patch: string;
  channel: ChampionAssetChannel;
  apiId: string;
  variantId?: string;
  kind: ChampionArtKind;
  allowPbePreview?: boolean;
}

export interface ChampionAsset extends Omit<ChampionAssetRequest, 'allowPbePreview'> {
  name: string;
  sourceId: string;
  sourceUrl: string;
  sourceVersion: string;
  evidenceUrl: string;
  rightsEvidence: string;
  verificationStatus: 'verified' | 'provisional' | 'invalid';
  lastVerifiedAt: string;
  sha256: string;
  sourceSha256?: string;
  reviewNote?: string;
  bindingRegistryUrl?: string;
  url: string;
  compatiblePatches?: readonly string[];
}

export const championAssetIdentity = (asset: ChampionAssetRequest) => JSON.stringify([
  asset.setNumber, asset.patch, asset.channel, asset.apiId, asset.variantId ?? null, asset.kind,
]);

export function championAssetContentBase(asset: Pick<ChampionAsset, 'setNumber' | 'patch' | 'channel' | 'sourceVersion' | 'sha256'>) {
  // Live and reviewed PBE art are both self-hosted (scripts/publish-pbe-champion-art.mjs for PBE)
  return `/art/champion-assets/${asset.setNumber}/${asset.patch}/${asset.channel}/${asset.sourceVersion}/${asset.sha256}`;
}

const identifier = /^[\w.-]+$/;
const versionName = /^[\w][\w.+-]{0,119}$/;
const patchName = /^\d+\.\d+[a-z]?$/i;
const sha256 = /^[a-f0-9]{64}$/;
const imageExt = /\.(?:png|jpe?g|webp)$/i;

function httpsUrl(raw: string): URL | undefined {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port) return url;
  } catch { /* Invalid input never becomes an image URL. */ }
}

/** Restricts both evidence and art to pinned, TFT-specific paths on approved origins. */
export function isChampionAssetSource(raw: string, kind: 'image' | 'evidence'): boolean {
  const source = httpsUrl(raw);
  if (!source || source.search || source.hash || (kind === 'image' && !imageExt.test(source.pathname))) return false;
  const path = source.pathname.toLowerCase();
  switch (source.hostname) {
    case 'ddragon.leagueoflegends.com':
      return kind === 'image'
        ? /^\/cdn\/\d+\.\d+\.\d+\/img\/tft-champion\//.test(path)
        : /^\/cdn\/\d+\.\d+\.\d+\/data\/[-\w]+\/tft-champion\.json$/.test(path);
    case 'raw.communitydragon.org':
      return kind === 'image'
        ? /^\/\d+\.\d+(?:\.\d+)?\/game\/assets\/characters\/(?:tft|\[tft\])/.test(path)
        : /^\/\d+\.\d+(?:\.\d+)?\/cdragon\/tft\/[\w-]+\.json$/.test(path);
    case 'explore.communitydragon.org':
      return /^\/tft\/\d+\.\d+\.\d+\//.test(path);
    default:
      return false;
  }
}

function isSourceBoundToAsset(asset: ChampionAsset): boolean {
  const image = new URL(asset.sourceUrl);
  const evidence = new URL(asset.evidenceUrl);
  if (image.origin !== evidence.origin) return false;
  if (image.hostname === 'ddragon.leagueoflegends.com') {
    const prefix = `/cdn/${asset.sourceVersion}/`;
    const pathSet = image.pathname.match(/(?:tft_set|tft)(\d+)[_.]/i)?.[1];
    return image.pathname.startsWith(prefix) && evidence.pathname.startsWith(prefix)
      && (Number(asset.sourceVersion.split('.')[0]) !== asset.setNumber || asset.sourceVersion.startsWith(`${asset.patch}.`))
      && (pathSet === undefined || Number(pathSet) === asset.setNumber);
  }
  if (image.hostname === 'raw.communitydragon.org') {
    const release = evidence.pathname.split('/')[1];
    const pathSet = image.pathname.match(/\/characters\/tft(\d+)[_/]/i)?.[1];
    return (asset.sourceVersion === release || asset.sourceVersion.startsWith(`${release}.`))
      && image.pathname.startsWith(`/${release}/`) && Number(pathSet) === asset.setNumber;
  }
  const prefix = `/tft/${asset.patch}.0/`;
  return image.pathname.startsWith(prefix) && evidence.pathname.startsWith(prefix)
    && asset.sourceVersion.startsWith(`tft-${asset.channel}-`) && asset.sourceVersion.includes(`-${asset.patch}.0-`)
    && image.pathname.toLowerCase().includes(`/set_${asset.setNumber}/content/champions/${asset.sourceId.toLowerCase()}/`);
}

export function validateChampionAsset(asset: ChampionAsset): string | undefined {
  if (!Number.isInteger(asset.setNumber) || asset.setNumber < 1 || !patchName.test(asset.patch)
    || Number(asset.patch.split('.')[0]) !== asset.setNumber || !['live', 'pbe'].includes(asset.channel)
    || !CHAMPION_ART_KINDS.includes(asset.kind) || typeof asset.apiId !== 'string' || !identifier.test(asset.apiId)
    || typeof asset.sourceId !== 'string' || !identifier.test(asset.sourceId)
    || (asset.variantId !== undefined && !identifier.test(asset.variantId)) || !asset.name?.trim()) return 'invalid identity';
  if (asset.verificationStatus === 'invalid') return 'marked invalid';
  if ((asset.channel === 'live' && asset.verificationStatus !== 'verified')
    || (asset.channel === 'pbe' && asset.verificationStatus !== 'provisional')) return 'verification does not match the channel';
  if (typeof asset.sourceVersion !== 'string' || !versionName.test(asset.sourceVersion) || !isChampionAssetSource(asset.sourceUrl, 'image')
    || !isChampionAssetSource(asset.evidenceUrl, 'evidence') || !httpsUrl(asset.rightsEvidence)
    || !Number.isFinite(Date.parse(asset.lastVerifiedAt)) || !sha256.test(asset.sha256)
    || (asset.sourceSha256 !== undefined && !sha256.test(asset.sourceSha256))) return 'invalid provenance';
  if (!isSourceBoundToAsset(asset)) return 'source patch, Set or channel does not match';
  if (asset.compatiblePatches?.some(patch => patch === asset.patch || !patchName.test(patch)
    || Number(patch.split('.')[0]) !== asset.setNumber)) return 'invalid compatible patch';
  const localPrefix = championAssetContentBase(asset);
  const remote = `${asset.sourceUrl}?v=${asset.sha256}`;
  const validLocal = ['.png', '.jpg', '.webp'].some(ext => asset.url === `${localPrefix}${ext}`);
  if (!validLocal && (asset.channel === 'pbe' || asset.url !== remote)) return 'invalid versioned image URL';
}

function candidateKey({ apiId, kind }: Pick<ChampionAssetRequest, 'apiId' | 'kind'>) {
  return JSON.stringify([apiId, kind]);
}

function candidateRank(asset: ChampionAsset, request: ChampionAssetRequest): number {
  if (asset.setNumber !== request.setNumber || asset.variantId !== request.variantId) return -1;
  const exactPatch = asset.patch === request.patch;
  if (!exactPatch && !asset.compatiblePatches?.includes(request.patch)) return -1;
  if (asset.channel === 'live' && request.channel === 'live') return exactPatch ? 4 : 3;
  if (asset.channel === 'pbe' && request.allowPbePreview) return exactPatch ? 2 : 1;
  return -1;
}

/**
 * Same Set, different patch: a patch bump (19.1 → 19.2) must not blank every portrait until the
 * manifest is re-reviewed. Ranked below any patch-matched record.
 */
function sameSetFallbackRank(asset: ChampionAsset, request: ChampionAssetRequest): number {
  if (asset.setNumber !== request.setNumber || asset.variantId !== request.variantId) return -1;
  if (asset.channel === 'pbe' ? !request.allowPbePreview : request.channel !== 'live') return -1;
  return asset.channel === 'live' ? 0.6 : 0.5;
}

/** Entries that may be served: identity is unique and provenance validates. */
export function validChampionAssets(entries: readonly ChampionAsset[]): ChampionAsset[] {
  const counts = new Map<string, number>();
  for (const asset of entries) {
    const identity = championAssetIdentity(asset);
    counts.set(identity, (counts.get(identity) ?? 0) + 1);
  }
  return entries.filter(asset => counts.get(championAssetIdentity(asset)) === 1 && !validateChampionAsset(asset));
}

export function createChampionAssetRegistry(
  entries: readonly ChampionAsset[],
  options: {
    /** The browser build already dropped invalid entries and their provenance fields
     *  (vite.config.ts slimChampionManifests), so re-validating would reject everything. */
    prevalidated?: boolean;
  } = {}
) {
  const candidates = new Map<string, ChampionAsset[]>();
  for (const asset of entries) {
    const key = candidateKey(asset);
    const group = candidates.get(key) ?? [];
    group.push(asset);
    candidates.set(key, group);
  }
  const valid = new Set(options.prevalidated ? entries : validChampionAssets(entries));

  function resolve(request: ChampionAssetRequest): ChampionAsset | undefined {
    let rank = 0;
    let selected: ChampionAsset | undefined;
    for (const asset of candidates.get(candidateKey(request)) ?? []) {
      const exact = candidateRank(asset, request);
      const score = exact > 0 ? exact : sameSetFallbackRank(asset, request);
      if (valid.has(asset) && (score > rank || (score === rank && selected && asset.lastVerifiedAt > selected.lastVerifiedAt))) {
        selected = asset;
        rank = score;
      }
    }
    return selected;
  }

  function audit(request: ChampionAssetRequest): { status: AssetAuditStatus; asset?: ChampionAsset } {
    const selected = resolve(request);
    if (selected) return { status: selected.verificationStatus, asset: selected };
    const matches = candidates.get(candidateKey(request)) ?? [];
    const sameSet = matches.filter(asset => asset.setNumber === request.setNumber);
    if (!sameSet.length) return matches.length ? { status: 'wrongSet', asset: matches[0] } : { status: 'missing' };
    const sameVariant = sameSet.filter(asset => asset.variantId === request.variantId);
    if (!sameVariant.length) return { status: 'wrongVariant', asset: sameSet[0] };
    const invalid = sameVariant.find(asset => candidateRank(asset, request) > 0 && !valid.has(asset));
    return invalid ? { status: 'invalid', asset: invalid } : { status: 'missing' };
  }

  return { resolve, audit };
}

export const championAssetEntries = [
  ...(manifest.entries as ChampionAsset[]).filter(asset => asset.channel === 'live'),
  // Reviewed PBE art ships too: only requests with allowPbePreview (a PBE or provisional set) can pick it
  ...(previewManifest.entries as ChampionAsset[]),
];
const registry = createChampionAssetRegistry(championAssetEntries, {
  prevalidated: (manifest as { prevalidated?: boolean }).prevalidated === true
    && (previewManifest as { prevalidated?: boolean }).prevalidated === true,
});
export const resolveChampionAsset = registry.resolve;
export const auditChampionArt = registry.audit;
