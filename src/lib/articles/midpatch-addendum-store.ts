/**
 * Storage of the mid-patch (B/C patch) sections of /news patch articles: one api_snapshots row per
 * article, "midpatch-addenda:{slug}". Light on purpose (no writer/translator imports): the SSR page
 * and the /api/news/midpatch route only read. The cron writes it (midpatch-addendum-step.ts).
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot } from '../db/api-snapshots';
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

export async function readAddendaRow(db: DbAdapter, slug: string): Promise<AddendaRow> {
  const snap = await readApiSnapshot<AddendaRow>(db, addendaStoreKey(slug));
  return { items: Array.isArray(snap?.body?.items) ? snap!.body.items : [] };
}

/**
 * Sections to show on /news/{slug} in `lang`. Only sections written in that language are returned
 * (an untranslated page asks for 'vi'), so a page never mixes languages. Never throws.
 */
export async function getMidPatchAddenda(db: DbAdapter, slug: string, lang: SiteLang): Promise<MidPatchAddendum[]> {
  try {
    const row = await readAddendaRow(db, slug);
    const out: MidPatchAddendum[] = [];
    for (const item of row.items) {
      const text = lang === 'vi' ? item.vi : item.tr[lang as TranslatedLang];
      if (text) out.push({ title: text.title, body: text.body, heading: item.heading, seenAt: item.seenAt, ...(isChangeKindList(item.kinds) && item.kinds.length ? { kinds: item.kinds } : {}) });
    }
    return out;
  } catch {
    return [];
  }
}
