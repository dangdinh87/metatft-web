/**
 * Which language the reader actually wrote the latest question in, detected from its script.
 *
 * The widget only sends the site language (vi/en). On 08/12/2026 a Korean reader on the English site
 * asked "battle of bands 증강은 어떻게 발동시키는 거야?" and Choncc answered in Vietnamese (the prompt
 * itself is half Vietnamese), so the reader had to write "한국어로 말해". Detecting the script on the
 * server lets the prompt state the reply language explicitly instead of hoping the model notices.
 */

export interface ReplyLanguage {
  /** ISO 639-1 code */
  code: 'vi' | 'ko' | 'ja' | 'zh' | 'th' | 'ru';
  /** Name the model is told to reply in, with the endonym so it cannot drift */
  name: string;
}

const SCRIPTS: Array<[RegExp, ReplyLanguage]> = [
  [/[ᄀ-ᇿ㄰-㆏가-힯]/g, { code: 'ko', name: 'Korean (한국어)' }],
  // Kana before Han: Japanese mixes kanji with kana, Chinese has no kana
  [/[぀-ヿ]/g, { code: 'ja', name: 'Japanese (日本語)' }],
  [/[一-鿿]/g, { code: 'zh', name: 'Chinese (中文)' }],
  [/[฀-๿]/g, { code: 'th', name: 'Thai (ภาษาไทย)' }],
  [/[Ѐ-ӿ]/g, { code: 'ru', name: 'Russian (русский)' }],
];

/** Letters only Vietnamese uses among Latin scripts (đ, ơ, ư, ă and the stacked tone marks). */
const VIETNAMESE = /[đơưăạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

/**
 * The reply language when the question's script says so, otherwise null (keep the site language:
 * a plain Latin question may be English or Vietnamese typed without accents).
 */
export function detectReplyLanguage(text: string): ReplyLanguage | null {
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, '').length;
  if (!letters) return null;
  for (const [re, lang] of SCRIPTS) {
    // A couple of foreign characters inside a Vietnamese/English question (a pasted name) do not count
    const hits = text.match(re)?.length ?? 0;
    if (hits >= 2 && hits / letters >= 0.3) return lang;
  }
  return VIETNAMESE.test(text) ? { code: 'vi', name: 'Vietnamese (tiếng Việt)' } : null;
}
