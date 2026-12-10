/**
 * Champions for a mid-patch article's cover: three panels cut on a slant with the "CẬP NHẬT 19.1 · 8/12"
 * band, the same look as the patch notes cover (Định 09/12/2026 turned down a shared cover, a blurry
 * 256 px TFT splash, a League splash in another skin, one random champion and a drawn card: "cái cũ
 * đang ok"). Panels = champions the update changed: two buffed and one nerfed when there are,
 * filled up in table order; a bug-fix-only update
 * uses the champions its text names. The page draws their 512 px in-game hero art (cover-art.ts).
 * Live set only; used by the cron, so it may import the game data.
 */
import { champById } from '../../data/gameData';
import { namesByKind } from './midpatch-article';
import type { ChangeKind } from './midpatch-overview';

// Curly quotes folded like normalizeName (article-translator.ts, not imported: it pulls in the translator):
// a section that copies Riot's "Kai’Sa" still finds Kai'Sa (audit P0-4)
const norm = (s: string) => s.trim().toLowerCase().replace(/[\u2018\u2019\u02BC\u2032]/g, "'").replace(/\s+/g, ' ');
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function championIndex(): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of champById.values()) for (const n of [c.name, c.nameEn]) if (n && !out.has(norm(n))) out.set(norm(n), c.apiName);
  return out;
}

/** Up to `max` champion apiNames for the cover panels ([] when the update names none). */
export function midpatchCoverArt(body: string, kinds: readonly ChangeKind[] | undefined, max = 3): string[] {
  const index = championIndex();
  const k = namesByKind(body, kinds ? [...kinds] : undefined);
  const champs = (names: string[]) => names.map((n) => index.get(norm(n))).filter((a): a is string => !!a);
  const buff = champs(k.buff);
  const nerf = champs(k.nerf);
  const adjust = champs(k.adjust);
  const out: string[] = [];
  const add = (a: string | undefined) => a && !out.includes(a) && out.length < max && out.push(a);
  buff.slice(0, 2).forEach(add);
  nerf.slice(0, 1).forEach(add);
  [...buff, ...nerf, ...adjust].forEach(add);
  if (out.length) return out;
  // Bug fixes only (or not classified): champions in the order the text names them
  const text = norm(body);
  const found: Array<{ at: number; api: string }> = [];
  for (const [name, api] of index) {
    if (name.length < 3) continue;
    const at = text.search(new RegExp(`(^|[^\\p{L}])${escapeRe(name)}($|[^\\p{L}])`, 'u'));
    if (at >= 0) found.push({ at, api });
  }
  found.sort((a, b) => a.at - b.at).forEach((f) => add(f.api));
  return out;
}
