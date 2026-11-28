/**
 * Derives the Set 19 landing-page data (unlockable champions, band traits) from the provisional PBE
 * dataset. Pure and Worker-safe: the browser page and the SSR builder (page-seo.ts) call the same code.
 */
import type { Champion, TftSetDataset, Trait } from '../../types/tft';

export interface TraitRef {
  name: string;
  nameEn: string;
  /** Site-relative SVG crest, or null when the dataset has no icon for it */
  icon: string | null;
}

export interface UnlockableChamp {
  apiName: string;
  name: string;
  nameEn: string;
  cost: number;
  traits: TraitRef[];
  condition: string;
  conditionEn: string;
  /** Remote splash (Data Dragon / CommunityDragon), used when the self-hosted thumb is missing */
  splashIcon: string;
  /** Remote square portrait, fallback for the self-hosted /art/square thumb */
  squareIcon: string;
}

export interface BandTrait {
  apiName: string;
  name: string;
  nameEn: string;
  icon: string | null;
  /** Unit counts that switch a tier on (3 / 5 / 7 ...) */
  breakpoints: number[];
  champions: Pick<Champion, 'apiName' | 'name' | 'nameEn' | 'cost' | 'squareIcon'>[];
}

function traitRefs(champ: Champion, byName: Map<string, Trait>): TraitRef[] {
  return champ.traits.map((name, i) => {
    const t = byName.get(name);
    return { name, nameEn: champ.traitsEn?.[i] ?? t?.nameEn ?? name, icon: t?.icon ?? null };
  });
}

function traitsByName(dataset: TftSetDataset): Map<string, Trait> {
  return new Map(dataset.traits.map((t) => [t.name, t]));
}

/**
 * Champions that must be unlocked in-game (a quest before they enter the shop), cheapest first.
 * Two Akali variants share one name; the first trait tells them apart.
 */
export function buildUnlockables(dataset: TftSetDataset): UnlockableChamp[] {
  const byName = traitsByName(dataset);
  const list = dataset.champions
    .filter((c) => !c.isSummon && c.unlockCondition)
    .map<UnlockableChamp>((c) => ({
      apiName: c.apiName,
      name: c.name,
      nameEn: c.nameEn || c.name,
      cost: c.cost,
      traits: traitRefs(c, byName),
      condition: c.unlockCondition!,
      conditionEn: c.unlockConditionEn || c.unlockCondition!,
      splashIcon: c.splashIcon,
      squareIcon: c.squareIcon || c.tileIcon || c.splashIcon,
    }));
  const seen = new Map<string, number>();
  for (const u of list) seen.set(u.nameEn, (seen.get(u.nameEn) ?? 0) + 1);
  const named = list.map((u) =>
    (seen.get(u.nameEn) ?? 0) > 1 && u.traits[0]
      ? { ...u, name: `${u.name} (${u.traits[0].name})`, nameEn: `${u.nameEn} (${u.traits[0].nameEn})` }
      : u
  );
  return named.sort((a, b) => a.cost - b.cost || a.nameEn.localeCompare(b.nameEn, 'en'));
}

/** Solo-artist traits (a single champion, tier 1) are not bands. */
const SOLO_TRAIT = /_(UniqueTrait|IndieTrait)$/;

/** The music-genre origins with several tiers (K/DA, Pentakill, Heartsteel, ...). */
export function buildBands(dataset: TftSetDataset): BandTrait[] {
  return dataset.traits
    .filter((t) => t.kind === 'origin' && !SOLO_TRAIT.test(t.apiName))
    .map<BandTrait>((t) => ({
      apiName: t.apiName,
      name: t.name,
      nameEn: t.nameEn || t.name,
      icon: t.icon || null,
      breakpoints: t.effects.map((e) => e.minUnits),
      champions: dataset.champions
        .filter((c) => !c.isSummon && c.traits.includes(t.name))
        .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'vi'))
        .map(({ apiName, name, nameEn, cost, squareIcon }) => ({ apiName, name, nameEn, cost, squareIcon })),
    }))
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn, 'en'));
}

/** Total playable units in the set (the headline "94"). */
export function countUnits(dataset: TftSetDataset): number {
  return dataset.champions.filter((c) => !c.isSummon).length;
}

/** Lowercase, accent-free text for search matching ("mo khoa" finds "Mở Khóa"). */
export function foldText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

const LEVEL_PREFIX = /^(?:Yêu Cầu Cấp|Req\. Lvl)\s+(\d+)\s*-\s*/i;

/** "Yêu Cầu Cấp 7 - 4 tướng ..." → { level: 7, text: "4 tướng ..." } (level null when there is none). */
export function splitCondition(raw: string): { level: number | null; text: string } {
  const m = LEVEL_PREFIX.exec(raw);
  return m ? { level: Number(m[1]), text: raw.slice(m[0].length) } : { level: null, text: raw };
}
