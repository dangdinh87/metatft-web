/**
 * Makes the mid-patch (B/C patch) sections of a patch article readable at a glance (Định 09/12/2026:
 * "các bản update nhỏ chưa làm rõ cho user biết"):
 *   - a timeline at the top of the article: every small update, its date and what kind it was
 *     ("8/12 · Cân bằng · 22 thay đổi · 10 sửa lỗi", "7/12 · Chỉ sửa lỗi · 5 lỗi"), each a link to its section;
 *   - per section, a "Tăng / Giảm / Điều chỉnh" summary above the change list and a badge on each row.
 * Buff/nerf comes from the cron (one model call per section, midpatch-addendum-step.ts), never guessed
 * here: a number going up is a nerf as often as a buff (mana, requirements, cooldowns).
 *
 * Output is Markdown with `{{…}}` directive lines that article-markdown.ts renders (timeline, summary,
 * row badges). Pure and client-safe: the SSR page and the browser build the same HTML.
 */
import { CHANGE_HEADER_RE } from './article-vocab';

export type ChangeKind = 'buff' | 'nerf' | 'adjust';
export const CHANGE_KINDS: readonly ChangeKind[] = ['buff', 'nerf', 'adjust'];

export function isChangeKindList(v: unknown): v is ChangeKind[] {
  return Array.isArray(v) && v.every((k) => (CHANGE_KINDS as readonly string[]).includes(k as string));
}

interface Words {
  buff: string;
  nerf: string;
  adjust: string;
  /** Timeline title; {n} = number of small updates */
  head: string;
  balance: string;
  fixesOnly: string;
  /** {n} balance rows */
  changes: string;
  /** {n} bug fixes, after a balance part */
  fixes: string;
  /** {n} bug fixes, alone */
  fixesAlone: string;
  other: string;
}

const WORDS: Record<string, Words> = {
  vi: { buff: 'Tăng', nerf: 'Giảm', adjust: 'Điều chỉnh', head: 'Bản này đã có {n} bản cập nhật nhỏ', balance: 'Cân bằng', fixesOnly: 'Chỉ sửa lỗi', changes: '{n} thay đổi', fixes: '{n} sửa lỗi', fixesAlone: '{n} lỗi', other: 'Thay đổi nhỏ' },
  en: { buff: 'Buffs', nerf: 'Nerfs', adjust: 'Adjusted', head: '{n} mid-patch updates so far', balance: 'Balance', fixesOnly: 'Bug fixes only', changes: '{n} changes', fixes: '{n} bug fixes', fixesAlone: '{n} fixes', other: 'Small changes' },
  ko: { buff: '상향', nerf: '하향', adjust: '조정', head: '지금까지 소규모 업데이트 {n}회', balance: '밸런스', fixesOnly: '버그 수정만', changes: '변경 {n}건', fixes: '버그 수정 {n}건', fixesAlone: '수정 {n}건', other: '소규모 변경' },
  ja: { buff: '強化', nerf: '弱体化', adjust: '調整', head: 'これまでのミッドパッチ更新：{n}回', balance: 'バランス調整', fixesOnly: 'バグ修正のみ', changes: '変更{n}件', fixes: 'バグ修正{n}件', fixesAlone: '修正{n}件', other: '小さな変更' },
  'zh-tw': { buff: '加強', nerf: '削弱', adjust: '調整', head: '目前已有 {n} 次中期更新', balance: '平衡調整', fixesOnly: '僅修正錯誤', changes: '{n} 項變更', fixes: '{n} 項錯誤修正', fixesAlone: '{n} 項修正', other: '小幅變更' },
  th: { buff: 'บัฟ', nerf: 'เนิร์ฟ', adjust: 'ปรับ', head: 'มีอัปเดตกลางแพตช์แล้ว {n} ครั้ง', balance: 'ปรับสมดุล', fixesOnly: 'แก้บั๊กอย่างเดียว', changes: '{n} รายการ', fixes: 'แก้บั๊ก {n} รายการ', fixesAlone: 'แก้ {n} รายการ', other: 'ปรับเล็กน้อย' },
  id: { buff: 'Buff', nerf: 'Nerf', adjust: 'Disesuaikan', head: 'Sudah ada {n} pembaruan tengah patch', balance: 'Keseimbangan', fixesOnly: 'Hanya perbaikan bug', changes: '{n} perubahan', fixes: '{n} perbaikan bug', fixesAlone: '{n} perbaikan', other: 'Perubahan kecil' },
  'pt-br': { buff: 'Fortalecidos', nerf: 'Enfraquecidos', adjust: 'Ajustados', head: '{n} atualizações de meio de patch até agora', balance: 'Balanceamento', fixesOnly: 'Só correções', changes: '{n} mudanças', fixes: '{n} correções de bugs', fixesAlone: '{n} correções', other: 'Pequenas mudanças' },
  es: { buff: 'Mejoras', nerf: 'Debilitaciones', adjust: 'Ajustes', head: '{n} actualizaciones a mitad de parche', balance: 'Equilibrio', fixesOnly: 'Solo correcciones', changes: '{n} cambios', fixes: '{n} correcciones de errores', fixesAlone: '{n} correcciones', other: 'Cambios menores' },
};

