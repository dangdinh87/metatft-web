import statLabels from '../data/i18n/stat-labels.json';

/**
 * Riot trait text, cleaned into display lines. Shared by the trait tooltip and the trait detail page.
 *
 * CDragon text arrives with its numeric variables stripped ("% (SMPT) , +% (SMPT)"): drop orphan "%".
 * It also carries in-game counters and score tables ("Current Score: ?", "High Scores:", a column of
 * numbers) and unique traits often repeat the intro as "(1) …": none of that helps on a website.
 */
const cleanLine = (l: string) => l.replace(/(^|\s)%(?=\s|$)/g, '$1').replace(/\s{2,}/g, ' ').trim();

const BREAKPOINT = /^\(\d+\)\s*/;

const isNumbers = (l: string) => /^[\d\s.,%+-]+$/.test(l);

const isNoise = (l: string, next: string | undefined) =>
  isNumbers(l) || // bare numbers (score tables)
  /\?\s*$/.test(l) || // live counters with no value outside a game ("Current Score: ?")
  (/:\s*$/.test(l) && next !== undefined && isNumbers(next)); // a label heading a column of numbers ("High Scores:")

const words = (l: string) =>
  new Set(
    l
      .toLowerCase()
      .replace(/^\(\d+\)\s*/, '')
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2)
  );

function nearDuplicate(a: string, b: string): boolean {
  const wa = words(a);
  const wb = words(b);
  if (wa.size === 0 || wb.size === 0) return false;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared / Math.min(wa.size, wb.size) >= 0.6;
}

/** `keepRaw` filters raw lines before cleaning (the detail page drops "Label: %, %" templates there). */
export function cleanTraitDescLines(desc: string, keepRaw: (raw: string) => boolean = () => true): string[] {
  const lines = desc
    ? desc
        .split(/\n+/)
        .map((s) => s.trim())
        .filter((s) => s && keepRaw(s))
        .map(cleanLine)
        .filter(Boolean)
    : [];
  const out = lines.filter((l, i, arr) => !isNoise(l, arr[i + 1]));
  // Unique traits repeat the intro as their single breakpoint line ("(1) …"). Merge only that shape
  // (one "(n)" line, right after the intro) so multi-breakpoint tables stay intact. Keep whichever
  // copy carries more numbers ("(1) … 450 Máu … 15% Chống Chịu" beats a number-free summary).
  const breakpointLines = out.filter((l) => BREAKPOINT.test(l));
  if (out.length >= 2 && breakpointLines.length === 1 && BREAKPOINT.test(out[1]) && !BREAKPOINT.test(out[0]) && nearDuplicate(out[0], out[1])) {
    const numbers = (l: string) => (l.replace(BREAKPOINT, '').match(/\d+(?:[.,]\d+)?/g) ?? []).length;
    if (numbers(out[1]) > numbers(out[0])) out[0] = out[1];
    out.splice(1, 1);
  }
  return out;
}

const STAT_NAME = [...new Set(Object.values(statLabels).flatMap((names) => Object.values(names)))]
  .sort((a, b) => b.length - a.length)
  .map((w) => w.replace(/[.]/g, '\\.'))
  .join('|');
const STAT_NAMES = new RegExp(`\\(((?:${STAT_NAME})(?: \\+ (?:${STAT_NAME}))*)\\)`, 'gu');

/**
 * Stat names CDragon wraps in parentheses where the game draws a stat glyph ("(Tốc Độ Đánh) 25%", "2% (SMCK + SMPT)")
 * read as plain words; "; " before one becomes " · " ("1 Nhạc Cụ · Tốc Độ Đánh 25%, Năng Lượng 5"). Only a capitalised
 * name of letters, spaces and "+" is unwrapped, so prose in parentheses ("(trừ các tộc/hệ độc nhất)") stays.
 * Apply to display lines only, after garbled-line checks that look for the parentheses.
 */
export function readableStatText(line: string): string {
  return line
    .replace(/;\s*(?=\(\p{Lu})/gu, ' · ')
    .replace(/\((\p{Lu}[\p{L} +]{1,23})\)/gu, '$1')
    // Scripts without capitals: only our own stat names ("(공격 속도) 25%")
    .replace(STAT_NAMES, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** A score table ("High Scores:" + a column of numbers), compacted for one line: "50k · 80k · … · 1M". */
export function traitScoreTable(desc: string): { label: string; values: string[] } | null {
  const lines = (desc || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  for (let i = 0; i < lines.length - 1; i++) {
    if (!/:\s*$/.test(lines[i])) continue;
    const values: string[] = [];
    for (let j = i + 1; j < lines.length && /^\d+$/.test(lines[j]); j++) values.push(compactNumber(Number(lines[j])));
    if (values.length >= 2) return { label: lines[i].replace(/:\s*$/, ''), values };
  }
  return null;
}

function compactNumber(n: number): string {
  if (n >= 1_000_000 && n % 100_000 === 0) return `${n / 1_000_000}M`;
  if (n >= 1_000 && n % 100 === 0) return `${n / 1_000}k`;
  return String(n);
}
