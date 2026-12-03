import { set19CatalogImage } from '../lib/set19/catalog-art';
import type { AcademyItemDefinition, AcademyRules } from '../lib/roll-academy/types';
import { loadedSetBundle } from './set-datasets';

export const ITEM_REMOVER = 'DA_Consumable_ItemRemover';
export const CATALOG_VERSION = '16.23.1';

const threeSlotItems = new Set(['TFT_Item_ThiefsGloves', 'DA_ThiefsGlovesRadiant']);
const teamSizeItems = new Set(['TFT_Item_ForceOfNature', 'TFT_Item_TacticiansRing', 'TFT_Item_TacticiansScepter']);
const chest = 'DA_RadiantLuckyItemChest';

// These rows have exact Live identities in Data Dragon but are outside the site's equipment catalog.
const consumables = [
  {
    id: ITEM_REMOVER, name: 'Nam Châm Ma Thuật', nameEn: 'Magnetic Remover', effect: 'magnetic-remover', supported: true,
    description: 'Dùng lên tướng để trả toàn bộ trang bị về kho.',
    descriptionEn: 'Use on a champion to return all their equipment to the item bench.',
  },
  { id: 'DA_Reforger', name: 'Búa Rèn', nameEn: 'Reforger', supported: false },
  { id: 'DA_Consumable_GoldenItemRemover', name: 'Nam Châm Hoàng Kim', nameEn: 'Golden Item Remover', supported: false },
] as const;

function plain(value?: string) {
  return value?.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>|%i:[^%]+%/g, '').trim() || undefined;
}

export function getAcademyItemCatalog(rules: Pick<AcademyRules, 'setNumber' | 'patch'>): AcademyItemDefinition[] {
  const { setNumber, patch } = rules;
  const data = loadedSetBundle(setNumber)?.data;
  if (setNumber !== 19 || patch !== '19.1' || !data || data.setNumber !== setNumber
    || data.ddragonVersion !== CATALOG_VERSION || data.patchLabel.match(/\b\d+\.\d+[a-z]?\b/i)?.[0] !== patch) return [];

  const scope = { setNumber, patch };
  const catalog = data.items.filter(item => !item.provisionalOnly).map((item): AcademyItemDefinition => {
    const special = Boolean(item.special) || teamSizeItems.has(item.apiName) || item.apiName === chest;
    const category = special ? 'special' : item.category === 'craftable' ? 'completed' : item.category;
    const [first, second] = item.composition;
    const emblem = item.emblemTraitName;
    // The tracker counts unique trait memberships. Practice prevents assigning an emblem to a native member.
    const excludesChampionIds = emblem ? data.champions.filter(champion => champion.traits.includes(emblem))
      .map(champion => champion.apiName) : undefined;
    return {
      ...scope, id: item.apiName, category, name: item.name, nameEn: item.nameEn ?? item.name,
      description: plain(item.desc), descriptionEn: plain(item.descEn),
      icon: set19CatalogImage(item.icon, data.ddragonVersion) ?? undefined,
      stats: item.effects, supported: !special,
      slots: threeSlotItems.has(item.apiName) ? 3 : 1,
      unique: Boolean(emblem) || /\bunique\s*[-–:]?\s*only (?:1|one)\b|\bone per champion\b/i.test(item.descEn ?? ''),
      excludesChampionIds,
      recipe: item.composition.length === 2 ? [first, second] : undefined,
    };
  });

  return catalog.concat(consumables.map((item): AcademyItemDefinition => ({
    ...scope, ...item, category: 'consumable',
    icon: set19CatalogImage(`https://ddragon.leagueoflegends.com/cdn/${data.ddragonVersion}/img/tft-item/${item.id}.png`, data.ddragonVersion) ?? undefined,
  })));
}
