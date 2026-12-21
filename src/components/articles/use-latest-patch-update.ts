/**
 * The newest patch update (new patch notes or a mid-patch section on them) and whether this reader
 * has seen it, shared by the header ("Mới" on Tin tức), the tier list's patch line, the news cards
 * ("Cập nhật 8/12") and the news order. Pure rules: lib/articles/patch-update-notice.ts.
 *
 * Loaded once when the browser is idle (two CDN-cached GETs), then again when a tab that stayed open
 * becomes visible and the last check is over 30 minutes old, so a long-open tab still learns about a
 * patch. Opening the article marks it read (localStorage). Never throws; null when unknown.
 */
import { useEffect, useState } from 'react';
import { loadLocalizedArticleMeta, mergeArticles } from '../../content/articles/articles-index';
import { articlesInLang, formatMonthDay } from '../../lib/articles/midpatch-addendum-merge';
import {
  isPatchUpdateUnread,
  newestPatchArticle,
  summarizeAddendum,
  parseReadTimes,
  patchUpdateOf,
  type PatchUpdate,
  type ReadTimes,
} from '../../lib/articles/patch-update-notice';
import { tx } from '../../lib/i18n/tx';
import { langFromPathname } from '../../lib/seo/site-config';
import { fetchMidPatchAddenda, loadAutoArticles } from './use-all-articles';

export type { PatchUpdate };

const READ_KEY = 'mtft_patch_read';
const RECHECK_MS = 30 * 60 * 1000;

let update: PatchUpdate | null = null;
let checkedAt = 0;
let loading: Promise<void> | null = null;
let read: ReadTimes | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function readTimes(): ReadTimes {
  if (read) return read;
  try {
    read = parseReadTimes(window.localStorage.getItem(READ_KEY));
  } catch {
    read = {};
  }
  return read;
}

async function load(): Promise<void> {
  const lang = langFromPathname(window.location.pathname);
  // Hand-written + auto-written (a new patch's notes are auto-written within ~30 min of Riot's post),
  // only what this language lists: a notice must not send an /en reader to a Vietnamese-only article
  const list = articlesInLang(mergeArticles(await loadAutoArticles(true)), lang);
  const newest = newestPatchArticle(list);
  if (!newest) {
    update = null;
  } else {
    // Sections live on the patch notes (a mid-patch article points at them via midpatch.of); each one
    // links to its own article when the server found it published in this language
    const notesSlug = newest.midpatch?.of ?? newest.slug;
    const notes = list.find((a) => a.slug === notesSlug && !a.midpatch);
    const addenda = await fetchMidPatchAddenda(notesSlug, lang);
    const fromNotes = notes ? patchUpdateOf(notes, addenda) : null;
    const fromChild = newest.midpatch ? patchUpdateOf(newest, []) : null;
    // A mid-patch article newer than every section written in this language (its section is not
    // translated yet) still wins; otherwise the newest section, which points at the same article
    const next =
      fromChild && (!fromNotes || fromNotes.kind === 'patch' || fromChild.at > fromNotes.at) ? fromChild : (fromNotes ?? fromChild!);
    const section = next.heading ? addenda.find((a) => a.heading === next.heading) : undefined;
    if (next.kind === 'midpatch' && section) next.summary = summarizeAddendum(section);
    if (next.kind === 'patch') {
      const src = notes ?? newest;
      // The bubble's line is the article's description: in its own language off Vietnamese (a hand-written
      // article's translation lives in content/articles/i18n; an auto-written one already came localized from
      // /api/news/articles?lang=). It showed the Vietnamese one on /ko, /en… (owner 22/12/2026)
      const localized = lang === 'vi' ? null : await loadLocalizedArticleMeta(lang).catch(() => null);
      next.description = lang === 'vi' ? src.description : localized?.[src.slug]?.description ?? (src.langs?.includes(lang) ? src.description : '');
    }
    update = next;
  }
  checkedAt = Date.now();
  emit();
}

function check(): void {
  if (loading || (checkedAt && Date.now() - checkedAt < RECHECK_MS)) return;
  loading = load()
    .catch(() => undefined)
    .finally(() => {
      loading = null;
    });
}

let started = false;
function start(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(check, { timeout: 2500 });
  else window.setTimeout(check, 1200);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  // Another tab opened the article: drop the flag here too
  window.addEventListener('storage', (e) => {
    if (e.key !== READ_KEY) return;
    read = null;
    emit();
  });
}

/** The reader opened this article: whatever update it carries now counts as seen. */
export function markPatchArticleRead(slug: string): void {
  if (typeof window === 'undefined') return;
  const next = { ...readTimes(), [slug]: new Date().toISOString() };
  read = parseReadTimes(JSON.stringify(next));
  try {
    window.localStorage.setItem(READ_KEY, JSON.stringify(read));
  } catch {
    /* private mode: the flag still clears for this page view */
  }
  emit();
}

/** Newest patch update (read or not) and whether this reader has not opened it yet. */
export function usePatchUpdate(): { update: PatchUpdate | null; unread: boolean } {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    listeners.add(fn);
    start();
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return { update, unread: typeof window !== 'undefined' && isPatchUpdateUnread(update, readTimes()) };
}

/** "8/12" in Vietnamese, "Dec 8" / "12월 8일"… elsewhere (Riot's date of a mid-patch). */
export function formatPatchUpdateDay(u: PatchUpdate, locale: string): string {
  return u.monthDay ? formatMonthDay(u.monthDay, locale, u.at) : '';
}

/** Header tooltip (`note`) and tier list link text (`link`) for an update. */
export function patchUpdateCopy(u: PatchUpdate, locale: string): { note: string; link: string } {
  const date = formatPatchUpdateDay(u, locale);
  if (u.kind === 'patch') {
    return u.patch
      ? { note: tx('Patch {p} is out', 'Bản {p} đã ra', { p: u.patch }), link: tx('Patch {p} is out: see the changes', 'Bản {p} đã ra: xem thay đổi', { p: u.patch }) }
      : { note: tx('New patch notes', 'Có bản cập nhật mới'), link: tx('New patch notes: see the changes', 'Có bản cập nhật mới: xem thay đổi') };
  }
  const note = tx('Mid-patch update {date}', 'Cập nhật giữa phiên bản {date}', { date });
  return u.hasBalance
    ? { note, link: tx('Riot balance changes {date}: see what changed', 'Riot chỉnh cân bằng {date}: xem thay đổi', { date }) }
    : { note, link: tx('Riot bug fixes {date}: see the list', 'Riot sửa lỗi {date}: xem chi tiết', { date }) };
}
