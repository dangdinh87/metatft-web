/**
 * Emblem rules for Emblem Lab, read from the set's own data so a new patch or a new set needs no edit here:
 * which emblems exist (items with `category === 'emblem'`), the trait each grants (`emblemTraitName`; item
 * aliases resolve Riot's placeholder ids such as the Prodigy emblem's), how a board reaches trait breakpoints,
 * and who may hold an emblem. The finder (emblem-finder.ts) is the reader.
 *
 * This is the rule layer of the old planner (catalog / placement / engine, removed 21/12/2026 with its beam
 * search and scores); docs/emblem-lab.md says why.
 */
import { englishDesc, englishName, englishUnlock } from '../../data/english-text';
import { champById, indexesForSet, STAR_LEVEL_COUNTED_TRAITS } from '../../data/gameData';
import { loadedSetBundle } from '../../data/set-datasets';
import type { Champion, TftItem, Trait } from '../../types/tft';
import type { EmblemDefinition, EmblemGroup } from './types';

/** Item slots of every champion. An emblem takes one. */
export const ITEM_SLOTS = 3;
/** Units of this cost (Set 19: the 7-cost unlockables) only show up on level 9+ boards */
const LATE_GAME_COST = 7;
/** A unit that unlocks at this level or later is no holder for the mid game, when players use the finder */
const LATE_GAME_LEVEL = 9;

export interface EmblemTraitRule {
  id: string;
  /** Unit counts that activate a tier, ascending. Quest-only tiers (Set 19 Prismatic Quests) are left out:
   *  no number of units or emblems reaches them. */
  breakpoints: number[];
  /** Counts its champions' star levels instead of champions (Set 19 K/DA) */
  countsStars: boolean;
  /**
   * Who a tier of it helps, read from the game's text: 'team' = everyone ("Your team gains…"), 'holders' = its own
   * champions who wear items, tanks included (Health, Durability), 'damage' = its own damage dealers only. A tier that
   * nobody on the board uses is an emblem wasted (Ấn True Damage opening True Damage for three units without items).
   */
  use: 'team' | 'holders' | 'damage';
  /** The bonus feeds one damage type only (EmblemDefinition.damage) */
  damage?: 'ap' | 'ad';
}

export interface EmblemUnitRule {
  id: string;
  cost: number;
  traitIds: string[];
  /** Fields on level 9+ boards only (see isLateGameOnly) */
  lateGame: boolean;
  /** Team slots it takes: Baron Nashor two, everyone else one */
  slots: number;
  /** Board identity: the two Akali forms share one (a board fields one Akali), every other unit its own */
  rosterKey: string;
}

/** The emblem rules of one set. Build it with getEmblemRules; every helper below reads it. */
export interface EmblemRules {
  setNumber: number;
  emblems: readonly EmblemDefinition[];
  /** The picker's groups: Spatula emblems, Frying Pan emblems (in the set's component order), then drop-only */
  groups: readonly EmblemGroup[];
  emblemById: ReadonlyMap<string, EmblemDefinition>;
  traits: ReadonlyMap<string, EmblemTraitRule>;
  units: ReadonlyMap<string, EmblemUnitRule>;
  /** Trait by Vietnamese, English (and localized) name, for comp tags */
  traitByName: ReadonlyMap<string, Trait>;
  /** Item by apiName and by every alias the set maps */
  itemById: ReadonlyMap<string, TftItem>;
  /** Items taking more than one slot (Thief's Gloves: all three) */
  itemSlots: ReadonlyMap<string, number>;
}

const RULES = new Map<number, { source: object; rules: EmblemRules | null }>();

/**
 * The emblem rules of `setNumber`, built once per loaded dataset; null when the set's data is not loaded or
 * has no emblem items.
 */
export function getEmblemRules(setNumber: number): EmblemRules | null {
  if (!loadedSetBundle(setNumber)) return null;
  const indexes = indexesForSet(setNumber);
  const cached = RULES.get(setNumber);
  if (cached?.source === indexes) return cached.rules;
  const rules = buildRules(setNumber, indexes);
  RULES.set(setNumber, { source: indexes, rules });
  return rules;
}

/** Canonical id of an emblem (aliases resolved), or undefined when `rawId` is not one of the set's emblems */
export function canonicalEmblemId(rules: EmblemRules, rawId: string): string | undefined {
  const id = rules.itemById.get(rawId)?.apiName;
  return id && rules.emblemById.has(id) ? id : undefined;
}

export function isEmblemItem(rules: EmblemRules, itemId: string): boolean {
  return canonicalEmblemId(rules, itemId) !== undefined;
}

