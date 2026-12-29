/**
 * metatft.cc/v/<slug>: a short address per video. It opens the page the video is about and counts the press under the
 * video's name, so the owner sees which video brings people (visits from an app often carry no source, so there is otherwise
 * no way to tell which). Rows live in D1 (migrations/0017), so a new video needs no deploy.
 */
import type { DbAdapter } from '../src/lib/db/adapter';

export const VIDEO_LINK_PREFIX = '/v/';
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;

/** Site paths only: a row can never turn this into a redirect to another site */
export const safeSitePath = (path: string | null | undefined): string =>
  path && /^\/(?![/\\])[\w\-./?=&%#]*$/.test(path) ? path : '/';

export async function readVideoTarget(db: DbAdapter, rawSlug: string): Promise<{ slug: string; to: string } | null> {
  const slug = rawSlug.toLowerCase();
  if (!SLUG_RE.test(slug)) return null;
  const row = await db.queryFirst<{ to_path: string }>('SELECT to_path FROM video_links WHERE slug = ? LIMIT 1', [slug]).catch(() => null);
  return row ? { slug, to: safeSitePath(row.to_path) } : null;
}

/** Google Analytics reads the same campaign from the address */
export function videoLocation(target: { slug: string; to: string }, source: string): string {
  const [rest, hash] = target.to.split('#');
  const [path, query] = rest.split('?');
  const params = new URLSearchParams(query);
  params.set('utm_source', source || 'video');
  params.set('utm_medium', 'video');
  params.set('utm_campaign', target.slug);
  return `${path}?${params}${hash ? `#${hash}` : ''}`;
}
