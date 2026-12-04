/**
 * Browser build only: ship the champion-art manifests without their provenance.
 *
 * manifest.json / pbe-manifest.json carry, per image, the source URL, evidence URL, rights link,
 * hashes and build ids that scripts/champion-assets.ts and the Worker audit against. The browser
 * only picks an image (set, patch, channel, apiId, variant, kind) and shows its `url`, yet it was
 * downloading ~800 KB of raw JSON on every first load to then re-validate it.
 *
 * Here the build runs the same validation as the runtime registry (validChampionAssets), keeps the
 * valid entries with only the fields the browser reads, and flags the file `prevalidated` so the
 * registry skips its own check. Dev keeps the full files (the asset gallery audits them) and the
 * Worker bundle never goes through Vite, so both still see everything.
 */
import type { Plugin } from 'vite';
import manifest from '../src/lib/champion-assets/manifest.json';
import previewManifest from '../src/lib/champion-assets/pbe-manifest.json';
import { validChampionAssets, type ChampionAsset } from '../src/lib/champion-assets/registry';

/** Fields the browser reads: resolve()/audit() inputs plus the shown url. */
const CLIENT_FIELDS = [
  'setNumber', 'patch', 'channel', 'apiId', 'variantId', 'kind', 'name',
  'verificationStatus', 'lastVerifiedAt', 'compatiblePatches', 'url',
] as const satisfies readonly (keyof ChampionAsset)[];

function slim(asset: ChampionAsset): Partial<ChampionAsset> {
  const out: Record<string, unknown> = {};
  for (const field of CLIENT_FIELDS) if (asset[field] !== undefined) out[field] = asset[field];
  return out as Partial<ChampionAsset>;
}

/** The two manifests as the browser build ships them (pure: shared by the plugin and its test). */
export function buildSlimChampionManifests() {
  const liveEntries = manifest.entries as ChampionAsset[];
  const previewEntries = previewManifest.entries as ChampionAsset[];
  // Same combined list the registry builds, so cross-file duplicate identities are judged alike
  const valid = new Set(validChampionAssets([...liveEntries.filter(a => a.channel === 'live'), ...previewEntries]));
  const pack = (schemaVersion: unknown, entries: ChampionAsset[]) => ({
    schemaVersion,
    prevalidated: true as const,
    entries: entries.filter(a => valid.has(a)).map(slim),
  });
  return {
    '/src/lib/champion-assets/manifest.json': pack(manifest.schemaVersion, liveEntries),
    '/src/lib/champion-assets/pbe-manifest.json': pack(previewManifest.schemaVersion, previewEntries),
  };
}

export function slimChampionManifests(): Plugin {
  let files: ReturnType<typeof buildSlimChampionManifests> | undefined;
  return {
    name: 'metatft-slim-champion-manifests',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      files ??= buildSlimChampionManifests();
      const file = (Object.keys(files) as (keyof typeof files)[]).find(suffix => id.endsWith(suffix));
      return file ? JSON.stringify(files[file]) : null;
    },
  };
}