/** Slots `itemId` takes on its holder */
export function itemSlotsOf(rules: EmblemRules, itemId: string): number {
  const id = rules.itemById.get(itemId)?.apiName ?? itemId;
  return rules.itemSlots.get(id) ?? 1;
}

/** Free item slots of a unit wearing `items`. Thief's Gloves fill all three: the two items it rolls each round
 *  are listed after it but are not the player's to swap. */
export function freeItemSlots(rules: EmblemRules, items: readonly string[]): number {
  if (items.some((id) => itemSlotsOf(rules, id) >= ITEM_SLOTS)) return 0;
  return Math.max(0, ITEM_SLOTS - items.length);
}

/** True for units that only field on level 9+ boards: 7-cost, or unlocked at level 9 or later (Smeech, Sona) */
export function isLateGameOnly(rules: EmblemRules, unitId: string): boolean {
  return rules.units.get(unitId)?.lateGame ?? false;
}

/** Highest active breakpoint of `traitId` at `count` (0 = inactive) */
export function activeBreakpoint(rules: EmblemRules, traitId: string, count: number): number {
  const steps = rules.traits.get(traitId)?.breakpoints ?? [];
  let active = 0;
  for (const step of steps) if (step <= count) active = step;
  return active;
}

/** A board unit with the emblems planned on it */
export interface PlacedUnit {
  champId: string;
  stars: number;
  emblemIds?: readonly string[];
}

/**
 * Trait counts of a board (trait apiName → count), by the game's rules:
 * - a champion counts once per trait however many copies stand on the board; the two Akali forms are one
 *   roster slot, so only the first listed counts (a merged board may list both, a real one never does);
 * - an emblem adds its trait to a holder that lacks it, once per champion;
 * - star-counted traits (K/DA) add each champion's best star level, emblem holders included. Checked on real
 *   boards (21/12/2026, 400 VN2 + 600 other matches, 213 boards with a K/DA emblem holder): where the two
 *   readings differ (183 boards), Riot's K/DA count matched the holder's stars on 178, "+1 per holder" on 1.
 */
export function traitCounts(rules: EmblemRules, board: readonly PlacedUnit[]): Map<string, number> {
  const roster = new Map<string, { unit: EmblemUnitRule; stars: number; granted: Set<string> }>();
  for (const placed of board) {
    const unit = rules.units.get(placed.champId);
    if (!unit) continue;
    let entry = roster.get(unit.rosterKey);
    if (!entry) roster.set(unit.rosterKey, (entry = { unit, stars: 0, granted: new Set() }));
    if (entry.unit !== unit) continue;
    entry.stars = Math.max(entry.stars, placed.stars);
    for (const emblemId of placed.emblemIds ?? []) {
      const traitId = rules.emblemById.get(emblemId)?.traitId;
      if (traitId && !unit.traitIds.includes(traitId)) entry.granted.add(traitId);
    }
  }
  const counts = new Map<string, number>();
  for (const { unit, stars, granted } of roster.values()) {
    for (const traitId of [...unit.traitIds, ...granted]) {
      const trait = rules.traits.get(traitId);
      if (trait) counts.set(traitId, (counts.get(traitId) ?? 0) + (trait.countsStars ? stars : 1));
    }
  }
  return counts;
}

export type EmblemHolderIssue = 'unknown-unit' | 'unknown-emblem' | 'native-trait' | 'same-trait' | 'no-slot';

/**
 * Why `unitId` cannot take `emblemId` (undefined: it can). `held` are the emblems already planned on it, so a
 * unit may take two different emblems but never two of one trait (two copies of an emblem included).
 * `worn` are its items on the board, emblems removed; pass none when the holder's shown build comes from
 * the data instead (it replaces those items). Thief's Gloves fill every slot, so its wearer takes no emblem.
 */
export function emblemHolderIssue(
  rules: EmblemRules,
  unitId: string,
  emblemId: string,
  held: readonly string[],
  worn: readonly string[] = [],
): EmblemHolderIssue | undefined {
  const unit = rules.units.get(unitId);
  const emblem = rules.emblemById.get(emblemId);
  if (!unit) return 'unknown-unit';
  if (!emblem) return 'unknown-emblem';
  if (unit.traitIds.includes(emblem.traitId)) return 'native-trait';
  if (held.some((id) => rules.emblemById.get(id)?.traitId === emblem.traitId)) return 'same-trait';
  if (held.length >= ITEM_SLOTS || worn.some((id) => itemSlotsOf(rules, id) >= ITEM_SLOTS)) return 'no-slot';
  return undefined;
}

// ---- building the rules from the set's data ----

type SetIndexes = ReturnType<typeof indexesForSet>;

