// Applies the reviewed Set 19 CommunityDragon icon manifest (scripts/data/set19-cdragon-icons.json,
// written by scripts/sync-set19-cdragon-icons.mjs) to a Set 19 dataset object.
// Shared by the sync script (--apply patches src/data/tft-set19.json in place) and by
// build-set19-provisional.mjs (so a rebuild keeps the icons instead of falling back to placeholders).
import fs from 'node:fs';
import path from 'node:path';

export const AUGMENT_PLACEHOLDER = '/tft/augment-unknown.svg';

/**
 * True for an icon that is a stand-in, not real art: empty, the "?" augment tile, a generated data: SVG,
 * or Riot's own "missing-t1/2/3.png" hexcore tile (what the client data points at before an augment's art lands).
 */
export const isPlaceholderIcon = (icon) =>
  !icon || icon === AUGMENT_PLACEHOLDER || icon.startsWith('data:') || /\/hexcore\/missing-t\d\.png$/.test(icon);

export function readSet19IconManifest(root) {
  const file = path.join(root, 'scripts/data/set19-cdragon-icons.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) : undefined;
}

/**
 * Mutates `dataset`. Policy per kind:
 * - augments, items: fill placeholders; an entry from an explicit override (`override: true`) or a Set 19
 *   restyle of an older-set augment icon (`restyle: true`) also replaces existing art
 * - abilities: always prefer the TFT client's own ability icon over wiki/LoL-spell fallbacks
 * Returns counts of what changed.
 */
export function applySet19CdragonIcons(dataset, manifest) {
  const counts = { augments: 0, items: 0, abilities: 0 };
  if (!manifest) return counts;
  const icon = (kind, apiName) => manifest.entries?.[kind]?.[apiName]?.icon;
  // override: a reviewed mapping; restyle: an older-set icon swapped for its Set 19 tier-material render
  // A stale file from an earlier sync (/art/set19-icons/…) is ours too, so the current render replaces it.
  const fills = (kind, x) =>
    isPlaceholderIcon(x.icon) ||
    x.icon?.startsWith('/art/set19-icons/') ||
    manifest.entries?.[kind]?.[x.apiName]?.override === true ||
    manifest.entries?.[kind]?.[x.apiName]?.restyle === true;

  for (const augment of dataset.augments ?? []) {
    const next = icon('augments', augment.apiName);
    if (next && next !== augment.icon && fills('augments', augment)) {
      augment.icon = next;
      delete augment.iconPending;
      counts.augments++;
    }
  }
  for (const item of dataset.items ?? []) {
    const next = icon('items', item.apiName);
    if (next && next !== item.icon && fills('items', item)) {
      item.icon = next;
      counts.items++;
    }
  }
  for (const champion of dataset.champions ?? []) {
    const next = icon('abilities', champion.apiName);
    if (next && champion.ability && champion.ability.icon !== next) {
      champion.ability.icon = next;
      counts.abilities++;
    }
  }
  return counts;
}
