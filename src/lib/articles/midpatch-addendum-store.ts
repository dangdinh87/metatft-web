/**
 * Storage of the mid-patch (B/C patch) sections of /news patch articles: one api_snapshots row per
 * article, "midpatch-addenda:{slug}". Light on purpose (no writer/translator imports): the SSR page
 * and the /api/news/midpatch route only read. The cron writes it (midpatch-addendum-step.ts).
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshotStrict } from '../db/api-snapshots';
import type { SiteLang } from '../seo/site-config';
import type { TranslatedLang } from './article-translator';
import type { MidPatchAddendum } from './midpatch-addendum-merge';
import { isChangeKindList, type ChangeKind } from './midpatch-overview';
import type { MidPatchEntry } from './riot-patch-notes-watch';

export interface Localized {
  title: string;
  body: string;
}

export interface AddendumItem {
  riotKey: string;
  /** Riot's date heading, "DECEMBER 2ND" */
  heading: string;
  digest: string;
  seenAt: string;
  riotTitle: string;
  riotUrl: string;
  /** Riot's en-us lines of this B/C patch (source for writing and checks) */
  entries: MidPatchEntry[];
  /** Send the Vietnamese section to Telegram once written (false for back-filled items) */
  notify: boolean;
  vi?: Localized;
  viAttempts: number;
  /** Buff / nerf / adjust per row of the Vietnamese change list (translations keep the row order) */
  kinds?: ChangeKind[];
  kindsAttempts?: number;
  /** Fingerprint of what is published as its own /news article (midpatch-article.ts); republish on change */
  articleSig?: string;
  tr: Partial<Record<TranslatedLang, Localized>>;
  trAttempts: Partial<Record<TranslatedLang, number>>;
}

export interface AddendaRow {
  items: AddendumItem[];
}

export const addendaStoreKey = (slug: string) => `midpatch-addenda:${slug}`;

/**
 * Throws when D1 fails (a missing row is `{ items: [] }`). The cron merges what it observed into this
 * row and writes it back, so a failed read taken as "no sections yet" would overwrite every written
 * section and translation; the read path must not show "no sections" for an outage either.
 */
export async function readAddendaRow(db: DbAdapter, slug: string): Promise<AddendaRow> {
  const snap = await readApiSnapshotStrict<AddendaRow>(db, addendaStoreKey(slug));
  return { items: Array.isArray(snap?.body?.items) ? snap!.body.items : [] };
}

/** riot_key the cron publishes a section's own article under (midpatch-addendum-step.ts). */
export const addendumArticleKey = (item: Pick<AddendumItem, 'riotKey' | 'heading'>) => `${item.riotKey}#${item.heading}`;

/**
 * Slug of each section's own /news article, by riot_key, when it is published and (outside Vietnamese)
 * has a checked translation in `lang` that is served (status 'ok' or 'stale', see auto-article-store.ts).
 * Read from auto_articles, not recomputed from the heading, so the link always matches what the cron
 * actually published.
 */
async function sectionArticles(db: DbAdapter, items: AddendumItem[], lang: SiteLang): Promise<Map<string, string>> {
  const keys = [...new Set(items.map(addendumArticleKey))];
  if (!keys.length) return new Map();
  const marks = keys.map(() => '?').join(', ');
  const rows =
    lang === 'vi'
      ? await db.queryAll<{ riot_key: string; slug: string }>(
          `SELECT riot_key, slug FROM auto_articles WHERE status = 'published' AND riot_key IN (${marks})`,
          keys
        )
      : await db.queryAll<{ riot_key: string; slug: string }>(
          `SELECT a.riot_key, a.slug FROM auto_articles a
           JOIN auto_article_translations t ON t.slug = a.slug AND t.lang = ? AND t.status IN ('ok', 'stale')
           WHERE a.status = 'published' AND a.riot_key IN (${marks})`,
          [lang, ...keys]
        );
  return new Map(rows.map((r) => [r.riot_key, r.slug]));
}

export interface MidPatchAddendaResult {
  items: MidPatchAddendum[];
  /** A D1 read failed: `items` may be empty or lack their article links; do not cache what is built from it */
  failed: boolean;
}

/**
 * Sections to show on /news/{slug} in `lang`. Only sections written in that language are returned
 * (an untranslated page asks for 'vi'), so a page never mixes languages. Each carries `article` when it
 * has its own article readable in `lang` (the page then shows a summary + link, not the full text).
 * Never throws: a D1 error is `failed` (sections without links when only that lookup failed).
 */
export async function loadMidPatchAddenda(db: DbAdapter, slug: string, lang: SiteLang): Promise<MidPatchAddendaResult> {
  let row: AddendaRow;
  try {
    row = await readAddendaRow(db, slug);
  } catch {
    return { items: [], failed: true };
  }
  const shown = row.items.flatMap((item) => {
    const text = lang === 'vi' ? item.vi : item.tr?.[lang as TranslatedLang];
    return text ? [{ item, text }] : [];
  });
  let articles = new Map<string, string>();
  let failed = false;
  try {
    articles = await sectionArticles(db, shown.map((s) => s.item), lang);
  } catch {
    failed = true;
  }
  const items = shown.map(({ item, text }): MidPatchAddendum => {
    const article = articles.get(addendumArticleKey(item));
    return {
      title: text.title,
      body: text.body,
      heading: item.heading,
      seenAt: item.seenAt,
      ...(isChangeKindList(item.kinds) && item.kinds.length ? { kinds: item.kinds } : {}),
      ...(article ? { article } : {}),
    };
  });
  return { items, failed };
}

/** Same sections, [] on a D1 error (callers that cache use loadMidPatchAddenda and its `failed`). */
export async function getMidPatchAddenda(db: DbAdapter, slug: string, lang: SiteLang): Promise<MidPatchAddendum[]> {
  return (await loadMidPatchAddenda(db, slug, lang)).items;
}