function buildRules(setNumber: number, indexes: SetIndexes): EmblemRules | null {
  const { dataset, traitByName, itemById, baseComponents } = indexes;
  const traits = new Map(dataset.traits.map((trait) => [trait.apiName, traitRule(trait)]));
  const units = new Map(dataset.champions.filter((c) => !c.isSummon).map((c) => [c.apiName, unitRule(c, traitByName)]));

  const emblemItems = dataset.items.filter((item) => item.category === 'emblem');
  // The component most emblem recipes share names a group (Spatula, Frying Pan): read, not hard-coded
  const recipeUse = new Map<string, number>();
  for (const item of emblemItems) for (const id of item.composition) recipeUse.set(id, (recipeUse.get(id) ?? 0) + 1);
  const emblems: EmblemDefinition[] = [];
  for (const item of emblemItems) {
    const trait = traitByName.get(item.emblemTraitName ?? '') ?? traitByName.get(item.emblemTraitNameEn ?? '');
    if (!trait || !traits.has(trait.apiName)) continue;
    const groupComponentId = [...item.composition].sort((a, b) => (recipeUse.get(b) ?? 0) - (recipeUse.get(a) ?? 0))[0];
    emblems.push({
      id: item.apiName,
      name: item.name,
      traitId: trait.apiName,
      recipe: [...item.composition],
      groupComponentId,
      description: effectText(item.desc),
      descriptionEn: item.descEn ? effectText(item.descEn) : undefined,
      ownEffect: hasOwnEffect(item),
      ...(hasOwnEffect(item) && ownEffectNeedsTrait(item, trait) ? { ownNeedsTrait: true as const } : {}),
      ...(traitDamage(trait) ? { damage: traitDamage(trait) } : {}),
    });
  }
  if (!emblems.length) return null;

  // Groups follow the set's component order (Spatula before Frying Pan); drop-only emblems come last
  const componentOrder = baseComponents.map((item) => item.apiName);
  const rank = (id?: string) => {
    if (id === undefined) return Infinity;
    const at = componentOrder.indexOf(id);
    return at < 0 ? componentOrder.length : at;
  };
  const groupIds = [...new Set(emblems.map((emblem) => emblem.groupComponentId))].sort((a, b) => rank(a) - rank(b));
  const groups = groupIds.map((componentId) => ({
    componentId,
    emblems: emblems.filter((emblem) => emblem.groupComponentId === componentId).sort((a, b) => a.name.localeCompare(b.name, 'vi')),
  }));

  const itemSlots = new Map<string, number>();
  for (const item of dataset.items) {
    // Riot writes the rule into the item text: "[Consumes 3 item slots.]"
    const slots = Number(/consumes (\d+) item slots/i.exec(englishDesc(item))?.[1]);
    if (slots > 1) itemSlots.set(item.apiName, slots);
  }

  return {
    setNumber,
    emblems: groups.flatMap((group) => group.emblems),
    groups,
    emblemById: new Map(emblems.map((emblem) => [emblem.id, emblem])),
    traits,
    units,
    traitByName,
    itemById,
    itemSlots,
  };
}

function traitRule(trait: Trait): EmblemTraitRule {
  const reachable = trait.effects.filter((effect) => !effect.questOnly && !(trait.prismaticQuest && effect.style === 6));
  return {
    id: trait.apiName,
    breakpoints: [...new Set(reachable.map((effect) => effect.minUnits))].sort((a, b) => a - b),
    countsStars: STAR_LEVEL_COUNTED_TRAITS.has(trait.apiName),
    use: traitUse(trait),
    ...(traitDamage(trait) ? { damage: traitDamage(trait) } : {}),
  };
}

