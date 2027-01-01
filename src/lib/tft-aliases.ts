/**
 * Bilingual search helpers: accent-insensitive matching ("vo cuc" → "Vô Cực Kiếm") plus the
 * abbreviations and nicknames players actually type ("IE", "BT", "JG", "MF", "J4"…), on top of the
 * official Vietnamese and English names already in the dataset. Keyed by English names so the
 * aliases survive set changes and apiName churn.
 */

/** Lowercase, strip Vietnamese diacritics (đ → d) and punctuation, collapse spaces. */
export function normalizeSearch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Item English name → common abbreviations / nicknames. */
const ITEM_ALIASES: Record<string, string[]> = {
  'Infinity Edge': ['ie'],
  "Guinsoo's Rageblade": ['guinsoo', 'rageblade', 'cuong dao', 'cuon dao'],
  Bloodthirster: ['bt', 'huyet kiem'],
  'Blue Buff': ['bua xanh', 'blue'],
  'Red Buff': ['bua do', 'red'],
  'Jeweled Gauntlet': ['jg'],
  "Rabadon's Deathcap": ['rabadon', 'dcap', 'deathcap'],
  'Giant Slayer': ['gs'],
  'Last Whisper': ['lw'],
  'Hand of Justice': ['hoj'],
  'Spear of Shojin': ['shojin'],
  'Statikk Shiv': ['shiv'],
  "Titan's Resolve": ['titan'],
  "Warmog's Armor": ['warmog'],
  'Sunfire Cape': ['sunfire', 'ao lua', 'giap lua'],
  "Dragon's Claw": ['dclaw'],
  'Gargoyle Stoneplate': ['gargoyle'],
  'Bramble Vest': ['bramble', 'giap gai', 'ao gai'],
  Morellonomicon: ['morello'],
  "Archangel's Staff": ['aa', 'archangel'],
  'Hextech Gunblade': ['gunblade'],
  Quicksilver: ['qss', 'khan giai'],
  'Edge of Night': ['eon'],
  Deathblade: ['db'],
  "Runaan's Hurricane": ['runaan'],
  Guardbreaker: ['gb'],
  "Nashor's Tooth": ['nashor'],
  'Steadfast Heart': ['steadfast'],
  "Protector's Vow": ['vow'],
  "Thief's Gloves": ['thief', 'gang trom'],
  "Sterak's Gage": ['sterak'],
  "Kraken's Fury": ['kraken'],
  'Void Staff': ['void'],
  "Tactician's Crown": ['crown'],
  'Spatula': ['xeng'],
  'Frying Pan': ['chao'],
  'B.F. Sword': ['bf'],
  // "lu đần" is how players joke it
  "Luden's Tempest": ['luden', 'lu dan', 'vong am'], // League's Vietnamese client calls it "Vọng Âm Luden"
  "Zhonya's Paradox": ['zhonya'],
  "Randuin's Omen": ['randuin'],
  "Zeke's Herald": ['zeke'],
  "Zz'Rot Portal": ['zzrot'],
  "Seeker's Armguard": ['seeker'],
};

/** Champion English name → common nicknames. */
const CHAMPION_ALIASES: Record<string, string[]> = {
  'Miss Fortune': ['mf'],
  'Twisted Fate': ['tf'],
  'Aurelion Sol': ['asol'],
  'Jarvan IV': ['j4'],
  'Master Yi': ['yi'],
  "Kog'Maw": ['kog'],
  "Cho'Gath": ['cho'],
  "Bel'Veth": ['bel'],
  "Kai'Sa": ['kai'],
  'Xin Zhao': ['xin'],
  LeBlanc: ['lb'],
  "Vel'Koz": ['vel'],
  'Tahm Kench': ['tk'],
  Warwick: ['ww'],
  Gangplank: ['gp'],
  "Kha'Zix": ['kha', 'k6'],
  "Rek'Sai": ['rek'],
  Kassadin: ['kass'],
  Hecarim: ['heca'],
  'Dr. Mundo': ['mundo'],
  'Lee Sin': ['lee'],
  "K'Sante": ['ksante'],
  'Nunu & Willump': ['nunu'],
  // "moder" is how players here write it as often as not
  Mordekaiser: ['morde', 'moder'],
  Seraphine: ['sera'],
};

/** Trait English name → what players call it (its emblem goes by the same names) */
const TRAIT_ALIASES: Record<string, string[]> = {
  'R&B': ['rnb'],
  Hitmaker: ['tai to mat lon'],
};

/** Augment English name → what players call it */
const AUGMENT_ALIASES: Record<string, string[]> = {
  "He's Electric": ['anh hung sam set'],
};

const ALIAS_INDEX = new Map<string, string[]>(
  Object.entries({ ...ITEM_ALIASES, ...CHAMPION_ALIASES, ...TRAIT_ALIASES, ...AUGMENT_ALIASES }).map(([name, aliases]) => [normalizeSearch(name), aliases])
);

interface Searchable {
  name: string;
  nameEn?: string;
}

/** Player slang / short names for an entity (e.g. Guinsoo → ["guinsoo", "rageblade", "cuong dao"]). */
export function aliasesOf(entity: Searchable): readonly string[] {
  return ALIAS_INDEX.get(normalizeSearch(entity.nameEn || entity.name)) ?? [];
}

const haystackCache = new WeakMap<object, string>();

/** Space-padded haystack of every way to refer to an entity (cached per object). */
function haystackOf(entity: Searchable): string {
  const cached = haystackCache.get(entity);
  if (cached) return cached;
  const enKey = normalizeSearch(entity.nameEn || entity.name);
  const parts = [
    normalizeSearch(entity.name),
    enKey,
    // Compact forms let "kaisa" find "Kai'Sa" and "jarvaniv" find "Jarvan IV"
    normalizeSearch(entity.name).replace(/ /g, ''),
    enKey.replace(/ /g, ''),
    ...(ALIAS_INDEX.get(enKey) ?? []),
  ];
  const hay = ` ${parts.join(' | ')} `;
  haystackCache.set(entity, hay);
  return hay;
}

/**
 * True when a normalized query matches the entity's VI/EN name, its accent-free form or an alias.
 * Short queries can't match mid-word so they don't hit everything: 1 char must be a whole word,
 * 2–3 chars must start a word ("amu" → Amumu, "ahr" → Ahri; "ie", "j4" still hit their aliases).
 */
export function entityMatchesSearch(entity: Searchable, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const hay = haystackOf(entity);
  if (normalizedQuery.length <= 3) {
    const escaped = normalizedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const end = normalizedQuery.length === 1 ? '($|[ |])' : '';
    return new RegExp(`(^|[ |])${escaped}${end}`).test(hay);
  }
  return hay.includes(normalizedQuery);
}
