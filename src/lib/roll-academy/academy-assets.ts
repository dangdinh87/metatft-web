import manifest from './asset-manifest.json';
import { getChampionArtRecordForSet } from '../../data/gameData';
import type { ChampionArtKind } from '../champion-assets/registry';

export type AcademyAssetType = 'shop' | 'square' | 'board' | 'trait' | 'item' | 'portrait';
type AuxiliaryAssetType = 'trait' | 'item';
export interface AcademyAsset {
  setNumber: number;
  patch: string;
  apiId: string;
  type: AuxiliaryAssetType;
  source: string;
  version: string;
  status: 'verified' | 'pending';
  url: string;
}

const key = (setNumber: number, patch: string, apiId: string, type: AcademyAssetType) =>
  JSON.stringify([setNumber, patch, apiId, type]);

export function indexAcademyAssets(entries: readonly AcademyAsset[]) {
  const index = new Map<string, AcademyAsset>();
  for (const entry of entries) {
    const validSource = /^https:\/\/(?:ddragon\.leagueoflegends\.com|raw\.communitydragon\.org)\//.test(entry.source);
    const validPath = /^\/art\/roll-academy\/verified\/[a-z0-9][a-z0-9_.-]*\.(?:png|webp|jpe?g)$/i.test(entry.url);
    if ((entry.type !== 'trait' && entry.type !== 'item') || entry.status !== 'verified' || !validSource || !entry.version || !validPath) continue;
    const id = key(entry.setNumber, entry.patch, entry.apiId, entry.type);
    if (index.has(id)) throw new Error('Duplicate Roll Academy asset key');
    index.set(id, entry);
  }
  return index;
}

const verified = indexAcademyAssets(manifest.entries as AcademyAsset[]);
export function createAcademyAssetCache(load: (url: string) => Promise<boolean>) {
  const pending = new Map<string, Promise<boolean>>();
  const failed = new Set<string>();
  return {
    hasFailed: (url: string) => failed.has(url),
    markFailed: (url: string) => { failed.add(url); },
    load(url: string) {
      if (failed.has(url)) return Promise.resolve(false);
      const existing = pending.get(url);
      if (existing) return existing;
      const request = Promise.resolve().then(() => load(url)).catch(() => false).then(loaded => {
        if (!loaded) failed.add(url);
        return loaded;
      });
      pending.set(url, request);
      return request;
    },
  };
}

const cache = createAcademyAssetCache(url => new Promise<boolean>(resolve => {
  const image = new Image();
  const finish = (loaded: boolean) => {
    clearTimeout(deadline);
    image.onload = null;
    image.onerror = null;
    resolve(loaded);
  };
  const deadline = setTimeout(() => finish(false), 7000);
  image.onload = () => { void image.decode().then(() => finish(true), () => finish(false)); };
  image.onerror = () => finish(false);
  image.src = url;
}));
export const hasAcademyAssetFailed = cache.hasFailed;
export const markAcademyAssetFailed = cache.markFailed;

export function preloadAcademyIcons(urls: readonly string[]) {
  return Promise.all(Array.from(new Set(urls), cache.load));
}

export function getAcademyAsset(setNumber: number, patch: string, id: string, type: AcademyAssetType) {
  if (type === 'trait' || type === 'item') return verified.get(key(setNumber, patch, id, type));
  return getChampionArtRecordForSet(setNumber, id, type === 'shop' ? 'splash' : type, undefined, patch);
}

export async function preloadAcademyAssets(setNumber: number, patch: string, ids: readonly string[]) {
  const urls = new Set([...verified.values()].filter(entry => entry.setNumber === setNumber && entry.patch === patch).map(entry => entry.url));
  const kinds: readonly ChampionArtKind[] = ['splash', 'square', 'board', 'portrait'];
  for (const id of ids) for (const kind of kinds) {
    const url = getChampionArtRecordForSet(setNumber, id, kind, undefined, patch)?.url;
    if (url) urls.add(url);
  }
  const loaded = await Promise.all([...urls].map(cache.load));
  return { loaded: loaded.filter(Boolean).length, failed: loaded.filter(value => !value).length };
}
