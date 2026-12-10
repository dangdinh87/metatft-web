import { datasetForSet, getChampionArtForSet } from '../../data/gameData';
import { getAcademyItemCatalog } from '../../data/roll-academy-items';
import { ACTIVE_SET_NUMBER } from '../../data/set-registry';
import { SET19_VERIFIED_RULES, supportsEmblemLab } from '../../data/set19-verified-rules';
import { loadedSetBundle } from '../../data/set-datasets';
import type { Champion, TftSetDataset } from '../../types/tft';
import { resolveMatchItemId, resolveMatchUnitId } from '../cdragon/sync';
import { equipmentFitRoles } from './equipment-fit';
import type { EmblemDefinition, EmblemEquipment, EmblemRole, EmblemRules, EmblemSeed, EmblemTrait, EmblemUnit } from './types';

const { setNumber: SET, patch: PATCH, version: RULES_VERSION } = SET19_VERIFIED_RULES;
const PRODIGY = 'DA_Prodigy19_Emblem';
const RIOT_PRODIGY = 'TFT_Emblem_CHANGEME';
const DYNAMIC_COLLAB = 'DA_Collab19';
const AKALI_FORMS = new Set(['DA_AkaliKDA19', 'DA_Akali_TrueDamage19']);

// Data Dragon unlock requirements, including the explicit minimum in Rakan's two conditions.
const MINIMUM_UNLOCK_LEVEL: Readonly<Partial<Record<string, number>>> = {
  DA_Alistar19: 7,
  DA_Alune19: 7,
  DA_Jinx19: 7,
  DA_Kayle19: 7,
  DA_Pyke19: 7,
  DA_Vayne19: 7,
  DA_Yasuo19: 7,
  DA_Zac19: 7,
  DA_Rakan19: 8,
  DA_Vladimir19: 8,
  DA_Smeech19: 9,
  DA_Sona19: 10,
};

const ROLE_BY_DATA: Readonly<Partial<Record<string, EmblemRole>>> = {
  ADCarry: 'carry',
  APCaster: 'carry',
  ADFighter: 'fighter',
  APFighter: 'fighter',
  Tank: 'tank',
};

const LIMITATIONS = [
  'provisional-trait-mechanics',
  'conditional-traits-excluded',
  'assumed-one-star',
  'explicit-unlocks-only',
  'ranked-exact-boards-unavailable',
  'item-fit-heuristic',
] as const;

function canonicalItemId(data: TftSetDataset, id: string): string {
  return data.setNumber === SET && id === RIOT_PRODIGY ? PRODIGY : resolveMatchItemId(id, data);
}

export function canonicalEmblemLabItemId(setNumber: number, id: string): string {
  const data = datasetForSet(setNumber);
  return data ? canonicalItemId(data, id) : id;
}

function toUnit(champion: Champion, traitIds: ReadonlyMap<string, string>): EmblemUnit {
  const id = champion.apiName;
  const role = ROLE_BY_DATA[champion.role] ?? 'unknown';
  const damage = champion.role.startsWith('AD') ? 'physical' : champion.role.startsWith('AP') ? 'magic' : undefined;
  const form = AKALI_FORMS.has(id) ? id === 'DA_AkaliKDA19' ? 'K/DA' : 'True Damage' : undefined;
  return {
    id,
    name: form ? `Akali (${form})` : champion.name,
    nameEn: form ? `Akali (${form})` : champion.nameEn,
    icon: getChampionArtForSet(SET, id, 'square', champion.variantId, PATCH),
    traitIds: [...new Set(champion.traits.flatMap(name => {
      const traitId = traitIds.get(name);
      return traitId && traitId !== DYNAMIC_COLLAB ? [traitId] : [];
    }))],
    cost: champion.cost,
    slots: champion.slots ?? 1,
    role,
    damage,
    ...(AKALI_FORMS.has(id) ? { uniqueGroup: 'set19-akali' } : {}),
    ...(champion.unlockCondition ? {
      unlockCondition: champion.unlockCondition,
      unlockConditionEn: champion.unlockConditionEn,
      requiredLevel: MINIMUM_UNLOCK_LEVEL[id],
    } : {}),
  };
}

