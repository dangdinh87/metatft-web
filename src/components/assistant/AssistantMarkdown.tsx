/**
 * Tiny markdown renderer for assistant replies: paragraphs, "-"/"1." lists, **bold**, `code`
 * and [label](/internal/path) links. Builds React nodes (no innerHTML), and only internal site
 * routes become links — anything else renders as plain text.
 */
import type { ReactNode } from 'react';
import { AssistantEntityLink } from './AssistantEntityLink';
import { normalizeAssistantLinks } from '../../lib/assistant/answer-links';
import { resolveAssistantHref } from './assistant-navigate';

const INLINE = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

/**
 * Models over-link (one reply linked 13 names). Only the first MAX_LINKS distinct targets become
 * links; later mentions render as plain text so the answer doesn't turn into a wall of underlines.
 */
const MAX_LINKS = 6;
type LinkBudget = Set<string>;

function renderInline(text: string, keyBase: string, onNavigate: (() => void) | undefined, budget: LinkBudget): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(INLINE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    const key = `${keyBase}-${i++}`;
    if (m[1]) {
      // Models often wrap links in bold ("**[Comp](/comps/x)**") — render the inside too
      out.push(<strong key={key} className="font-semibold text-[#F3F4F6]">{renderInline(m[1], key, onNavigate, budget)}</strong>);
    } else if (m[2]) {
      out.push(<code key={key} className="px-1 rounded-[3px] bg-white/[0.06] text-[13px] font-mono-num">{m[2]}</code>);
    } else {
      const href = resolveAssistantHref(m[4]);
      if (href && !budget.has(href) && budget.size < MAX_LINKS) budget.add(href);
      if (href && budget.has(href)) {
        out.push(<AssistantEntityLink key={key} href={href} label={m[3]} onNavigate={onNavigate} />);
      } else {
        out.push(m[3]);
      }
    }
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function AssistantMarkdown({
  text,
  onNavigate,
  streaming = false,
}: {
  text: string;
  onNavigate?: () => void;
  /** Shows the end-of-text caret (CSS `.assistant-streaming`). */
  streaming?: boolean;
}) {
  const blocks: ReactNode[] = [];
  const budget: LinkBudget = new Set();
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushList = () => {
    if (!list) return;
    const k = `l${blocks.length}`;
    const items = list.items.map((it, j) => <li key={j}>{renderInline(it, `${k}-${j}`, onNavigate, budget)}</li>);
    blocks.push(
      list.ordered ? (
        <ol key={k} className="list-decimal pl-4 space-y-1 marker:text-[#6B7685]">{items}</ol>
      ) : (
        <ul key={k} className="list-disc pl-4 space-y-1 marker:text-[#4A5568]">{items}</ul>
      )
    );
    list = null;
  };

  for (const rawLine of normalizeAssistantLinks(text).split('\n')) {
    const line = rawLine.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    flushList();
    if (!line.trim()) continue;
    const k = `p${blocks.length}`;
    // Headings are not wanted in a chat bubble — show them as bold lines
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    blocks.push(
      <p key={k} className={heading ? 'font-semibold text-[#F3F4F6]' : undefined}>
        {renderInline(heading ? heading[1] : line, k, onNavigate, budget)}
      </p>
    );
  }
  flushList();

  return <div className={`space-y-2 text-pretty [overflow-wrap:anywhere]${streaming ? ' assistant-streaming' : ''}`}>{blocks}</div>;
}
