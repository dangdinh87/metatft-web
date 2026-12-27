/**
 * Riot's patch notes page as a flat outline: section titles, short headings and every list line with its depth.
 * The same page exists in each site language with (almost) the same lines in the same order, so the outline of two
 * languages can be laid side by side (alignOutlines): numbers and names are the anchors, plain sentences are paired
 * only between two anchors with the same number of lines on both sides.
 *
 * Pure (no fetch, no DOM): the Worker's patch watch builds one outline per language while it has the page open.
 */

export interface OutlineNode {
  /** -2 section title, -1 title inside a section, 0 short heading or paragraph, ≥1 list line (its depth) */
  level: number;
  text: string;
}

/** Longer paragraphs are Riot's commentary, never a heading or a change */
const MAX_HEADING = 70;

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—', rarr: '→', hellip: '…' };

function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITY[n.toLowerCase()] ?? m)
    .replace(/[\s\u00a0]+/g, ' ')
    .trim();
}

function bodyNodes(html: string, out: OutlineNode[]): void {
  let depth = 0;
  let buf = '';
  const flush = () => {
    const text = decode(buf);
    buf = '';
    if (text && (depth > 0 || text.length <= MAX_HEADING)) out.push({ level: depth, text });
  };
  for (const part of html.split(/(<[^>]+>)/)) {
    const tag = /^<(\/?)([a-z0-9]+)/i.exec(part);
    if (!tag) {
      buf += part;
      continue;
    }
    const name = tag[2].toLowerCase();
    if (name === 'ul' || name === 'ol') {
      flush();
      depth = Math.max(0, depth + (tag[1] ? -1 : 1));
    } else if (/^(li|p|br|h[1-6]|div|blockquote|tr)$/.test(name)) flush();
  }
  flush();
}

interface Blade {
  title?: string;
  characters?: Array<{ changes?: Array<{ title?: string; description?: { body?: string } }> }>;
}

function findBlades(node: unknown): Blade[] {
  if (!node || typeof node !== 'object') return [];
  const blades = (node as { blades?: unknown }).blades;
  if (Array.isArray(blades)) return blades as Blade[];
  for (const v of Object.values(node)) {
    const hit = findBlades(v);
    if (hit.length) return hit;
  }
  return [];
}

/** The outline of one patch notes page (its __NEXT_DATA__) */
export function patchOutline(nextData: unknown): OutlineNode[] {
  const out: OutlineNode[] = [];
  for (const blade of findBlades(nextData)) {
    if (!blade.characters) continue;
    out.push({ level: -2, text: decode(blade.title ?? '') });
    for (const character of blade.characters) {
      for (const change of character.changes ?? []) {
        out.push({ level: -1, text: decode(change.title ?? '') });
        bodyNodes(change.description?.body ?? '', out);
      }
    }
  }
  return out;
}

const ARROW = /→|⇒|➔|->|>>/;

/** The numbers of a line, written the same in every language: "1.160" and "1,160" → 1160, "4,5" → 4.5 */
export function numbersOf(text: string): string {
  return (text.replace(/(\d)[.,\s](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.')).join('|');
}

/** What two lines must share to be the same line: arrow + numbers, or the very same words (a champion's name) */
function anchorOf(node: OutlineNode): string {
  const numbers = numbersOf(node.text);
  if (numbers && ARROW.test(node.text)) return `>${numbers}`;
  return numbers ? `#${numbers}` : '';
}

const sameWords = (a: string, b: string) => a.replace(/[’‘]/g, "'").toLowerCase() === b.replace(/[’‘]/g, "'").toLowerCase();

/**
 * For each list line of `en`, the index of the same line in `other` (absent when there is none). First the lines that
 * carry an anchor (longest common subsequence), then the plain sentences between two anchors, one by one, when both
 * pages have the same number of lines there and the same nesting (a page may sit one level deeper as a whole).
 */
export function alignOutlines(en: readonly OutlineNode[], other: readonly OutlineNode[]): Map<number, number> {
  const lines = (nodes: readonly OutlineNode[]) => nodes.map((n, i) => ({ i, n, key: anchorOf(n) })).filter((x) => x.n.level > 0);
  const a = lines(en);
  const b = lines(other);
  const same = (x: (typeof a)[number], y: (typeof b)[number]) => (x.key || y.key ? x.key === y.key : sameWords(x.n.text, y.n.text));
  const w = b.length + 1;
  const best = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      best[i * w + j] = same(a[i], b[j]) ? 1 + best[(i + 1) * w + j + 1] : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
    }
  }
  const map = new Map<number, number>();
  let prev = { i: -1, j: -1 };
  const closeGap = (i: number, j: number) => {
    const size = i - prev.i - 1;
    const shift = (x: number, y: number) => (a[x] && b[y] ? b[y].n.level - a[x].n.level : undefined);
    const nesting = shift(prev.i, prev.j) ?? shift(i, j);
    if (size === j - prev.j - 1) {
      const gap = Array.from({ length: size }, (_, k) => [prev.i + 1 + k, prev.j + 1 + k]);
      if (gap.every(([x, y]) => shift(x, y) === nesting)) for (const [x, y] of gap) map.set(a[x].i, b[y].i);
    }
    prev = { i, j };
  };
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (same(a[i], b[j])) {
      map.set(a[i].i, b[j].i);
      closeGap(i++, j++);
    } else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++;
    else j++;
  }
  closeGap(a.length, b.length);
  return map;
}

/** The list lines a line sits under, outermost first */
export function parentsOf(nodes: readonly OutlineNode[], line: number): number[] {
  const out: number[] = [];
  let level = nodes[line].level;
  for (let i = line - 1; i >= 0 && level > 1 && nodes[i].level > 0; i--) {
    if (nodes[i].level < level) {
      out.unshift(i);
      level = nodes[i].level;
    }
  }
  return out;
}

export interface ParsedChange {
  label: string;
  from: string;
  to: string;
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s:：,.–—-]+|[\s:：,;]+$/g, '').trim();

/** "Shield: 200/300 AP → 250/325 AP" → its label, old and new value; null when the line has no arrow */
export function parseChange(text: string): ParsedChange | null {
  const parts = text.split(ARROW);
  if (parts.length !== 2) return null;
  const to = parts[1].replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  const left = parts[0];
  const colon = Math.max(left.lastIndexOf(': '), left.lastIndexOf('：'), left.endsWith(':') ? left.length - 1 : -1);
  if (colon >= 0) return { label: tidy(left.slice(0, colon)), from: left.slice(colon + 1).trim(), to };
  // "Upfront heal 30% → 40%"
  const m = /^(\D*[\p{L})%])\s+([+-]?\d.*)$/u.exec(left.trim());
  return m ? { label: tidy(m[1]), from: m[2].trim(), to } : { label: '', from: left.trim(), to };
}
