/**
 * Name → icon lookup for article change lists ("| Kiếm Tử Thần | SMCK 55% ⇒ 60% |"). Articles name
 * items and augments by their Vietnamese (or English) display name, so the renderer asks this for an
 * icon and draws the row with it. Items prefer the self-hosted /art/items copy (same rule as
 * gameData's pointToLocalItemArt) so the server and the browser emit the same URL. Champions use their
 * square art. Traits are left out on purpose: the site always draws them as tier-filled hex crests,
 * which a plain <img> in article HTML can't match. Only the active set is searched; older-set names
 * simply render without an icon.
 */
import { artKey, augmentById, champById, getChampionArt, itemById } from '../../data/gameData';
import localArt from '../../data/local-art.json';

const LOCAL_ITEMS = new Set(localArt.items);

/** Lowercase, collapsed spaces: article tables are hand-typed. */
const norm = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

let index: Map<string, string> | null = null;
let indexedFor: unknown = null;

function buildIndex(): Map<string, string> {
  const out = new Map<string, string>();
  const add = (name: string | undefined, icon: string) => {
    if (name && icon && !out.has(norm(name))) out.set(norm(name), icon);
  };
  for (const item of new Set(itemById.values())) {
    const key = artKey(item.apiName);
    const icon = LOCAL_ITEMS.has(key) ? `/art/items/${key}.webp` : item.icon;
    add(item.name, icon);
    add(item.nameEn, icon);
  }
  for (const champ of champById.values()) {
    const icon = getChampionArt(champ.apiName, 'square');
    add(champ.name, icon);
    add(champ.nameEn, icon);
  }
  for (const aug of augmentById.values()) {
    if (aug.iconPending) continue;
    add(aug.name, aug.icon);
    add(aug.nameEn, aug.icon);
  }
  return out;
}

/** Icon URL for an item or augment display name, or null when the name is not a known entity. */
export function articleEntityIcon(name: string): string | null {
  // Rebuild after an in-place set switch (itemById is a live binding to a new Map)
  if (!index || indexedFor !== itemById) {
    index = buildIndex();
    indexedFor = itemById;
  }
  return index.get(norm(name)) ?? null;
}
