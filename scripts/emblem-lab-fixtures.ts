import type { EmblemRequest, EmblemRules, EmblemTrait, EmblemUnit } from '../src/lib/emblem-lab/types';

export const EMBLEM_FIXTURE_IDS = {
  heartsteel: 'DA_Heartsteel19_Emblem',
  illbeats: 'DA_IllBeats19_Emblem',
  prodigy: 'DA_Prodigy19_Emblem',
  kda: 'DA_KDA19_Emblem',
  arcanist: 'DA_Arcanist19_Emblem',
  classical: 'DA_Virtuosos19_Emblem',
  rock: 'DA_DemonVision19_Emblem',
  bodyguard: 'DA_Bodyguard19_Emblem',
  pentakill: 'DA_Pentakill19_Emblem',
  hitmaker: 'DA_Hitmaker19_Emblem',
  jazz: 'DA_Jazz19_Emblem',
  trueDamage: 'DA_TrueDamage19_Emblem',
  swiftstriker: 'DA_Swiftstriker19_Emblem',
} as const;

const id = EMBLEM_FIXTURE_IDS;
export const LIVE_EMBLEM_CASES: readonly { name: string; request: EmblemRequest }[] = [
  { name: 'one-heartsteel', request: { level: 5, emblemIds: [id.heartsteel] } },
  { name: 'two-distinct', request: { level: 6, emblemIds: [id.kda, id.arcanist] } },
  { name: 'two-rock', request: { level: 7, emblemIds: [id.rock, id.rock] } },
  { name: 'heartsteel-illbeats-prodigy', request: { level: 8, emblemIds: [id.heartsteel, id.illbeats, id.prodigy] } },
  { name: 'kda-arcanist-classical', request: { level: 8, emblemIds: [id.kda, id.arcanist, id.classical] } },
  { name: 'three-rock', request: { level: 8, emblemIds: [id.rock, id.rock, id.rock] } },
  { name: 'four-with-anchors', request: {
    level: 8, emblemIds: [id.pentakill, id.rock, id.bodyguard, id.hitmaker], preferredCarryId: 'DA_Jhin19',
    requiredUnitIds: ['DA_Jhin19', 'DA_Leona19'], excludedUnitIds: ['DA_AkaliKDA19'],
    itemIds: ['TFT_Item_InfinityEdge', 'TFT_Item_WarmogsArmor'],
  } },
  { name: 'five-progression', request: { level: 9, emblemIds: [id.kda, id.classical, id.jazz, id.rock, id.rock], includeProgression: true } },
  { name: 'six-set19', request: { level: 10, emblemIds: [id.illbeats, id.prodigy, id.trueDamage, id.swiftstriker, id.jazz, id.bodyguard] } },
  { name: 'twelve-mixed', request: {
    level: 9, emblemIds: [id.heartsteel, id.illbeats, id.prodigy, id.kda, id.arcanist, id.classical,
      id.rock, id.rock, id.rock, id.bodyguard, id.pentakill, id.jazz],
  } },
  { name: 'twenty-seven-rock', request: { level: 9, emblemIds: Array<string>(27).fill(id.rock) } },
];

export function reducedEmblemRules(): EmblemRules {
  const makeTrait = (id: string): EmblemTrait => ({
    id, name: id, breakpoints: [{ count: 2, style: 1 }, { count: 4, style: 4 }, { count: 5, style: 6, questOnly: true }],
  });
  const makeUnit = (id: string, traitIds: string[], role: EmblemUnit['role'], cost: number, extra: Partial<EmblemUnit> = {}): EmblemUnit => ({
    id, name: id, traitIds, role, cost, slots: 1, ...extra,
  });
  return {
    setNumber: 0, patch: 'synthetic', rulesVersion: 'tiny-enumerated-v1',
    traits: ['amber', 'blue', 'green'].map(makeTrait),
    units: [
      makeUnit('a', ['amber'], 'carry', 2, { damage: 'physical' }),
      makeUnit('b', ['blue'], 'tank', 2),
      makeUnit('c', ['amber', 'green'], 'fighter', 3, { damage: 'magic' }),
      makeUnit('d', ['green'], 'tank', 1),
      makeUnit('e', ['blue', 'green'], 'carry', 3, { damage: 'magic', uniqueGroup: 'e-forms' }),
      makeUnit('f', ['amber', 'blue'], 'carry', 4, { damage: 'physical', uniqueGroup: 'e-forms' }),
      makeUnit('g', ['green'], 'support', 1, { slots: 2, itemSlots: 0 }),
      makeUnit('h', ['amber', 'blue', 'green'], 'carry', 5, { requiredLevel: 7, unlockCondition: 'Fixture only' }),
    ],
    emblems: [
      { id: 'amber-emblem', name: 'Amber', traitId: 'amber', preferredRoles: ['carry'] },
      { id: 'blue-emblem', name: 'Blue', traitId: 'blue', preferredRoles: ['tank'] },
      { id: 'green-emblem', name: 'Green', traitId: 'green', preferredRoles: ['tank', 'support'] },
      { id: 'no-holder', name: 'Missing holder', traitId: 'blue', allowedUnitIds: ['h'] },
      { id: 'no-slot', name: 'Missing slot', traitId: 'amber', allowedUnitIds: ['g'] },
      { id: 'native-only', name: 'Native holder', traitId: 'amber', allowedUnitIds: ['a'] },
    ],
    items: [
      { id: 'gear', name: 'Gear', preferredRoles: ['tank'] },
      { id: 'double', name: 'Two slots', slots: 2, allowedUnitIds: ['a'] },
      { id: 'unique', name: 'Unique gear', unique: true, allowedUnitIds: ['a'] },
    ],
    seeds: [
      { id: 'starter', name: 'Starter', kind: 'guide', tier: 'A', units: ['a', 'b', 'c', 'd', 'e'].map(unitId => ({ unitId })) },
      { id: 'alternate', name: 'Alternate', kind: 'guide', tier: 'B', units: ['a', 'c', 'd', 'f', 'g'].map(unitId => ({ unitId })) },
    ],
  };
}
