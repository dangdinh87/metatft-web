/**
 * The English a dataset entity shipped with. On a localized page entity-locale.ts writes the page's language over
 * `nameEn` / `descEn`, so they are for showing. Code that works something out from the words ("consumes 3 item slots",
 * "only 1 per champion", a name to look up) reads them here instead, or it stops working in 7 languages.
 */
interface EnglishText {
  nameEn?: string;
  descEn?: string;
  unlockConditionEn?: string;
}

const originals = new WeakMap<object, EnglishText>();

/** Called once per entity, before its English fields are overwritten */
export function keepEnglish(entity: EnglishText): void {
  if (!originals.has(entity)) originals.set(entity, { nameEn: entity.nameEn, descEn: entity.descEn, unlockConditionEn: entity.unlockConditionEn });
}

export const englishName = (entity: EnglishText | undefined): string => (entity && (originals.get(entity) ?? entity).nameEn) ?? '';
export const englishDesc = (entity: EnglishText | undefined): string => (entity && (originals.get(entity) ?? entity).descEn) ?? '';
export const englishUnlock = (entity: EnglishText | undefined): string => (entity && (originals.get(entity) ?? entity).unlockConditionEn) ?? '';
