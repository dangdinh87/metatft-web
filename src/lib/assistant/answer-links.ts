/**
 * Every link of a Choncc answer, checked before the reader sees it: written right, on the page its label names, and
 * alive. The model breaks links in more ways than the prompt can forbid; of the 129 answers of 20/12–26/12/2026, 18 had
 * one that was dead, went elsewhere or showed as raw text.
 *
 * Pure (no DOM, no fetch): the widget runs it on every render. Tested by `npm run test:assistant-links`.
 */
import { OFFBEAT_COMPS } from '../../data/metaComps';
import { tftData } from '../../data/gameData';
import type { MetaComp } from '../../types/tft';
import { findCompOrMergeHome } from '../comp-merge-home';
import { entitySlugFromId } from '../seo/entity-slugs';
import { DEFAULT_SITE_ORIGIN } from '../seo/site-config';
import { canonicalRedirectPath, parseSitePath } from '../seo/site-routes';
import { repairCompLinks } from './comp-link-repair';

const LINK = /\[([^\]\n]+)\]\(\s*([^)\s]*)\s*\)/g;
/** A path of this site written in the open, with or without brackets around it */
const BARE_PATH = /\s*\(\s*(\/(?:champions|items|traits|augments|comps|stats|database|news|tools)(?:\/[\w%.-]+)?)\s*\)|(?<=[\p{L}\p{N}*])\s+(\/(?:champions|items|traits|augments|comps)\/[\w%-]+)/gu;
/** "Xem đội hình →", "View comp →": says nothing once its link is gone */
const CALL_TO_OPEN = /^(?:xem|view|see|open|mở)\b[^.!?]*→?\s*$/iu;

