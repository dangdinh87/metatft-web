/**
 * Set 19 champions -> Riot's recommended items for their role (scripts/data/riot-role-items.json, see
 * scripts/sync-riot-role-items.mjs). Replaces the PBE stats snapshot's top_items, which were whatever a few boards
 * held (Owner 14/12/2026: Gnar showed Tactician's Crown as a "core" item).
 *
 * Set 19 role labels ("Attack Fighter", "Magic Tank", "Hybrid Specialist") map onto the client's role names:
 * Attack -> AD, Magic -> AP, Hybrid -> H; the client calls Hybrid marksmen/assassins HCarry/HReaper.
 */
import fs from 'node:fs';
import path from 'node:path';

const PREFIX = { Attack: 'AD', Magic: 'AP', Hybrid: 'H' };
const ALIASES = { Marksman: ['Marksman', 'Carry'], Assassin: ['Assassin', 'Reaper'] };
/** Tactician's items add a unit or a slot: never a build for one champion. */
const UTILITY_ITEMS = new Set([
  'TFT_Item_ForceOfNature',
  'TFT_Item_TacticiansRing',
  'TFT_Item_TacticiansScepter',
]);

export function readRiotRoleItems(root) {
  const file = path.join(root, 'scripts/data/riot-role-items.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) : null;
}

/** "Attack Fighter" -> the client role record's item list, or null when the label has no match. */
export function roleItemsForLabel(labelEn, roleItems) {
  const m = /^(Attack|Magic|Hybrid)\s+([A-Za-z]+)$/.exec(String(labelEn ?? '').trim());
  if (!m || !roleItems?.roles) return null;
  const names = (ALIASES[m[2]] ?? [m[2]]).map((s) => PREFIX[m[1]] + s);
  for (const want of names) {
    // Several records can share a role name (ADCaster, ADCasterFormSwapper): the plain one is the base role
    const hits = Object.entries(roleItems.roles)
      .filter(([name, r]) => r.revamped === want || name === want)
      .sort(([a], [b]) => (a === want ? -1 : b === want ? 1 : a.length - b.length));
    if (hits.length > 0) return hits[0][1].items;
  }
  return null;
}

/**
 * Sets champion.recommendedItems to its role's list, in the client's order, keeping only finished items Set 19 has.
 * Champions without a role label (summons) keep what they had. Returns counts for the build log.
 */
export function applySet19RoleItems(dataset, roleItems) {
  const counts = { applied: 0, noRole: 0 };
  if (!roleItems) return counts;
  const craftable = new Set(
    (dataset.items ?? []).filter((i) => i.category === 'craftable' && !UTILITY_ITEMS.has(i.apiName)).map((i) => i.apiName)
  );
  for (const champ of dataset.champions ?? []) {
    const list = roleItemsForLabel(champ.roleLabelEn, roleItems);
    const items = (list ?? []).filter((id) => craftable.has(id));
    if (items.length === 0) {
      if (champ.roleLabelEn) counts.noRole++;
      continue;
    }
    champ.recommendedItems = items;
    counts.applied++;
  }
  return counts;
}
