/**
 * Mid-patch (B/C patch) sections added to a /news patch article after it was published. Riot appends
 * them to its own patch notes; the cron writes ours (Vietnamese, own words) and translates them, and
 * both the SSR page and the client insert them into the article body with mergeMidPatchAddenda.
 * Client-safe: no server imports.
 */

/** One dated mid-patch section in one language, ready to show. */
export interface MidPatchAddendum {
  /** Section title, e.g. "Cập nhật giữa phiên bản 19.1 (2/12)" */
  title: string;
  /** Markdown body (### subsections, lists, tables), without the section title */
  body: string;
  /** Riot's date heading ("DECEMBER 2ND"), for ordering and keys */
  heading: string;
  /** ISO time the B/C patch was first seen; newest first in the article */
  seenAt: string;
}

/**
 * Inserts the sections before the article's first "## " heading (after the lead paragraphs), newest
 * first, the way Riot puts mid-patch updates at the top of its notes. No addenda: body unchanged.
 */
export function mergeMidPatchAddenda(markdown: string, addenda: MidPatchAddendum[] | null | undefined): string {
  if (!addenda?.length) return markdown;
  const sections = [...addenda]
    .sort((a, b) => b.seenAt.localeCompare(a.seenAt))
    .map((a) => `## ${a.title.replace(/\s+/g, ' ').trim()}\n\n${a.body.trim()}`)
    .join('\n\n');
  const at = markdown.search(/^## /m);
  if (at < 0) return `${markdown.trimEnd()}\n\n${sections}\n`;
  return `${markdown.slice(0, at)}${sections}\n\n${markdown.slice(at)}`;
}
