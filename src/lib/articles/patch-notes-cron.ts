/**
 * Cron glue for Riot patch notes (hourly, worker NEWS_EVERY_TICKS): runs the watch, tells the owner on Telegram (in
 * Vietnamese) what is new, then keeps the mid-patch sections of our /news articles written and
 * translated. Messages:
 *   - a new patch notes article: one message, with the languages Riot already has;
 *   - a new en-us B/C patch: our Vietnamese section, sent by the addendum step once written;
 *   - Riot adding the same article/section in more languages later: one summary line per run.
 */
import type { DbAdapter } from '../db/adapter';
import type { ArticleLlmConfig } from './article-llm';
import { runMidPatchAddendumStep, dayMonthOf, patchOfRiotKey, type AddendumStepResult } from './midpatch-addendum-step';
import { readApiSnapshot } from '../db/api-snapshots';
import { PATCH_WATCH_STATE_KEY, runPatchNotesWatch, type PatchWatchEvent, type PatchWatchRun, type PatchWatchState } from './riot-patch-notes-watch';
import { entityNames } from './patch-entity-names';
import { buildPatchRows, readPatchChanges, storePatchChanges } from './patch-entity-changes';
import { findDisabledAugments, nextDataText, storeDisabledAugments } from './disabled-augments';
import { augmentById, tftData } from '../../data/gameData';

const LOCALE_NAME_VI: Record<string, string> = {
  'en-us': 'Anh',
  'vi-vn': 'Việt',
  'ko-kr': 'Hàn',
  'ja-jp': 'Nhật',
  'zh-tw': 'Trung (Đài Loan)',
  'th-th': 'Thái',
  'id-id': 'Indonesia',
  'pt-br': 'Bồ Đào Nha (Brazil)',
  'es-mx': 'Tây Ban Nha (Mexico)',
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const langList = (locales: string[]) => locales.map((l) => LOCALE_NAME_VI[l] ?? l).join(', ');

/**
 * Telegram messages for the watch events, except en-us mid-patches (the addendum step sends those with
 * our Vietnamese text). `knownArticleKeys` are articles some locale had before this run.
 */
export function formatWatchMessages(events: PatchWatchEvent[], knownArticleKeys: Set<string>): string[] {
  const messages: string[] = [];
  const newArticles = new Map<string, { title: string; url: string; locales: string[] }>();
  const laterLocales = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, k: string, locale: string) => map.set(k, [...(map.get(k) ?? []), locale]);

  for (const e of events) {
    const patch = patchOfRiotKey(e.article.key) || e.article.key;
    if (e.kind === 'article') {
      if (knownArticleKeys.has(e.article.key)) add(laterLocales, `Bài cập nhật ${patch}`, e.locale);
      else {
        const cur = newArticles.get(e.article.key);
        // Prefer the en-us (or vi-vn) title and link for the message
        const better = !cur || e.locale === 'vi-vn' || (e.locale === 'en-us' && !cur.locales.includes('vi-vn'));
        newArticles.set(e.article.key, {
          title: better ? e.article.title : cur!.title,
          url: better ? e.article.url : cur!.url,
          locales: [...(cur?.locales ?? []), e.locale],
        });
      }
    } else if (e.locale !== 'en-us') {
      const date = dayMonthOf(e.heading) || e.heading;
      add(laterLocales, `Vá nhỏ ${patch} (${date})${e.edited ? ', bản sửa' : ''}`, e.locale);
    }
  }
  for (const a of newArticles.values()) {
    messages.push(`<b>Patch notes mới: ${esc(a.title)}</b>\nRiot đã đăng bản tiếng: ${esc(langList(a.locales))}.\n${a.url}`);
  }
  if (laterLocales.size) {
    const lines = [...laterLocales].map(([what, locales]) => `• ${esc(what)}: tiếng ${esc(langList(locales))}`);
    messages.push(`<b>Riot đăng thêm bản ngôn ngữ khác</b>\n${lines.join('\n')}`);
  }
  return messages;
}

/** Owner ping when Riot switches augments off or back on ('' when nothing changed). */
export function formatDisabledAugmentsMessage(patch: string, added: string[], removed: string[], url: string): string {
  const name = (id: string) => esc(augmentById.get(id)?.name ?? augmentById.get(id)?.nameEn ?? id);
  const lines: string[] = [];
  if (added.length) lines.push(`Riot tạm tắt: ${added.map(name).join(', ')}`);
  if (removed.length) lines.push(`Bật lại: ${removed.map(name).join(', ')}`);
  if (!lines.length) return '';
  return `<b>Lõi nâng cấp bản ${esc(patch)}</b>\n${lines.join('\n')}\nWeb đã gắn nhãn "Đang tắt" cho các lõi này.\n${url}`;
}

/** What the patch changed per unit, trait, item and augment, for the open comps (patch-entity-changes.ts) */
async function storePatchRows(db: DbAdapter, run: PatchWatchRun): Promise<void> {
  const article = run.latestEn?.article;
  if (!article) return;
  // A language still on last patch's page has nothing to say about this one
  const outlines = Object.fromEntries(Object.entries(run.outlines).flatMap(([lang, o]) => (o.key === article.key ? [[lang, o.nodes]] : [])));
  const named = [...tftData.champions, ...tftData.traits];
  const en = { keep: named.map((x) => x.nameEn ?? x.name) };
  const known = (await readPatchChanges(db))?.labels;
  const built = buildPatchRows(outlines, entityNames(tftData), { vi: { keep: named.map((x) => x.name) }, en, es: en, id: en, 'pt-br': en }, known);
  await storePatchChanges(db, { patch: patchOfRiotKey(article.key), sourceUrl: article.url, ...built });
}

export async function runPatchNotesCron(
  db: DbAdapter,
  opts: { llm: ArticleLlmConfig; notify: (html: string) => Promise<unknown>; siteOrigin: string; now?: number }
): Promise<{ events: number; errors: string[]; addenda: AddendumStepResult }> {
  const before = await readApiSnapshot<PatchWatchState>(db, PATCH_WATCH_STATE_KEY);
  const knownArticleKeys = new Set(Object.keys(before?.body?.articles ?? {}).map((k) => k.split('/').pop() ?? k));
  const run = await runPatchNotesWatch(db, opts.now);
  for (const html of formatWatchMessages(run.events, knownArticleKeys)) await opts.notify(html).catch(() => undefined);
  if (run.latestEn) {
    const { article, nextData } = run.latestEn;
    const ids = findDisabledAugments(nextDataText(nextData).join("\n"), tftData.augments);
    const diff = await storeDisabledAugments(db, { patch: patchOfRiotKey(article.key), ids, sourceUrl: article.url });
    const html = formatDisabledAugmentsMessage(patchOfRiotKey(article.key), diff.added, diff.removed, article.url);
    if (html) await opts.notify(html).catch(() => undefined);
  }
  await storePatchRows(db, run).catch((err) => run.errors.push(`patch rows: ${err instanceof Error ? err.message : String(err)}`));
  const addenda = await runMidPatchAddendumStep(db, run, opts);
  return { events: run.events.length, errors: run.errors, addenda };
}
