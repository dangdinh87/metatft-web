/**
 * Augments Riot has switched off mid-patch ("Dark Ritual has been temporarily disabled", "Infinity
 * Protection — Disabled due to a bug", "Heart of Steel — Re-disabled due to a bug").
 *
 * The patch watch (riot-patch-notes-watch.ts) already reads the current en-us patch notes page every
 * cron tick; this module scans that page's text for augment names followed by "disabled", and the cron
 * keeps the result in one api_snapshots row. Pages read it through GET /api/tft/disabled-augments to
 * mark those augments "Đang tắt" instead of linking to an augment nobody can be offered.
 *
 * Scope: the newest patch notes page only. A new patch page starts clean unless it says otherwise.
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, writeApiSnapshot } from '../db/api-snapshots';
import { htmlToText } from '../assistant/riot-official-news';

export const DISABLED_AUGMENTS_KEY = 'disabled-augments';

export interface DisabledAugmentsSnapshot {
  /** "19.1" */
  patch: string;
  /** Augment apiNames, in page order */
  ids: string[];
  /** The Riot patch notes page the list was read from */
  sourceUrl: string;
}

export interface AugmentName {
  apiName: string;
  nameEn?: string;
}

/** Every string inside a page's __NEXT_DATA__ (rich-text bodies, titles), HTML stripped, in document order. */
export function nextDataText(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') {
    if (node.length > 2) out.push(/[<&]/.test(node) ? htmlToText(node) : node);
  } else if (Array.isArray(node)) {
    for (const x of node) nextDataText(x, out);
  } else if (node && typeof node === 'object') {
    for (const v of Object.values(node)) nextDataText(v, out);
  }
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Right after the name: optional "(II)", then "has been / is / now" and "(temporarily) (re-)disabled". */
const DISABLED_AFTER =
  /^[\s:–—-]{0,4}(?:\([^)]{0,12}\)\s*)?(?:(?:has|have)\s+been\s+|is\s+(?:now\s+)?|are\s+(?:now\s+)?|now\s+)?(?:temporarily\s+)?(?:re-?)?disabled\b/i;
const ENABLED_AFTER =
  /^[\s:–—-]{0,4}(?:\([^)]{0,12}\)\s*)?(?:(?:has|have)\s+been\s+|is\s+(?:now\s+)?|are\s+(?:now\s+)?|now\s+)?(?:re-?enabled|re-?added|back\b|returned\b)/i;

/**
 * Augments the text says are disabled. An augment also said to be re-enabled on the same page (Riot
 * appends mid-patch notes, so the page mixes days) counts as on. Names are matched whole and
 * case-sensitively, so "Investment Strategy I" never matches inside "Investment Strategy II".
 */
export function findDisabledAugments(text: string, augments: readonly AugmentName[]): string[] {
  const flat = text.replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  const disabled: Array<{ id: string; at: number }> = [];
  const enabled = new Set<string>();
  const seen = new Set<string>();
  for (const aug of augments) {
    const name = aug.nameEn?.replace(/[’‘]/g, "'").trim();
    if (!name || name.length < 4 || seen.has(aug.apiName)) continue;
    const re = new RegExp(`(?<![\\w'])${escapeRe(name)}(?![\\w'])`, 'g');
    let first = -1;
    for (let m = re.exec(flat); m; m = re.exec(flat)) {
      const after = flat.slice(m.index + m[0].length, m.index + m[0].length + 80);
      if (ENABLED_AFTER.test(after)) enabled.add(aug.apiName);
      else if (DISABLED_AFTER.test(after) && first < 0) first = m.index;
    }
    if (first >= 0) {
      disabled.push({ id: aug.apiName, at: first });
      seen.add(aug.apiName);
    }
  }
  return disabled
    .filter((d) => !enabled.has(d.id))
    .sort((a, b) => a.at - b.at)
    .map((d) => d.id);
}

export async function readDisabledAugments(db: DbAdapter): Promise<DisabledAugmentsSnapshot | null> {
  return (await readApiSnapshot<DisabledAugmentsSnapshot>(db, DISABLED_AUGMENTS_KEY))?.body ?? null;
}

/**
 * Saves the list when it changed (no write on an unchanged tick) and returns what changed, so the cron
 * can tell the owner. A first run with nothing disabled stays silent.
 */
export async function storeDisabledAugments(
  db: DbAdapter,
  next: DisabledAugmentsSnapshot
): Promise<{ changed: boolean; added: string[]; removed: string[] }> {
  const prev = await readDisabledAugments(db);
  const before = new Set(prev?.ids ?? []);
  const after = new Set(next.ids);
  const added = next.ids.filter((id) => !before.has(id));
  const removed = [...before].filter((id) => !after.has(id));
  const changed = !prev || prev.patch !== next.patch || added.length > 0 || removed.length > 0;
  if (changed) await writeApiSnapshot(db, DISABLED_AUGMENTS_KEY, next);
  return { changed, added, removed };
}
