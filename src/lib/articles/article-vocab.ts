/**
 * The few words that give an article its patch-note shapes (article-markdown.ts), per site language.
 * Writers use the Vietnamese ones; translations (article-translator.ts) must use their language's
 * words exactly, so the renderer recognises the same shapes in every language:
 *   changes   → 2nd table header that turns a table into change rows ("| Trang bị | Thay đổi |")
 *   keyPoints → h2 whose numbered list becomes key-point tiles
 *   removed / added → first word of a change part, coloured red / green
 */
import type { SiteLang } from '../seo/site-config';

export interface ArticleVocab {
  changes: string;
  keyPoints: string;
  removed: string;
  added: string;
}

export const ARTICLE_VOCAB: Record<SiteLang, ArticleVocab> = {
  vi: { changes: 'Thay đổi', keyPoints: 'Điểm chính', removed: 'Bỏ', added: 'Thêm' },
  en: { changes: 'Change', keyPoints: 'Key points', removed: 'Removed', added: 'Added' },
  ko: { changes: '변경 사항', keyPoints: '핵심 요약', removed: '삭제', added: '추가' },
  ja: { changes: '変更点', keyPoints: '要点', removed: '削除', added: '追加' },
  'zh-tw': { changes: '變更', keyPoints: '重點', removed: '移除', added: '新增' },
  th: { changes: 'การเปลี่ยนแปลง', keyPoints: 'ประเด็นสำคัญ', removed: 'ลบ', added: 'เพิ่ม' },
  id: { changes: 'Perubahan', keyPoints: 'Poin penting', removed: 'Dihapus', added: 'Ditambahkan' },
  'pt-br': { changes: 'Mudança', keyPoints: 'Pontos principais', removed: 'Removido', added: 'Adicionado' },
  es: { changes: 'Cambio', keyPoints: 'Puntos clave', removed: 'Eliminado', added: 'Añadido' },
};

/** Older Vietnamese headings and English aliases that also mean "key points" / "changes". */
const KEY_POINT_ALIASES = ['Ba điểm cần nhớ', 'Tóm tắt nhanh', 'Highlights'];
const CHANGE_ALIASES = ['Changes', 'Cambios', 'Mudanças'];
const REMOVED_ALIASES = ['Loại bỏ', 'Remove', 'Removes'];
const ADDED_ALIASES = ['Add', 'Adds'];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const all = (key: keyof ArticleVocab, aliases: string[]) =>
  [...new Set([...Object.values(ARTICLE_VOCAB).map((v) => v[key]), ...aliases])].map(escapeRe).join('|');

export const CHANGE_HEADER_RE = new RegExp(`^(${all('changes', CHANGE_ALIASES)})$`, 'i');
export const KEY_POINTS_HEADING_RE = new RegExp(`^(${all('keyPoints', KEY_POINT_ALIASES)})$`, 'i');

/**
 * Latin words must end at a space ("Bỏ Khuếch…", not "Bỏng"); CJK and Thai have no spaces, so a
 * prefix match is enough there.
 */
function prefixRe(words: string): RegExp {
  return new RegExp(`^(?:(?:${words})(?=\\s|:|$)|(?:${CJK_OR_THAI(words)}))`, 'i');
}
function CJK_OR_THAI(words: string): string {
  return words
    .split('|')
    .filter((w) => /[฀-๿぀-ヿ㐀-鿿가-힯]/.test(w))
    .join('|') || '(?!)';
}

/** Korean and Japanese put the verb last ("피해량 증폭 삭제", "ダメージ増幅を削除"): match those at the end too. */
function suffixRe(words: string): RegExp {
  return new RegExp(`(?:${CJK_OR_THAI(words)})[.。]?$`);
}

export const REMOVED_PREFIX_RE = prefixRe(all('removed', REMOVED_ALIASES));
export const ADDED_PREFIX_RE = prefixRe(all('added', ADDED_ALIASES));
const REMOVED_SUFFIX_RE = suffixRe(all('removed', REMOVED_ALIASES));
const ADDED_SUFFIX_RE = suffixRe(all('added', ADDED_ALIASES));

/** Is a change part a removal ("Bỏ …", "Removed …", "… 삭제") or an addition? null for a plain change. */
export function changeKind(part: string): 'removed' | 'added' | null {
  const p = part.trim();
  if (REMOVED_PREFIX_RE.test(p) || REMOVED_SUFFIX_RE.test(p)) return 'removed';
  if (ADDED_PREFIX_RE.test(p) || ADDED_SUFFIX_RE.test(p)) return 'added';
  return null;
}