const pathOf = (target: string): string => target.split(/[?#]/)[0];
const isRoute = (target: string): boolean => Boolean(parseSitePath(pathOf(target)));
const fold = (s: string): string => s.replace(/[*_`]/g, '').trim().toLowerCase();

/** Champion / item / trait / augment name (lowercased) → its unprefixed pages, built once on first use */
let namePaths: Map<string, string[]> | null = null;
function pathsForName(label: string): string[] {
  if (!namePaths) {
    const map = new Map<string, string[]>();
    const add = (e: { name: string; nameEn?: string }, segment: string, slug: string | undefined) => {
      if (!slug) return;
      for (const n of new Set([e.name, e.nameEn])) if (n) map.set(fold(n), [...(map.get(fold(n)) ?? []), `/${segment}/${slug}`]);
    };
    for (const c of tftData.champions) add(c, 'champions', entitySlugFromId('unit', c.apiName, 'en'));
    for (const i of tftData.items) add(i, 'items', entitySlugFromId('item', i.apiName, 'en'));
    for (const t of tftData.traits) add(t, 'traits', entitySlugFromId('trait', t.apiName, 'en'));
    for (const a of tftData.augments) add(a, 'augments', entitySlugFromId('augment', a.apiName, 'en'));
    namePaths = map;
  }
  return namePaths.get(fold(label)) ?? [];
}

/** The page a target means: bài dị are rows of /bai-di, `?comp=` is a comp's own page. */
function pageOf(target: string): string {
  const comp = target.match(/^\/comps\/([^/?#]+)/)?.[1] ?? target.match(/^\/(?:bai-di)?\?(?:.*&)?comp=([^&#]+)/)?.[1];
  if (comp?.startsWith('baidi-')) return OFFBEAT_COMPS.some((c) => c.id === comp) ? `/bai-di?comp=${comp}` : '/bai-di';
  return comp && target.startsWith('/?') ? `/comps/${comp}` : target;
}

/** Pages a name's link may end up on by mistake: another entity's, or a page of numbers. A comp or an article may be meant. */
function mayBeAnotherPage(target: string): boolean {
  const route = parseSitePath(pathOf(target));
  if (!route || route.news) return false;
  return route.detail ? route.detail.kind !== 'comp' : route.tab === 'explorer' || route.tab === 'database';
}

/**
 * Repairs the target of each markdown link. Models break them despite the prompt (Choncc tests 08/12 and 26/12/2026):
 * - absolute links: "https://MetaTFT.cc/comps/x", "https://metaftf.cc/items/x", even metatft.com;
 * - relative links without the leading slash: "items/infinity-edge" (dead on a detail page);
 * - guessed slugs: "/items/bf-sword" for Kiếm B.F., "/items/gauntlet" for Găng Đấu Tập;
 * - an augment's name on a link to /stats, one item's name on another item's page.
 * A label that is a name wins over the path. Anything still unknown is left as is and renders as plain text.
 */
export function normalizeAssistantLinks(text: string): string {
  return text.replace(LINK, (match, label: string, raw: string) => {
    const abs = raw.match(/^https?:\/\/([^/\s]*)(\/.*)?$/i);
    if (!abs && /^[a-z][a-z0-9+.-]*:/i.test(raw)) return match; // mailto:, javascript:… stay text
    let target = abs ? abs[2] || '/' : raw.startsWith('/') ? raw : `/${raw}`;
    if (target.startsWith('//')) target = '';
    // "/comps", "/units/ahri", "/champions/leesin": what the site itself redirects
    if (target && !isRoute(target)) target = canonicalRedirectPath(pathOf(target)) ?? target;
    const named = pathsForName(label);
    if (target && isRoute(target)) {
      const page = pageOf(target);
      const wrong = named.length > 0 && !named.includes(pathOf(page)) && mayBeAnotherPage(page);
      return `[${label}](${wrong ? named[0] : page})`;
    }
    return named.length ? `[${label}](${named[0]})` : match;
  });
}

/** "[A](/x]" and "[A] (/x)" → "[A](/x)" */
const closeLinks = (text: string): string =>
  text.replace(/\[([^\]\n]+)\][ \t]*\(\s*(\/[^\s)\]]*)[\])]/g, '[$1]($2)');

/** The link the text stops in ("[Illbeats Draven](/comps/s19-il", "Heartsteel (/trai") shows without its path until it is whole */
const dropUnfinishedLink = (text: string): string =>
  text.replace(/\[([^\]\n]*)(?:\](?:\([^)\n]*)?)?$/, '$1').replace(/\s*\(\/[a-z][^\s)]*$/, '').replace(/ +$/, '');

/** "Heartsteel (/traits/heartsteel)": the path goes onto the name before it, or goes away. Links are left alone. */
function linkBarePaths(text: string): string {
  const parts = text.split(/(\[[^\]\n]+\]\([^)\n]*\))/);
  return parts
    .map((part, i) => {
      if (i % 2 === 1) return part;
      let out = '';
      let from = 0;
      for (const m of part.matchAll(BARE_PATH)) {
        const target = m[1] ?? m[2];
        let before = out + part.slice(from, m.index);
        const words = before.match(/[^\s*[\]()]+(?: [^\s*[\]()]+){0,4}$/)?.[0].split(' ') ?? [];
        for (let n = 0; n < words.length; n++) {
          const name = words.slice(n).join(' ');
          if (!pathsForName(name).includes(target)) continue;
          before = `${before.slice(0, before.length - name.length)}[${name}](${target})`;
          break;
        }
        out = before;
        from = m.index + m[0].length;
      }
      return out + part.slice(from);
    })
    .join('');
}

/** Where the "(" opened just before `from` closes on its line, links' own brackets skipped; -1 when the model never closed it */
function closingBracket(text: string, from: number): number {
  for (let i = from, depth = 1; i < text.length && text[i] !== '\n'; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i;
  }
  return -1;
}

/**
 * "Smeech ([Smeech](/champions/smeech), hạng B)" → "[Smeech](/champions/smeech) (hạng B)": the prompt asks for the link on
 * the name, and now and then the model writes the name, then the link in brackets, which it may leave open (01/01/2027).
 */
function dropDoubledNames(text: string): string {
  let out = text;
  for (const m of [...text.matchAll(/[ \t]*\(\s*(\[([^\]\n]+)\]\([^)\n]*\))/g)].reverse()) {
    const [opened, link, label] = m;
    const before = out.slice(0, m.index);
    const name = label.replace(/\*/g, '').trim();
    const linked = before.match(/\[([^\]\n]+)\]\([^)\n]*\)\*{0,2}$/)?.[1];
    const stars = before.match(/\*{0,2}$/)![0];
    const plain = before.slice(0, before.length - stars.length);
    const lead = plain.slice(0, -name.length);
    const isSaid = linked !== undefined ? fold(linked) === fold(name) : fold(plain.slice(-name.length)) === fold(name) && !/[\p{L}\p{N}]$/u.test(lead);
    if (!isSaid) continue;
    const head = linked !== undefined ? before : `${lead}${link}${stars}`;
    const end = m.index + opened.length;
    const close = closingBracket(out, end);
    const inside = close < 0 ? '' : out.slice(end, close).replace(/^[\s,;:–-]+/, '').trim();
    const rest = close < 0 ? out.slice(end) : `${inside ? ` (${inside})` : ''}${out.slice(close + 1)}`;
    out = head + rest;
  }
  return out;
}

const bareId = (id: string): string => id.replace(/[^a-z]/gi, '').toLowerCase();

/** A comp page exists only for the comps of the list: an id that is none of them loses its link */
function dropDeadCompLinks(text: string, comps: MetaComp[]): string {
  return text
    .split('\n')
    .flatMap((line) => {
      let dropped = false;
      const out = line.replace(LINK, (match, label: string, target: string) => {
        const id = target.match(/^\/comps\/([^/?#]+)$/)?.[1];
        if (!id) return match;
        const home = findCompOrMergeHome(comps, id);
        if (home) return `[${label}](/comps/${home.id})`;
        const near = comps.filter((c) => bareId(c.id) === bareId(id));
        if (near.length === 1) return `[${label}](/comps/${near[0].id})`;
        if (!CALL_TO_OPEN.test(label)) return label;
        dropped = true;
        return '';
      });
      if (!dropped) return [out];
      const rest = out.trimEnd();
      return /[\p{L}\p{N}]/u.test(rest) ? [rest] : [];
    })
    .join('\n');
}

/** Links that are no page of this site show as their label */
const unlinkUnknown = (text: string): string =>
  text.replace(LINK, (match, label: string, target: string) => (target.startsWith('/') && isRoute(target) ? match : label));

export interface AnswerLinkOptions {
  /** Comps the reader's widget has */
  comps: MetaComp[];
  /** `comps` is the live list, not the bundled one shown until it loads: only then is an id missing from it dead */
  live: boolean;
}

export function repairAnswerLinks(text: string, { comps, live }: AnswerLinkOptions): string {
  const tidy = normalizeAssistantLinks(dropDoubledNames(linkBarePaths(dropUnfinishedLink(closeLinks(text)))));
  const named = repairCompLinks(tidy, comps);
  return unlinkUnknown(live ? dropDeadCompLinks(named, comps) : named);
}

/** What "Sao chép" puts on the clipboard: no markdown, and comps with an address that opens anywhere, given once */
export function answerPlainText(text: string): string {
  const given = new Set<string>();
  return text
    .replace(LINK, (_, label: string, target: string) => {
      if (!/^\/(?:comps\/|bai-di)/.test(target)) return label;
      if (given.has(target)) return CALL_TO_OPEN.test(label) ? '' : label;
      given.add(target);
      return `${label.replace(/\s*→\s*$/, '')}: ${DEFAULT_SITE_ORIGIN}${target}`;
    })
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
