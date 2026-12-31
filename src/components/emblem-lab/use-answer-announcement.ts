/**
 * Reads the new answer out to screen readers once it is on the page (the site's one live region, src/lib/ui/announce.ts):
 * the picks change a list further down, which nothing else says. Null = nothing to say yet.
 */
import { createContext, use, useEffect, useRef } from 'react';
import { announce, prepareAnnouncer } from '../../lib/ui/announce';

/**
 * True once the visitor has picked, removed or switched something. Each answer is a new element, so on its own it cannot
 * tell the one the page opened with (read as part of the page) from the one a pick just brought.
 */
export const AnswerIsNewContext = createContext(false);

export function useAnswerAnnouncement(text: string | null): void {
  const isNew = use(AnswerIsNewContext);
  const said = useRef(isNew ? null : text);
  useEffect(() => prepareAnnouncer(), []);
  useEffect(() => {
    if (said.current === text) return;
    said.current = text;
    if (text) announce(text);
  }, [text]);
}
