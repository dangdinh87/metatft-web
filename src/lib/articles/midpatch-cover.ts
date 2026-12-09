/**
 * Cover art for a mid-patch article: the splash of its headline champion, so the cards of 2/12, 7/12
 * and 8/12 are not three copies of the patch notes cover (Định 09/12/2026: "sao dùng chung 1 ảnh").
 * Headline = the first champion among the buffs, then nerfs, then adjusted rows; a bug-fix-only
 * section uses the first champion its text names. None found: null (the caller keeps the parent's).
 * Live set only (champById); used by the cron, so it may import the game data.
 */
import { champById, getChampionArt } from '../../data/gameData';
import { namesByKind } from './midpatch-article';
import type { ChangeKind } from './midpatch-overview';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

function championIndex(): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of champById.values()) {
    for (const n of [c.name, c.nameEn]) if (n && !out.has(norm(n))) out.set(norm(n), c.apiName);
  }
  return out;
}

export function midpatchCover(body: string, kinds: readonly ChangeKind[] | undefined): string | null {
  const index = championIndex();
  if (!index.size) return null;
  const k = namesByKind(body, kinds ? [...kinds] : undefined);
  const fromRows = [...k.buff, ...k.nerf, ...k.adjust].map((n) => index.get(norm(n))).find(Boolean);
  // Bug fixes only (or not classified): the first champion the text mentions, longest names first
  const fromText = () => {
    const text = norm(body);
    let best: { at: number; api: string } | null = null;
    for (const [name, api] of index) {
      if (name.length < 3) continue;
      const at = text.search(new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u'));
      if (at >= 0 && (!best || at < best.at)) best = { at, api };
    }
    return best?.api;
  };
  const api = fromRows ?? fromText();
  return api ? getChampionArt(api, 'splash') : null;
}
