/**
 * Does a question need Riot's official news (patch notes, set reveals, events)?
 * Pure function shared by the server (decides whether to fetch) and the widget (shows
 * "Reading Riot's patch notes…" while that fetch runs).
 */

/** Lowercase, strip Vietnamese diacritics, đ→d, so one pattern covers "bản cập nhật" and "ban cap nhat". */
export function foldVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

const NEWS_INTENT =
  /\b(patch|update|ban cap nhat|cap nhat|ghi chu|buff|nerf|tang suc manh|giam suc manh|dieu chinh|thay doi(?! hinh)|lam lai|rework|moi nhat|tin tuc|news|su kien|event|ra mat|pbe|set \d{2}|mua \d{2}|mua moi|set moi|\d{2}\.\d{1,2}[a-z]?)\b/;

/**
 * "mới nhất" / "mới" after a comp word asks for the current tier list, which the site's own data
 * answers ("đội hình mới nhất", "meta mới nhất"): it is not a patch notes question, and loading Riot's
 * posts put ~12k characters of notes into the prompt for nothing (audit P3-20). Removed before the
 * intent test; a real patch word elsewhere in the question ("bản cập nhật") still matches.
 */
const COMP_FRESHNESS = /\b(doi hinh|doi|bai|meta|tier ?list|comps?|lineups?|team ?comps?)\s+(?:dang\s+)?(?:moi nhat|moi)\b/g;

export function needsOfficialNews(question: string): boolean {
  // "không thấy đội nào" is not "thay đổi" once its marks are gone
  return NEWS_INTENT.test(foldVi(question.normalize('NFC').replace(/thấy/giu, ' ')).replace(COMP_FRESHNESS, '$1'));
}

/** "18.7", "19.1b"… if the question names a patch number. */
export function patchNumberIn(question: string): string | null {
  return foldVi(question).match(/\b(\d{2}\.\d{1,2}[a-z]?)\b/)?.[1] ?? null;
}

/** "19" when the question asks about a set ("mùa 19", "set 19"). */
export function setNumberIn(question: string): string | null {
  return foldVi(question).match(/\b(?:mua|set)\s*(\d{2})\b/)?.[1] ?? null;
}
