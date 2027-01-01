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
  /** Unicode scripts the reply is written in: the stream filter must keep them (llm-stream-utils) */
  scripts: string[];
}

const KANA = /[\u3040-\u30ff]/g;
const HAN = /[\u4e00-\u9fff]/g;
const JAPANESE: ReplyLanguage = { code: 'ja', name: 'Japanese (日本語)', scripts: ['Hiragana', 'Katakana', 'Han'] };

// Japanese is checked before these (kana + kanji); Han alone means Chinese
const SCRIPTS: Array<[RegExp, ReplyLanguage]> = [
  [/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/g, { code: 'ko', name: 'Korean (한국어)', scripts: ['Hangul'] }],
  [HAN, { code: 'zh', name: 'Chinese (中文)', scripts: ['Han'] }],
  [/[\u0e00-\u0e7f]/g, { code: 'th', name: 'Thai (ภาษาไทย)', scripts: ['Thai'] }],
  [/[\u0400-\u04ff]/g, { code: 'ru', name: 'Russian (русский)', scripts: ['Cyrillic'] }],
];

/** Letters only Vietnamese uses among Latin scripts (đ, ơ, ư, ă and the stacked tone marks). */
const VIETNAMESE = /[đơưăạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

/**
 * Everyday words of a Vietnamese question typed without marks. One proves nothing ("nao" is Portuguese, "bai", "do" and
 * "an" are words elsewhere too), several different ones do.
 */
const UNMARKED_VIETNAMESE = new Set(
  'doi hinh nao choi tuong trang cho manh nhat danh duoc dc khong gi bai voi thi lam sao nen toc loi mon hop len vong nguoi muon dang ngon can nhieu bi cua hay co do an'.split(' ')
);
const MIN_UNMARKED_WORDS = 3;

/** "doi hinh nao manh nhat": three different Vietnamese words, and at least half of the question */
function isUnmarkedVietnamese(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const hits = words.filter((w) => UNMARKED_VIETNAMESE.has(w));
  return new Set(hits).size >= MIN_UNMARKED_WORDS && hits.length * 2 >= words.length;
}

/**
 * The reply language when the question's script says so, or it is clearly Vietnamese without marks (27/12/2026: such
 * questions on /en pages were answered in English); otherwise null: keep the site language.
 */
export function detectReplyLanguage(text: string): ReplyLanguage | null {
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, '').length;
  if (!letters) return null;
  // Japanese is mostly kanji: one kana among CJK text decides it ("今一番強い構成は何？" has two)
  const kana = text.match(KANA)?.length ?? 0;
  const cjk = kana + (text.match(HAN)?.length ?? 0);
  if (kana >= 1 && cjk >= 2 && cjk / letters >= 0.3) return JAPANESE;
  for (const [re, lang] of SCRIPTS) {
    // A couple of foreign characters inside a Vietnamese/English question (a pasted name) do not count
    const hits = text.match(re)?.length ?? 0;
    if (hits >= 2 && hits / letters >= 0.3) return lang;
  }
  return VIETNAMESE.test(text) || isUnmarkedVietnamese(text) ? { code: 'vi', name: 'Vietnamese (tiếng Việt)', scripts: [] } : null;
}