/** Bonuses for every ally: "Your team gains…", Heartsteel's team bonuses, Rock's idol, Biên Đạo's "Allies who start…" */
const FOR_THE_TEAM = /\byour team\b|team bonuses|\bsummon the\b|\ballies who\b|\bthe ally\b/i;
/** Bonuses a tank uses too */
const KEEPS_ALIVE = /Health\)|\(Durability|Armor|Shield|gains? (?:Health|Durability)/;

function traitUse(trait: Trait): EmblemTraitRule['use'] {
  const text = englishDesc(trait).replace(/<[^>]*>/g, ' ');
  return FOR_THE_TEAM.test(text) ? 'team' : KEEPS_ALIVE.test(text) ? 'holders' : 'damage';
}

function unitRule(champion: Champion, traitByName: ReadonlyMap<string, Trait>): EmblemUnitRule {
  // "Req. Lvl 9 - …" / "At Level 8+: …" in Riot's unlock text
  const unlockLevel = Number(/(?:Req\.?\s*Lvl|Level)\s*(\d+)/i.exec(englishUnlock(champion))?.[1] ?? 0);
  return {
    id: champion.apiName,
    cost: champion.cost,
    traitIds: [...new Set(champion.traits.flatMap((name) => traitByName.get(name)?.apiName ?? []))],
    lateGame: champion.cost >= LATE_GAME_COST || unlockLevel >= LATE_GAME_LEVEL,
    slots: champion.slots ?? 1,
    rosterKey: englishName(champion) || champion.name,
  };
}

function plainText(text: string): string {
  return text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').trim();
}

/** The game's emblem text is "The holder gains the X trait." plus, for some, a bonus of the holder's own;
 *  "Elusive - Cannot be crafted." only says how it is obtained. */
const TRAIT_GRANT = /^(the holder gains the [^.]+? trait|chủ sở hữu nhận thêm tộc\/hệ [^.]+?)\.?$/i;
const ELUSIVE = /^(elusive|độc nhất)\b/i;

/** What the emblem does, as the picker writes it under its name: the game's text without the Elusive line, which
 *  only repeats "Chỉ rơi" (the picker says how an emblem is obtained from its recipe) */
function effectText(text: string): string {
  return plainText(text)
    .split(/\n+/)
    .filter((paragraph) => !ELUSIVE.test(paragraph.trim()))
    .join('\n')
    .trim();
}

/** 'ap' / 'ad' when the trait's bonus text names one damage stat and not the other (EmblemDefinition.damage) */
export function traitDamage(trait: Pick<Trait, 'desc' | 'descEn'>): 'ap' | 'ad' | undefined {
  const text = englishDesc(trait);
  const ap = text ? /\bAP\b|Ability Power/.test(text) : /SMPT|Sức Mạnh Phép Thuật/.test(trait.desc ?? '');
  const ad = text ? /\bAD\b|Attack Damage/.test(text) : /SMCK|Sức Mạnh Công Kích/.test(trait.desc ?? '');
  return ap === ad ? undefined : ap ? 'ap' : 'ad';
}

/** 'ap' for a magic dealer, 'ad' for a physical one, undefined for a tank (the set's champion roles) */
export function unitDamage(champId: string): 'ap' | 'ad' | undefined {
  const role = champById.get(champId)?.role;
  if (role === 'APCaster' || role === 'APFighter') return 'ap';
  if (role === 'ADCarry' || role === 'ADFighter') return 'ad';
  return undefined;
}

/** Whether the emblem's trait bonus helps this unit's damage: always, unless the bonus is AP or AD only */
export function suitsEmblemDamage(rules: EmblemRules, champId: string, emblemId: string): boolean {
  const damage = rules.emblemById.get(emblemId)?.damage;
  return !damage || unitDamage(champId) === damage;
}

/** The sentences of the emblem's text that are a bonus of its own */
function ownSentences(item: TftItem): string[] {
  // No lookbehind: Safari before 16.4 cannot read one and drops the whole file
  return plainText(englishDesc(item) || item.desc)
    .replace(/\.\s+(?=\p{Lu})/gu, '.\n')
    .split(/\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !TRAIT_GRANT.test(sentence) && !ELUSIVE.test(sentence));
}

function hasOwnEffect(item: TftItem): boolean {
  return ownSentences(item).length > 0;
}

/** Stats and plain game words a bonus and a trait may both name without one needing the other */
const STAT_WORDS = /^(Attack|Damage|Ability|Power|Armor|Magic|Resist|Health|Mana|Regen|Critical|Strikes?|Chance|Speed|Amp|Durability|Stage|Combat|Abilit(?:y|ies)|Shield)$/;

/**
 * The bonus only works through the trait: it speaks of the trait itself ("every Heartsteel bonus") or of something the
 * trait makes ("Become an additional Big Shot", "the Spotlight Hex"). Below the trait's first tier it does nothing, so
 * Ấn Hitmaker alone on Qiyana is a wasted item (owner 31/12/2026).
 */
function ownEffectNeedsTrait(item: TftItem, trait: Trait): boolean {
  const traitText = plainText(englishDesc(trait)).toLowerCase();
  const traitName = englishName(trait).toLowerCase();
  return ownSentences(item).some((sentence) => {
    if (/^the holder gains the /i.test(sentence)) return false;
    if (traitName && sentence.toLowerCase().includes(traitName)) return true;
    // Capitalised terms past the sentence's first word
    const terms = sentence.split(/\s+/).slice(1).map((word) => word.replace(/[^\p{L}]/gu, '')).filter((word) => /^\p{Lu}\p{Ll}{2,}/u.test(word) && !STAT_WORDS.test(word));
    return terms.some((term) => traitText.includes(term.toLowerCase()));
  });
}