/** Returns only the reviewed Set 19 catalog. The search Worker receives plain data. */
export function makeEmblemRules(setNumber = ACTIVE_SET_NUMBER): EmblemRules | null {
  if (!supportsEmblemLab(setNumber)) return null;
  const bundle = loadedSetBundle(setNumber);
  const data = datasetForSet(setNumber);
  if (!bundle || !data) return null;

  const traitIds = new Map(data.traits.flatMap(trait =>
    [trait.apiName, trait.name, trait.nameEn].filter((name): name is string => Boolean(name))
      .map(name => [name, trait.apiName] as const),
  ));
  const traits: EmblemTrait[] = data.traits.filter(trait => trait.apiName !== DYNAMIC_COLLAB).map(trait => ({
    id: trait.apiName,
    name: trait.name,
    nameEn: trait.nameEn,
    icon: trait.icon,
    breakpoints: trait.effects.map(effect => ({
      count: effect.minUnits,
      style: effect.style,
      ...(effect.questOnly || (trait.prismaticQuest && effect.style === 6) ? { questOnly: true } : {}),
    })),
    ...(trait.apiName === 'DA_KDA19' ? { countBy: 'stars' } : {}),
  }));
  const units = data.champions
    .filter(champion => !champion.isSummon && champion.cost > 0)
    .map(champion => toUnit(champion, traitIds));
  const unitsById = new Map(units.map(unit => [unit.id, unit]));
  const reviewedItems = new Map(
    getAcademyItemCatalog({ setNumber, patch: PATCH }).filter(item => item.supported).map(item => [item.id, item]),
  );
  const emblems: EmblemDefinition[] = [];
  const items: EmblemEquipment[] = [];
  for (const item of data.items) {
    const verified = reviewedItems.get(item.apiName);
    if (item.category === 'emblem') {
      // Prodigy has a different official ID in the item export. Riot's Dec 8 notes confirm it.
      if (!verified && item.apiName !== PRODIGY) continue;
      const traitId = traitIds.get(item.emblemTraitName ?? '') ?? traitIds.get(item.emblemTraitNameEn ?? '');
      if (!traitId || traitId === DYNAMIC_COLLAB) continue;
      emblems.push({
        id: item.apiName, name: item.name, nameEn: item.nameEn, traitId,
        icon: item.apiName === PRODIGY ? '/art/items/DA_Prodigy19_Emblem.webp' : verified?.icon,
        ...(item.apiName === PRODIGY ? {
          preferredRoles: ['tank'],
          // Riot 19.1, December 8 update. This is the holder's own item effect.
          directEffect: 'Khi thi triển, nhận 1% Máu tối đa mỗi 15 Năng Lượng đã tiêu hao.',
          directEffectEn: 'On cast, gain 1% max Health per 15 Mana spent.',
        } : {}),
      });
      continue;
    }
    if (!verified || verified.category === 'consumable' || verified.category === 'special') continue;
    items.push({
      id: item.apiName, name: item.name, nameEn: item.nameEn, icon: verified.icon,
      slots: verified.slots, unique: verified.unique,
      ...(verified.requiresChampionId ? { allowedUnitIds: [verified.requiresChampionId] } : {}),
      ...(verified.excludesChampionIds ? { excludedUnitIds: verified.excludesChampionIds } : {}),
      preferredRoles: equipmentFitRoles(item.effects, item.descEn),
    });
  }

  const equipmentIds = new Set(items.map(item => item.id));
  const seeds: EmblemSeed[] = [];
  for (const comp of [...bundle.comps, ...(bundle.offbeatComps ?? [])]) {
    const unitIds = comp.units.map(unit => resolveMatchUnitId(unit.champId, data));
    if (!unitIds.length || unitIds.some(id => !unitsById.has(id)) || new Set(unitIds).size !== unitIds.length) continue;
    seeds.push({
      id: comp.id, name: comp.name, nameEn: comp.nameEn,
      kind: 'guide',
      units: comp.units.map((unit, index) => ({
        unitId: unitIds[index],
        itemIds: unit.items.map(id => canonicalItemId(data, id)).filter(id => equipmentIds.has(id)),
      })),
      tier: comp.offbeat ? undefined : comp.tier,
      carryIds: unitIds.filter(id => unitsById.get(id)?.role === 'carry'),
      tankIds: unitIds.filter(id => unitsById.get(id)?.role === 'tank'),
    });
  }

  return {
    setNumber, patch: PATCH, rulesVersion: RULES_VERSION,
    units, traits, emblems, items, seeds,
    limitations: LIMITATIONS,
  };
}
