/**
 * Chat scrolling that doesn't fight the reader (the "always jumps to the bottom" complaint):
 *
 *  - Sending pins the new question near the TOP of the viewport; the answer then streams in
 *    below it and the view does not move, so the reader reads from the first line down.
 *  - A spacer under the list makes room for that pin when the answer is still short, and shrinks
 *    as the answer grows (it never leaves a blank page once the answer is longer than the view).
 *  - Nothing auto-scrolls while text streams. When content continues below the fold, `hasBelow`
 *    turns on so the panel can show a "jump to latest" button.
 *  - Opening the panel with history lands at the bottom once.
 *
 * The scroller must be `position: relative` so `offsetTop` is measured against it.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Gap kept above the pinned question. */
const ANCHOR_GAP = 12;

export function useChatScrollAnchor(
  scrollRef: RefObject<HTMLDivElement | null>,
  listRef: RefObject<HTMLOListElement | null>,
  spacerRef: RefObject<HTMLDivElement | null>,
  lastUserId: string | null,
  messageCount: number
) {
  const [hasBelow, setHasBelow] = useState(false);
  const anchorIdRef = useRef<string | null>(null);
  const seenUserIdRef = useRef<string | null>(lastUserId);

  /** Bottom edge of the real content (list), ignoring the spacer. */
  const contentBottom = () => {
    const list = listRef.current;
    return list ? list.offsetTop + list.offsetHeight : 0;
  };

  const anchorEl = () => {
    const id = anchorIdRef.current;
    return id ? listRef.current?.querySelector<HTMLElement>(`[data-msg-id="${CSS.escape(id)}"]`) ?? null : null;
  };

  /** Re-sizes the spacer and the "more below" flag; safe to call on every layout change. */
  const measure = useCallback(() => {
    const sc = scrollRef.current;
    const spacer = spacerRef.current;
    if (!sc || !spacer) return;
    const el = anchorEl();
    // Room needed so the pinned question can sit ANCHOR_GAP below the top of the viewport
    const need = el ? Math.max(0, sc.clientHeight - (contentBottom() - el.offsetTop) - ANCHOR_GAP) : 0;
    spacer.style.height = `${Math.round(need)}px`;
    setHasBelow(sc.scrollTop + sc.clientHeight < contentBottom() - 8);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and the anchor getter are stable for the panel lifetime
  }, []);

  // New question sent → pin it near the top (before paint, so there is no visible jump)
  useLayoutEffect(() => {
    if (!lastUserId || lastUserId === seenUserIdRef.current) return;
    seenUserIdRef.current = lastUserId;
    anchorIdRef.current = lastUserId;
    measure();
    const sc = scrollRef.current;
    const el = anchorEl();
    if (sc && el) sc.scrollTop = Math.max(0, el.offsetTop - ANCHOR_GAP);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and the anchor getter are stable for the panel lifetime
  }, [lastUserId, measure]);

  // Opened with history: land at the bottom once
  useLayoutEffect(() => {
    const sc = scrollRef.current;
    if (sc) sc.scrollTop = sc.scrollHeight;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and the anchor getter are stable for the panel lifetime
  }, []);

  // New chat: drop the pin
  useEffect(() => {
    if (messageCount === 0) {
      anchorIdRef.current = null;
      seenUserIdRef.current = null;
      measure();
    }
  }, [messageCount, measure]);

  // Streaming text, cards appearing, panel resizing → keep spacer and flag in sync
  useEffect(() => {
    const list = listRef.current;
    const sc = scrollRef.current;
    if (!list || !sc || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(list);
    ro.observe(sc);
    return () => ro.disconnect();
  }, [listRef, scrollRef, measure]);

  const onScroll = useCallback(() => {
    const sc = scrollRef.current;
    if (sc) setHasBelow(sc.scrollTop + sc.clientHeight < contentBottom() - 8);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and the anchor getter are stable for the panel lifetime
  }, []);

  /** Scrolls so the end of the real content (not the spacer) meets the bottom of the view. */
  const jumpToLatest = useCallback((smooth: boolean) => {
    const sc = scrollRef.current;
    if (!sc) return;
    // +16: the scroller's bottom padding
    sc.scrollTo({ top: Math.max(0, contentBottom() + 16 - sc.clientHeight), behavior: smooth ? 'smooth' : 'auto' });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and the anchor getter are stable for the panel lifetime
  }, []);

  return { hasBelow, onScroll, jumpToLatest };
}
