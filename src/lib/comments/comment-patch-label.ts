/**
 * The live patch a comment is stamped with ("19.1", "19.1b" after the first mid-patch update), read from
 * the Riot patch notes watch state (riot-patch-notes-watch.ts): the newest en-us patch notes article,
 * plus one letter per dated mid-patch section Riot added to it. Falls back to the bundled patch label.
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot } from '../db/api-snapshots';
import { PATCH_WATCH_STATE_KEY, type PatchWatchState } from '../articles/riot-patch-notes-watch';

const KEY_RE = /^en-us\/teamfight-tactics-patch-(\d+)-(\d+)$/;

export function patchLabelFromWatch(state: PatchWatchState | null | undefined): string | null {
  if (!state?.articles) return null;
  let best: { key: string; major: number; minor: number } | null = null;
  for (const key of Object.keys(state.articles)) {
    const m = KEY_RE.exec(key);
    if (!m) continue;
    const major = Number(m[1]);
    const minor = Number(m[2]);
    if (!best || major > best.major || (major === best.major && minor > best.minor)) best = { key, major, minor };
  }
  if (!best) return null;
  const dated = Object.keys(state.midpatch?.[best.key] ?? {}).filter((h) => h !== '(undated)').length;
  // b, c, ... one per B/C patch; past "z" stays at the plain number (never happens in practice)
  const letter = dated > 0 && dated < 25 ? String.fromCharCode(97 + dated) : '';
  return `${best.major}.${best.minor}${letter}`;
}

export async function currentPatchLabel(db: DbAdapter, fallback: string): Promise<string> {
  const state = (await readApiSnapshot<PatchWatchState>(db, PATCH_WATCH_STATE_KEY))?.body;
  return patchLabelFromWatch(state) ?? (fallback.match(/\d+\.\d+[a-z]?/)?.[0] ?? fallback);
}
