/**
 * What players type, and which comps they mean. Our own wording, with the slang and the kinds of typo players make
 * (never paste a real chat question here: this repo is public). `want` marks the comps a player would accept; `first` (optional) what the top row must be when any comp is.
 */
import { champById, itemById, resolveCanonicalItemId, traitByName } from '../src/data/gameData';
import { compTraitProfile } from '../src/components/comps/comp-trait-filter';
import { buildLevelTabs } from '../src/components/comps/comp-stage-boards';
import type { MetaComp } from '../src/types/tft';

export interface SearchCase {
  q: string;
  want: (c: MetaComp) => boolean;
  first?: (c: MetaComp) => boolean;
}

const nameOf = (id: string) => (champById.get(id)?.nameEn || champById.get(id)?.name || '').toLowerCase();
const on = (c: MetaComp, unit: string) => c.units.some((u) => nameOf(u.champId) === unit.toLowerCase());
const carries = (c: MetaComp, unit: string) =>
  c.units.some((u) => nameOf(u.champId) === unit.toLowerCase() && (u.items.length >= 3 || u.stars === 3));
const earlyIds = new Map<string, Set<string>>();
const early = (c: MetaComp, unit: string) => {
  let ids = earlyIds.get(c.id);
  if (!ids) earlyIds.set(c.id, (ids = new Set(buildLevelTabs(c).early.flatMap((b) => b.units.map((u) => nameOf(u.champId))))));
  return ids.has(unit.toLowerCase());
};
const plays = (c: MetaComp, traitEn: string) =>
  [...compTraitProfile(c).played].some((id) => [...traitByName.values()].some((t) => t.apiName === id && t.nameEn === traitEn));
const emblem = (c: MetaComp, traitEn: string) =>
  plays(c, traitEn) || (c.emblemUse ?? []).some((e) => itemById.get(e.itemId)?.emblemTraitNameEn === traitEn);
const builds = (c: MetaComp, itemEn: string) =>
  c.units.some((u) => u.items.some((i) => itemById.get(resolveCanonicalItemId(i))?.nameEn === itemEn)) ||
  (c.itemDeltas ?? []).some((d) => itemById.get(resolveCanonicalItemId(d.itemId))?.nameEn === itemEn);
/** A dear unit (4 gold and up) that the comp's later boards add */
const late = (c: MetaComp, unit: string) => {
  const ids = [...champById.values()].filter((x) => (x.nameEn || x.name).toLowerCase() === unit.toLowerCase() && x.cost >= 4).map((x) => x.apiName);
  const added = [...(c.levelBoards ?? []).flatMap((l) => l.variants.flatMap((v) => v.units)), ...(c.optionUnits ?? []).map((x) => x.champId), ...(c.flexUnits ?? []).map((x) => x.champId)];
  return ids.some((x) => added.includes(x));
};
const has = (c: MetaComp, u: string) => on(c, u) || early(c, u) || late(c, u);
const unit = (u: string) => ({ want: (c: MetaComp) => has(c, u), first: (c: MetaComp) => carries(c, u) });
const anyOf = (n: number, units: string[]) => (c: MetaComp) => units.filter((u) => has(c, u)).length >= n;

export const SEARCH_CASES: SearchCase[] = [
  // A champion, short, slang or misspelt
  { q: 'aphelios', ...unit('Aphelios') },
  { q: 'aphe', ...unit('Aphelios') },
  { q: 'xaya', ...unit('Xayah') },
  { q: 'moder', ...unit('Mordekaiser') },
  { q: 'mazarha', ...unit('Malzahar') },
  { q: 'ilaoi', ...unit('Illaoi') },
  { q: 'Vego', ...unit('Viego') },
  { q: 'jihin', ...unit('Jhin') },
  { q: 'smech', ...unit('Smeech') },
  { q: 'kaisa', ...unit("Kai'Sa") },
  { q: 'mf', ...unit('Miss Fortune') },
  { q: 'vi', ...unit('Vi') },
  { q: 'jax', ...unit('Jax') },
  { q: 'ashe', ...unit('Ashe') },
  { q: 'lux', ...unit('Lux') },
  { q: 'senna', ...unit('Senna') },
  // A trait or an emblem, with the words people put around it
  { q: 'true dame', want: (c) => plays(c, 'True Damage') },
  { q: 'k/da', want: (c) => plays(c, 'K/DA') },
  { q: 'kda', want: (c) => plays(c, 'K/DA') },
  { q: 'dang co an jazz thi len doi nao`', want: (c) => emblem(c, 'Jazz') },
  { q: 'cam an rock', want: (c) => emblem(c, 'Rock') },
  { q: 'cầm ấn truê damge đánh gì', want: (c) => emblem(c, 'True Damage') },
  { q: 'CAM AN IONIC', want: (c) => emblem(c, 'Ionic Spark') },
  { q: 'muốn lên cổ phong', want: (c) => plays(c, 'Gu Feng') },
  { q: 'pentakil', want: (c) => plays(c, 'Pentakill') },
  { q: 'hearteel', want: (c) => plays(c, 'Heartsteel') },
  // Two or more things at once
  { q: 'rakan sonna', want: anyOf(1, ['Sona', 'Rakan']) },
  { q: 'đội sona heartstill', want: (c) => has(c, 'Sona') || plays(c, 'Heartsteel') },
  { q: 'bài moderkaiser pentakill', want: (c) => plays(c, 'Pentakill') && has(c, 'Mordekaiser') },
  { q: 'IONIC GHEP PENTAKILL DUOC K', want: (c) => plays(c, 'Pentakill') || plays(c, 'Ionic Spark') },
  { q: 'aphelios cuồng đao', want: (c) => on(c, 'Aphelios') && builds(c, "Guinsoo's Rageblade") },
  // What the first shops gave
  { q: 'yunara', ...unit('Yunara') },
  { q: 'nhặt được 3 con yunara thì theo bài gì', ...unit('Yunara') },
  { q: 'jax lucian', want: anyOf(2, ['Jax', 'Lucian']) },
  { q: 'ra 2 con jax va 1 lucian', want: anyOf(2, ['Jax', 'Lucian']) },
  { q: 'swain draven kaisa', want: anyOf(2, ['Swain', 'Draven', "Kai'Sa"]) },
  { q: 'vòng 1.3 ra swain', ...unit('Swain') },
  // Items
  { q: 'cuồng đao', want: (c) => builds(c, "Guinsoo's Rageblade") },
  { q: 'mũ phù thủy', want: (c) => builds(c, "Rabadon's Deathcap") },
  { q: 'ie', want: (c) => builds(c, 'Infinity Edge') },
  { q: 'vo cuc kiem', want: (c) => builds(c, 'Infinity Edge') },
  { q: 'kiem tu than', want: (c) => builds(c, 'Deathblade') },
  // How to play
  { q: 'fast 9', want: (c) => c.playstyle === 'Fast 9' },
  { q: 'reroll', want: (c) => c.playstyle.startsWith('Slow Roll') },
  { q: 'roll cấp 6', want: (c) => c.playstyle === 'Slow Roll 6' },
  { q: 'bậc s', want: (c) => c.tier === 'S' || c.tier === 'S+' },
  { q: 'dễ chơi', want: (c) => c.difficulty === 'Dễ' },
  { q: 'ít người chơi', want: (c) => c.contested === 'Thấp' },
  // Nothing particular: the list as it stands
  { q: 'Giờ bài nào đang mạnh nhất?', want: () => true },
  { q: 'leo rank nên theo tướng nào', want: () => true },
];
