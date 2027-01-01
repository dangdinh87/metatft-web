/**
 * Derives the Set 19 landing-page data (unlockable champions, band traits) from the Set 19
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
}

export interface BandTrait {
  apiName: string;
  name: string;
  nameEn: string;
  icon: string | null;
  /** Unit counts that switch a tier on (3 / 5 / 7 ...) */
  breakpoints: number[];
  /** First paragraph of the trait text in the English-field language (Riot's localized intro on ko/ja/…) */
  intro: string;
  champions: Pick<Champion, 'apiName' | 'name' | 'nameEn' | 'cost'>[];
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
      // Riot lists band tiers without the quest-only Prismatic one (K/DA 21, Ionic Spark 10)
      breakpoints: t.effects.filter((e) => !e.questOnly).map((e) => e.minUnits),
      intro: (t.descEn || '').split('\n\n')[0].trim(),
      champions: dataset.champions
        .filter((c) => !c.isSummon && c.traits.includes(t.name))
        .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'vi'))
        .map(({ apiName, name, nameEn, cost }) => ({ apiName, name, nameEn, cost })),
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

/** "Req. Lvl 7 - " in front of an unlock condition, in every language of the site */
export const LEVEL_PREFIX = /^(?:Từ cấp|Yêu Cầu Cấp|Req\. Lvl|요구 사항:|要件: Lv|任務等級|เงื่อนไข เลเวล|Syarat: Lvl|Req\. Nv\.)\s*(\d+)(?:레벨)?\s*[-:]\s*/i;

/** "Yêu Cầu Cấp 7 - 4 tướng ..." → { level: 7, text: "4 tướng ..." } (level null when there is none). */
export function splitCondition(raw: string): { level: number | null; text: string } {
  const m = LEVEL_PREFIX.exec(raw);
  return m ? { level: Number(m[1]), text: raw.slice(m[0].length) } : { level: null, text: raw };
}

export interface PrismaticTrait {
  apiName: string;
  name: string;
  nameEn: string;
  icon: string | null;
  /** Riot's quest text from the Prismatic Tour augment (after "Gain the … Prismatic Quest, …"). */
  quest: string;
  questEn: string;
  /** What picking the augment hands you (units, items, gold). */
  gift: string;
  giftEn: string;
  /** Highest unit-count tier (the gold one) and its line of trait text. */
  top: { count: number; text: string; textEn: string } | null;
  /** The quest-only Prismatic tier, when Riot's trait text lists it (Ionic Spark 10, K/DA 21). */
  prismatic: { count: number; text: string; textEn: string } | null;
  champions: Pick<Champion, 'apiName' | 'name' | 'nameEn' | 'cost'>[];
}

/** Easiest to hardest by quest requirement; the order the page lists them in. */
const PRISMATIC_ORDER = ['DA_Heartsteel19', 'DA_Pentakill19', 'DA_IonicSpark19', 'DA_TrueDamage19', 'DA_KDA19'];

/** "(7) text" line of a trait description, without the quest-only marker in parentheses. */
function tierLine(desc: string | undefined, count: number, questOnly = false): string {
  const line = (desc || '').split('\n').find((l) => l.trim().startsWith(`(${count})`)) || '';
  return line
    .replace(`(${count})`, '')
    // In any language the quest-only line ends with that marker: "(mốc Kim Cương: …)", "（…）"
    .replace(questOnly ? /\s*[(（][^()（）]*[)）][.。]?\s*$/ : /\s*\((mốc Kim Cương|Prismatic tier)[^)]*\)\s*$/i, '')
    .trim();
}

/** Split Riot's augment text "Gain …, <gift>.  <quest>" into gift and quest. */
function splitQuest(desc: string | undefined): { gift: string; quest: string } {
  const flat = (desc || '').replace(/\n/g, ' ');
  // Two paragraphs; Chinese and Japanese end the first with "。", Thai with nothing
  const at = /[.。]? {2,}/.exec(flat);
  const head = at ? flat.slice(0, at.index) : flat;
  const quest = at ? flat.slice(at.index + at[0].length).trim() : '';
  const comma = head.search(/[,，、]/);
  return { gift: comma >= 0 ? head.slice(comma + 1).trim() : '', quest };
}

/** The five band traits with a quest-only Prismatic tier (patch 19.1), with Riot's quest text. */
export function buildPrismaticTraits(dataset: TftSetDataset): PrismaticTrait[] {
  const augById = new Map(dataset.augments.map((a) => [a.apiName, a]));
  return dataset.traits
    .filter((t) => t.prismaticQuest && augById.has(t.prismaticQuest))
    .map<PrismaticTrait>((t) => {
      const aug = augById.get(t.prismaticQuest!)!;
      const vi = splitQuest(aug.desc);
      const en = splitQuest(aug.descEn || aug.desc);
      const normal = t.effects.filter((e) => !e.questOnly);
      const topCount = normal.length ? normal[normal.length - 1].minUnits : 0;
      const prism = t.effects.find((e) => e.questOnly);
      return {
        apiName: t.apiName,
        name: t.name,
        nameEn: t.nameEn || t.name,
        icon: t.icon || null,
        quest: vi.quest,
        questEn: en.quest,
        gift: vi.gift,
        giftEn: en.gift,
        top: topCount ? { count: topCount, text: tierLine(t.desc, topCount), textEn: tierLine(t.descEn, topCount) } : null,
        prismatic: prism
          ? { count: prism.minUnits, text: tierLine(t.desc, prism.minUnits, true), textEn: tierLine(t.descEn, prism.minUnits, true) }
          : null,
        champions: dataset.champions
          .filter((c) => !c.isSummon && c.traits.includes(t.name))
          .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'vi'))
          .map(({ apiName, name, nameEn, cost }) => ({ apiName, name, nameEn, cost })),
      };
    })
    .sort((a, b) => PRISMATIC_ORDER.indexOf(a.apiName) - PRISMATIC_ORDER.indexOf(b.apiName));
}
