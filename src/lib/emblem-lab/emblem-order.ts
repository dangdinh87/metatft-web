/**
 * The picker's order: Spatula, Frying Pan, then the emblems nobody can craft, each by how often it is built, most
 * first. A fixed list, not the page's live pick rates: those landed after the tiles could be tapped and moved 18 of 22
 * of them from under the finger, and a server switch moved them again. An emblem is always found at the same place.
 */
import type { EmblemRules } from './emblem-rules';
import type { EmblemDefinition } from './types';

/** A picker group in display order; `componentId` undefined = the emblems that only drop */
export interface PickerGroup {
  componentId?: string;
  emblems: EmblemDefinition[];
}

/** Emblem copies on the boards of VN2, GLOBAL, KR, EUW and NA, 31/12/2026, most first; another set keeps its name order */
const MOST_BUILT = [
  'DA_IllBeats19_Emblem', 'DA_KDA19_Emblem', 'DA_Heartsteel19_Emblem', 'DA_Oceansong19_Emblem', 'DA_Pentakill19_Emblem',
  'DA_Virtuosos19_Emblem', 'DA_IonicSpark19_Emblem', 'DA_DemonVision19_Emblem',
  'DA_Mosher19_Emblem', 'DA_Swiftstriker19_Emblem', 'DA_Renegade19_Emblem', 'DA_Hitmaker19_Emblem', 'DA_Prodigy19_Emblem',
  'DA_Bodyguard19_Emblem', 'DA_Frontman19_Emblem', 'DA_Arcanist19_Emblem',
  'DA_Manager19_Emblem', 'DA_Juggernaut19_Emblem', 'DA_Choreographer19_Emblem', 'DA_TrueDamage19_Emblem', 'DA_Jazz19_Emblem',
  'DA_GlitterBomb19_Emblem',
];

export function pickerGroups(rules: EmblemRules): PickerGroup[] {
  const rank = new Map(MOST_BUILT.map((id, i) => [id, i]));
  const at = (id: string) => rank.get(id) ?? MOST_BUILT.length;
  return rules.groups.map(({ componentId, emblems }) => ({ componentId, emblems: [...emblems].sort((a, b) => at(a.id) - at(b.id)) }));
}
