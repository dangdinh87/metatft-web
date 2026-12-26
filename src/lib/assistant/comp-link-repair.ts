/**
 * Repairs comp links the model pointed at the wrong comp. The answer names a comp in a bullet and puts
 * its link right after; with similar names side by side the model copies the neighbour's path
 * (Choncc 14/12/2026: "Tốc Kích Zeri … [Xem đội hình →](/comps/…ionicspark19-gwen19-vi19)", the
 * Ionic Spark Zeri comp). The comp NAME in the text is what the reader trusts, so the link follows it.
 *
 * Pure (no DOM, no fetch): the widget runs it on every render with the live comps it already loads.
 */
import { tftData } from '../../data/gameData';
import type { MetaComp } from '../../types/tft';
import { COMP_ID_SOURCE } from '../comp-id-pattern';

type NamedComp = Pick<MetaComp, 'id' | 'name' | 'nameEn'>;

const COMP_LINK = new RegExp(`\\]\\(\\s*(?:https?://[^/\\s)]*)?/comps/(${COMP_ID_SOURCE})\\s*\\)`, 'gi');
const COMP_PATH = new RegExp(`/comps/${COMP_ID_SOURCE}`, 'i');
const BULLET_START = /^\s*(?:[-*•]|\d+[.)])\s+/;
/** How far up a link-only line looks for the bullet it belongs to. */
const MAX_LOOKBACK = 3;

/** Lowercase, no accents, đ → d, one space between words, punctuation as "|", padded for word matching. */
export function fold(s: string): string {
  return ` ${s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    // Punctuation stays as a "|" token: "**Swiftstriker Zeri** (Vi, Zeri)" ends the name before "Vi"
    .replace(/[^a-z0-9\s]/g, ' | ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

/** First word of every champion name, folded ("miss", "dr", "kobuko"…), built once on first use. */
let champWords: Set<string> | null = null;
export function startsWithChampion(rest: string): boolean {
  if (!champWords) {
    champWords = new Set();
    for (const c of tftData.champions)
      for (const n of [c.name, c.nameEn]) if (n) champWords.add(fold(n).trim().split(' ')[0]);
  }
  return champWords.has(rest.trim().split(' ')[0]);
}

/**
 * Comps whose full name appears in the text. A name inside a longer matched name does not count
 * ("Cổ Phong Xayah" is not named by "Cổ Phong Xayah Miss Fortune").
 */
export function compsNamedIn(text: string, comps: NamedComp[]): NamedComp[] {
  const hay = fold(text);
  const hits: Array<{ comp: NamedComp; key: string }> = [];
  for (const comp of comps) {
    const keys = [comp.name, comp.nameEn].filter((n): n is string => Boolean(n && n.trim().length >= 4)).map(fold);
    // "Hyperpop Ziggs Kobuko" names a longer comp than "Hyperpop Ziggs": a champion right after is not the end
    const named = (k: string) => {
      const at = hay.indexOf(k);
      return at >= 0 && !startsWithChampion(hay.slice(at + k.length));
    };
    const key = keys.filter(named).sort((a, b) => b.length - a.length)[0];
    if (key) hits.push({ comp, key });
  }
  return hits.filter((h) => !hits.some((o) => o !== h && o.key.length > h.key.length && o.key.includes(h.key))).map((h) => h.comp);
}

/** The text a link on `lines[i]` (starting at column `col`) belongs to: its bullet up to the link. */
function contextOf(lines: string[], i: number, col: number, comps: NamedComp[]): string {
  // Only what follows the previous link on this line: "[A](/comps/a) · [B](/comps/b)" — B's context is B
  const head = lines[i].slice(0, col);
  // (a plain "(…)" in the sentence, "Kayle (Cuồng Đao, …)", is not a link and does not cut it)
  const prevLink = [...head.matchAll(/\]\([^)\s]*\)/g)].pop();
  const before = prevLink ? head.slice(prevLink.index! + prevLink[0].length) : head;
  // A label that is itself a comp name ("[Tốc Kích Zeri](…)") wins over the text around it
  const label = before.match(/\[([^\]]*)$/)?.[1];
  if (label && compsNamedIn(label, comps).length === 1) return label;
  // A label-only link like "[Xem đội hình →]" on its own line: the comp is named in the bullet above
  const linkOnly = !before.replace(/\[[^\]]*$/, '').replace(/[\s*>-]/g, '');
  if (!linkOnly || BULLET_START.test(lines[i])) return before;
  const parts = [before];
  for (let j = i - 1; j >= 0 && j >= i - MAX_LOOKBACK; j--) {
    if (!lines[j].trim()) break;
    if (/\/comps\//.test(lines[j])) break; // the previous comp's link: its bullet is not ours
    parts.unshift(lines[j]);
    if (BULLET_START.test(lines[j])) break;
  }
  return parts.join(' ');
}

/** Rewrites a /comps/<id> link to the one comp its bullet names, when it points elsewhere. */
export function repairCompLinks(text: string, comps: NamedComp[]): string {
  if (!comps.length || !text.includes('/comps/')) return text;
  const lines = text.split('\n');
  return lines
    .map((line, i) =>
      line.replace(COMP_LINK, (match, id: string, offset: number) => {
        const named = compsNamedIn(contextOf(lines, i, offset, comps), comps);
        if (named.length !== 1 || named[0].id === id) return match;
        // Several comps named, or the link already points at one of them: leave it to the model
        return match.replace(COMP_PATH, `/comps/${named[0].id}`);
      }),
    )
    .join('\n');
}
