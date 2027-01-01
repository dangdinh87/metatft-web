/**
 * Why a comp suits an augment, for the prompt: the reasons of the augment's page (components/details/augment-pick-text.ts),
 * in few words. Written out here because that file reads the page's language through tx.ts, which cannot run in the Worker.
 */
import type { AugmentPick } from '../augment-comps';
import { tftData } from '../../data/gameData';
import { champName, itemName } from './assistant-knowledge';

type Lang = 'vi' | 'en';

export function augmentReason(pick: Omit<AugmentPick, 'comp'>, lang: Lang): string {
  const vi = lang === 'vi';
  const units = pick.units.map((id) => champName(id, lang)).join(', ');
  const items = (pick.items ?? []).map((id) => itemName(id, lang)).join(' + ');
  const from = [pick.from ?? []].flat().map((id) => itemName(id, lang)).join(', ');
  const trait = tftData.traits.find((t) => t.apiName === pick.trait);
  const text: Record<AugmentPick['why'], [vi: string, en: string]> = {
    builds: [`${units} cầm ${items}, ghép từ ${from}`, `${units} holds ${items}, made from ${from}`],
    stars: [`cần ${units} 3 sao nên rất cần vàng`, `needs ${units} at 3 stars, so gold helps`],
    copies: [`cần ${units} 3 sao, mỗi bản sao bớt một lần tìm`, `needs ${units} at 3 stars: each copy is one less to find`],
    level8: [`vàng thêm giúp lên cấp 8 sớm tìm ${units}`, `gold gets it to level 8 sooner for ${units}`],
    roll8: [`lên cấp 8 tìm ${units}`, `rolls at level 8 for ${units}`],
    fourCosts: [`cần nhiều tướng 4 vàng: ${units}`, `wants many 4-costs: ${units}`],
    threeCosts: [`nhiều tướng 3 vàng: ${units}`, `many 3-costs: ${units}`],
    fiveCosts: [`có tướng 5 vàng: ${units}`, `has 5-costs: ${units}`],
    front: [`${units} trụ lâu hơn cho ${pick.carry ? champName(pick.carry, lang) : 'chủ lực'} đánh`, `${units} hold longer while ${pick.carry ? champName(pick.carry, lang) : 'the carry'} attacks`],
    frontRows: [`nhiều tướng ở hai hàng đầu: ${units}`, `many units in the front two rows: ${units}`],
    firstRow: [`nhiều tướng ở hàng đầu tiên: ${units}`, `many units in the first row: ${units}`],
    back: [`${units} đứng hàng cuối`, `${units} stand in the back row`],
    alone: [`${units} cầm ${items}, để đứng một mình một hàng`, `${units} holds ${items}; keep it alone in its row`],
    attack: [`${units} gây sát thương vật lý`, `${units} deal attack damage`],
    magic: [`${units} gây sát thương phép`, `${units} deal ability damage`],
    marksmen: [`có Xạ Thủ: ${units}`, `has Marksmen: ${units}`],
    fighters: [`nhiều Đấu Sĩ, Sát Thủ: ${units}`, `many Fighters and Assassins: ${units}`],
    long: [`${units} cầm ${items}, đánh càng lâu càng mạnh`, `${units} holds ${items} and grows through the fight`],
    needItems: [`nhiều tướng cần đồ: ${units}`, `many units want items: ${units}`],
    holds: [`${items} đưa cho ${units}`, `${items} goes to ${units}`],
    fits: [`${units} có sẵn chỗ trong đội`, `${units} already have a place in it`],
    rolls: [`cần ${units} 3 sao, thêm lượt roll để tìm`, `needs ${units} at 3 stars: free rolls find them`],
    levels: [`lên cấp ${pick.n} tìm ${units}`, `goes to level ${pick.n} for ${units}`],
    unlocks: [`có tướng phải mở khóa: ${units}`, `has units to unlock: ${units}`],
    withEmblem: [`hay dùng ${items} cho ${units}`, `often uses ${items} on ${units}`],
    withArtifact: [`hợp ${items} cho ${units}`, `suits ${items} on ${units}`],
    traits: [`kích ${pick.n} tộc/hệ`, `${pick.n} active traits`],
    bronze: [`${pick.n} tộc/hệ ở mốc Đồng`, `${pick.n} traits at Bronze`],
    oneTrait: [`${pick.n} tướng cùng tộc/hệ ${trait?.name ?? ''}`, `${pick.n} champions share ${trait?.nameEn ?? trait?.name ?? ''}`],
  };
  return text[pick.why][vi ? 0 : 1];
}
