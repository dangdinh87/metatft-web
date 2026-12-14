/**
 * Puts the real tier and avg placement back when the model wrote other numbers for a comp it names.
 * Choncc 14/12/2026: DATA said "Tốc Kích Zeri (hạng B, TB 4.55)" and the reply read "Tốc Kích Zeri là
 * ngon nhất, hạng A, hạng trung bình 4.48" — no 4.48 or A anywhere in the prompt. The prompt already
 * says to quote DATA; a small model still invents, so the widget checks every comp it names.
 *
 * Only the numbers the model was given are used (the X-Assistant-Comps header, same region), never a
 * fresher client copy. Conservative: a number is replaced only when it follows ONE comp name in the
 * same sentence with no champion or item named in between ("Zeri có TB 3.86 khi ra sân" is Zeri's).
 *
 * Pure (no DOM, no fetch).
 */
import { tftData } from '../../data/gameData';
import type { MetaComp } from '../../types/tft';
import { fold, startsWithChampion } from './comp-link-repair';

export type StatComp = Pick<MetaComp, 'id' | 'name' | 'nameEn' | 'tier' | 'avgPlace'>;

/** How far after a comp name its numbers may sit. */
const MAX_WINDOW = 160;

const TIER_PATTERNS: RegExp[] = [
  // "hạng A" / "bậc S+" — uppercase letter only: "hạng ba" (3rd place) and "hạng trung bình" never match
  /((?:[Hh]ạng|[Bb]ậc)\s+)(S\+|[SABCD])(?![\p{L}\p{N}+])/u,
  /(\b[Tt]ier\s+)(S\+|[SABCD])(?![\p{L}\p{N}+])/u,
  /()(S\+|[SABCD])(?=[- ]tier\b)/u,
];
const AVG_PATTERN =
  /((?:hạng trung bình|trung bình|TB|avg\.?(?:\s+placement)?|average(?:\s+placement)?)\s*(?:là|of|:)?\s*)(\d[.,]\d{1,2})(?!\d)/iu;
const SENTENCE_END = /[.!?](?=\s+[\p{Lu}[*-]|\s*$)/u;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Folded champion and item names (word-padded), built once: a stat after one of them is not the comp's. */
let entityNames: string[] | null = null;
function namesAnEntity(text: string): boolean {
  if (!entityNames) {
    const set = new Set<string>();
    for (const c of tftData.champions) for (const n of [c.name, c.nameEn]) if (n) set.add(fold(n));
    for (const i of tftData.items) for (const n of [i.name, i.nameEn]) if (n && n.length >= 4) set.add(fold(n));
    entityNames = [...set].filter((n) => n.trim().length >= 2);
  }
  const hay = fold(text);
  return entityNames.some((n) => hay.includes(n));
}

type Hit = { start: number; end: number; comp: StatComp };

/** Every place a comp's full name is written in the line, longest name winning where two overlap. */
function compHits(line: string, comps: StatComp[]): Hit[] {
  const hits: Hit[] = [];
  for (const comp of comps) {
    for (const name of new Set([comp.name, comp.nameEn].filter((n): n is string => Boolean(n && n.trim().length >= 4)))) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name.trim()).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'giu');
      for (const m of line.matchAll(re)) {
        const end = m.index! + m[0].length;
        // "Hyperpop Ziggs Kobuko" is a longer (older) comp name than "Hyperpop Ziggs": not this comp
        if (startsWithChampion(fold(line.slice(end, end + 30)))) continue;
        hits.push({ start: m.index!, end, comp });
      }
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  return hits.filter((h, i) => !hits.some((o, j) => j !== i && o.start <= h.start && o.end >= h.end && o.end - o.start > h.end - h.start));
}

const formatAvg = (n: number, sample: string) => {
  const s = n.toFixed(2);
  return sample.includes(',') ? s.replace('.', ',') : s;
};

/** Rewrites the tier / avg placement written right after a comp's name to the values the model was given. */
export function repairCompStats(text: string, comps: StatComp[]): string {
  if (!comps.length) return text;
  return text
    .split('\n')
    .map((line) => {
      const hits = compHits(line, comps);
      if (!hits.length) return line;
      let out = '';
      let cursor = 0;
      hits.forEach((hit, i) => {
        if (hit.start < cursor) return; // inside an earlier hit's window
        const nextStart = hits.slice(i + 1).find((h) => h.start >= hit.end)?.start ?? line.length;
        let windowEnd = Math.min(nextStart, hit.end + MAX_WINDOW);
        const stop = line.slice(hit.end, windowEnd).search(SENTENCE_END);
        if (stop >= 0) windowEnd = hit.end + stop;
        let window = line.slice(hit.end, windowEnd);

        for (const re of TIER_PATTERNS) {
          const m = window.match(re);
          if (!m || namesAnEntity(window.slice(0, m.index))) continue;
          if (m[2] !== hit.comp.tier) {
            const at = m.index! + m[1].length;
            window = window.slice(0, at) + hit.comp.tier + window.slice(at + m[2].length);
          }
          break;
        }
        const avg = window.match(AVG_PATTERN);
        if (avg && !namesAnEntity(window.slice(0, avg.index))) {
          const real = formatAvg(hit.comp.avgPlace, avg[2]);
          if (Math.abs(parseFloat(avg[2].replace(',', '.')) - hit.comp.avgPlace) >= 0.015) {
            const at = avg.index! + avg[1].length;
            window = window.slice(0, at) + real + window.slice(at + avg[2].length);
          }
        }
        out += line.slice(cursor, hit.end) + window;
        cursor = windowEnd;
      });
      return out + line.slice(cursor);
    })
    .join('\n');
}
