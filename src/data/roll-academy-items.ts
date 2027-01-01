import { THREE_SLOT_ITEM_IDS } from '../lib/three-slot-items';
import type { AcademyItemDefinition, AcademyRules } from '../lib/roll-academy/types';
import { englishDesc } from './english-text';
import reviewedArt from './roll-academy-item-art.json';
import { loadedSetBundle } from './set-datasets';

export const ITEM_REMOVER = 'DA_Consumable_ItemRemover';
export const GOLDEN_REMOVER = 'DA_Consumable_GoldenItemRemover';
export const REFORGER = 'DA_Reforger';
export const CATALOG_VERSION = reviewedArt.containerVersion;

const threeSlotItems = THREE_SLOT_ITEM_IDS;
const dangerousScroll = 'DA_Heavenscale19_DangerousItem';
const specialItems = new Set([
  'TFT_Item_ForceOfNature', 'TFT_Item_TacticiansRing', 'TFT_Item_TacticiansScepter', 'DA_RadiantLuckyItemChest',
  'DA_Bard19_UniqueItem', dangerousScroll, 'DA_Heavenscale19_HeavenlyPrayer',
]);

const reviewedStats: Readonly<Partial<Record<string, Readonly<Record<string, number>>>>> = {
  TFT_Item_IonicSpark: { Health: 350 },
  DA_IonicSparkRadiant: { Health: 700 },
};

// The narrow receipt comes from the reviewed 82cf67d Set 19.1 item evidence. It has no PBE-only identities.
const itemArt: Readonly<Partial<Record<string, readonly string[]>>> = reviewedArt.items;

function reviewedIcon(itemId: string): string | undefined {
  if (!Object.hasOwn(itemArt, itemId)) return undefined;
  const [file, sha256] = itemArt[itemId]!;
  return `https://ddragon.leagueoflegends.com/cdn/${CATALOG_VERSION}/img/tft-item/${file}?v=${sha256}`;
}

// These rows have exact Live identities in Data Dragon but are outside the site's equipment catalog.
const consumables = [
  {
    id: ITEM_REMOVER, name: 'Nam Châm Ma Thuật', nameEn: 'Magnetic Remover', effect: 'magnetic-remover', supported: true,
    description: 'Dùng lên tướng để trả toàn bộ trang bị về kho.',
    descriptionEn: 'Use on a champion to return all their equipment to the item bench.',
  },
  {
    id: REFORGER, name: 'Búa Rèn', nameEn: 'Reforger', effect: 'reforger', supported: true,
    description: 'Tháo và đổi toàn bộ đồ của tướng sang món cùng nhóm trong danh sách của bài luyện. Tiêu hao khi đổi thành công.',
    descriptionEn: 'Remove and reforge all items on the champion into the same categories from this scenario’s pools. Consumed on success.',
  },
  {
    id: GOLDEN_REMOVER, name: 'Nam Châm Hoàng Kim', nameEn: 'Golden Item Remover', effect: 'golden-item-remover', supported: true,
    description: 'Trả toàn bộ đồ của tướng về kho, rồi giữ Nam Châm để dùng lại. Nam Châm thường chuyển thành Búa Rèn trong bài luyện.',
    descriptionEn: 'Return all items on the champion to the bench and keep this remover. Standard removers turn into Reforgers in practice.',
  },
] as const;

function plain(value?: string) {
  return value?.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>|%i:[^%]+%/g, '').trim() || undefined;
}

export function getAcademyItemCatalog(rules: Pick<AcademyRules, 'setNumber' | 'patch'>): AcademyItemDefinition[] {
  const { setNumber, patch } = rules;
  const data = loadedSetBundle(setNumber)?.data;
  // Gated on the set (and the rules matching the reviewed art), not on the dataset's patch label or Data
  // Dragon version: bumping those to 19.2 emptied Realistic Roll Down's items, like the roster (audit P1-9).
  // Icons come from the reviewed art's own container version; items without a reviewed icon are skipped.
  if (setNumber !== reviewedArt.setNumber || patch !== reviewedArt.patch || !data || data.setNumber !== setNumber) return [];

  const scope = { setNumber, patch };
  const catalog = data.items.flatMap((item): AcademyItemDefinition[] => {
    const icon = reviewedIcon(item.apiName);
    if (!icon) return [];
    const special = specialItems.has(item.apiName);
    const category = special ? 'special' : item.category === 'craftable' ? 'completed' : item.category;
    const [first, second] = item.composition;
    const emblem = item.emblemTraitName;
    // The tracker counts unique trait memberships. Practice prevents assigning an emblem to a native member.
    const excludesChampionIds = emblem ? data.champions.filter(champion => champion.traits.includes(emblem))
      .map(champion => champion.apiName) : undefined;
    const description = item.apiName === dangerousScroll ? 'Cuộn dành cho tướng Cổ Phong. Mốc 4 Cổ Phong cho phép chọn cuộn để mở đường lên Cấp 11.' : plain(item.desc);
    const descriptionEn = item.apiName === dangerousScroll ? 'Scroll for Gu Feng champions. The 4 Gu Feng breakpoint offers a scroll that opens a path to Level 11.' : plain(item.descEn);
    const stats = reviewedStats[item.apiName];
    return [{
      ...scope, id: item.apiName, category, name: item.name, nameEn: item.nameEn ?? item.name,
      description, descriptionEn, icon,
      stats: stats ? { ...item.effects, ...stats } : item.effects, supported: !special,
      slots: threeSlotItems.has(item.apiName) ? 3 : 1,
      unique: Boolean(emblem) || /\bunique\s*[-–:]?\s*only (?:1|one)\b|\bone per champion\b/i.test(englishDesc(item)),
      excludesChampionIds,
      recipe: item.composition.length === 2 ? [first, second] : undefined,
    }];
  });

  return catalog.concat(consumables.map((item): AcademyItemDefinition => ({
    ...scope, ...item, category: 'consumable',
    icon: reviewedIcon(item.id),
  })));
}