export function midPatchWords(lang: string): Words {
  return WORDS[lang] ?? WORDS.en;
}

const fill = (s: string, n: number) => s.replace('{n}', String(n));

/** A directive field may not hold the separators. */
const field = (s: string) => s.replace(/[|{}:]/g, ' ').replace(/\s+/g, ' ').trim();

const cells = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isDivider = (line: string) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(line.trim());
const plainCell = (s: string) => s.replace(/\*\*|__|\*|`/g, '').trim();

/** Line range of the first change table ("… | Thay đổi" header), body rows only; null when none. */
function changeTable(lines: string[]): { from: number; to: number } | null {
  for (let i = 0; i + 1 < lines.length; i++) {
    const head = lines[i].trim();
    if (!head.startsWith('|') || !isDivider(lines[i + 1])) continue;
    const h = cells(head);
    if (h.length < 2 || h.length > 3 || !CHANGE_HEADER_RE.test(plainCell(h[1]))) continue;
    let to = i + 2;
    while (to < lines.length && lines[to].trim().startsWith('|')) to++;
    return { from: i + 2, to };
  }
  return null;
}

/** Rows of the section's change list, in order ([] when it has none). */
export function changeRows(body: string): Array<{ name: string; change: string }> {
  const lines = body.split('\n');
  const t = changeTable(lines);
  return t ? lines.slice(t.from, t.to).map((l) => ({ name: plainCell(cells(l)[0] ?? ''), change: plainCell(cells(l)[1] ?? '') })) : [];
}

/** Names in the first column of the section's change list, in order ([] when it has none). */
export function changeRowNames(body: string): string[] {
  return changeRows(body).map((r) => r.name);
}

/**
 * Bullet items outside tables: the bug fix lines of a section. A true count only because the writer
 * lists every fix Riot lists, one bullet each, and is rejected otherwise (checked against
 * riotBugFixCount in midpatch-addendum-step.ts); it used to keep "at most 5", and titles said
 * "5 sửa lỗi" for Riot's 10.
 */
export function bugFixCount(body: string): number {
  return body.split('\n').filter((l) => /^\s*[-*]\s+\S/.test(l)).length;
}

/** One-line description of a section for the timeline. */
export function sectionSummary(body: string, lang: string): string {
  const w = midPatchWords(lang);
  const rows = changeRowNames(body).length;
  const fixes = bugFixCount(body);
  if (rows) return [w.balance, fill(w.changes, rows), ...(fixes ? [fill(w.fixes, fixes)] : [])].join(' · ');
  if (fixes) return `${w.fixesOnly} · ${fill(w.fixesAlone, fixes)}`;
  return w.other;
}

/**
 * The section body with its kinds shown: a summary ({{kinds|…}} lines) right before the change list and
 * a {{kind:…:…}} badge in front of each row name. Unchanged when the kinds do not match the rows one to
 * one (a translation that merged or split rows): no badge is better than a wrong one.
 */
export function annotateChangeKinds(body: string, kinds: readonly ChangeKind[] | null | undefined, lang: string): string {
  if (!kinds?.length) return body;
  const lines = body.split('\n');
  const t = changeTable(lines);
  if (!t || t.to - t.from !== kinds.length) return body;
  const w = midPatchWords(lang);
  const names: Record<ChangeKind, string[]> = { buff: [], nerf: [], adjust: [] };
  const rows = lines.slice(t.from, t.to).map((line, j) => {
    const c = cells(line);
    const kind = kinds[j];
    names[kind].push(field(plainCell(c[0] ?? '')));
    c[0] = `{{kind:${kind}:${field(w[kind])}}} ${c[0] ?? ''}`;
    return `| ${c.join(' | ')} |`;
  });
  const summary = CHANGE_KINDS.filter((k) => names[k].length).map((k) => `{{kinds|${k}|${field(w[k])}|${names[k].join(', ')}}}`);
  return [...lines.slice(0, t.from - 2), ...summary, '', ...lines.slice(t.from - 2, t.from), ...rows, ...lines.slice(t.to)].join('\n');
}

/**
 * Timeline lines ({{mp-head|…}} + one {{mp-item|#anchor|date|summary}} per section, newest first).
 * `sections` carry the anchor of their "## " heading and a short date label.
 */
export function midPatchTimeline(sections: Array<{ anchor: string; date: string; body: string }>, lang: string): string {
  if (!sections.length) return '';
  const w = midPatchWords(lang);
  return [
    `{{mp-head|${field(fill(w.head, sections.length))}}}`,
    ...sections.map((s) => `{{mp-item|#${s.anchor}|${field(s.date)}|${field(sectionSummary(s.body, lang))}}}`),
  ].join('\n');
}
