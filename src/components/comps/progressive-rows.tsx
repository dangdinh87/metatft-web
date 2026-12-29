/**
 * The tier list's rows, mounted a few at a time. ~50 rows are ~12k nodes: built in one go they held every switch to
 * the tier list for 1.3–1.7 s with frozen frames of 360–470 ms (390px, 4× CPU, 25/12/2026). The first rows fill the
 * screen; the rest follow in idle batches, each behind an empty box of the same height, so nothing moves. Once all
 * are in, they stay in: sort, filter, find-in-page and crawlers see the full list as before.
 */
import React, { startTransition, useEffect, useRef, useState } from 'react';

/** A screenful, rounded up: rows are ~200–270px tall below lg, ~130–175px from lg up, under ~300px of page head */
const firstRows = () => {
  if (typeof window === 'undefined') return 8;
  if (window.innerWidth < 1024) return 5;
  return Math.min(12, Math.max(4, Math.ceil((window.innerHeight - 300) / 130)));
};
/** One row, then as many as the device puts up inside ~50 ms: five at once blocked a slow PC for 100–200 ms a batch */
const MAX_ROWS_PER_BATCH = 5;
const BATCH_BUDGET_MS = 40;

/** Same heights as CompLedgerRow's contain-intrinsic-size */
const ROW_PLACEHOLDER = 'h-[198px] sm:h-[274px] lg:h-[176px] xl:h-[129px]';

const whenIdle = (fn: () => void): (() => void) => {
  // Safari has no requestIdleCallback
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 300 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 32);
  return () => window.clearTimeout(id);
};

export function ProgressiveRows<T extends { id: string }>({
  items,
  isHidden,
  mountAll = false,
  renderRow,
}: {
  items: readonly T[];
  isHidden: (item: T) => boolean;
  /** Every row at once: a ?comp= link scrolls to a row that has to exist */
  mountAll?: boolean;
  renderRow: (item: T) => React.ReactNode;
}): React.ReactElement {
  const [count, setCount] = useState(() => (mountAll ? Number.POSITIVE_INFINITY : firstRows()));
  const done = mountAll || count >= items.length;
  const batch = useRef({ size: 1, from: 0 });
  useEffect(() => {
    // How long the last batch took, start to painted-ready, sets the size of the next
    const { size, from } = batch.current;
    if (from > 0) {
      const perRow = (performance.now() - from) / size;
      batch.current.size = Math.max(1, Math.min(MAX_ROWS_PER_BATCH, Math.floor(BATCH_BUDGET_MS / perRow)));
    }
    if (done) {
      setCount(Number.POSITIVE_INFINITY);
      return;
    }
    return whenIdle(() => {
      // Back / Forward puts the reader where they were, maybe on a row still to come: all of them now
      const jumped = window.scrollY > window.innerHeight;
      batch.current.from = performance.now();
      const { size } = batch.current;
      startTransition(() => setCount((n) => (jumped ? Number.POSITIVE_INFINITY : n + size)));
    });
  }, [done, count]);

  // Rows a filter hides take no place in the first batch: the visible ones come first
  let mounted = 0;
  return (
    <>
      {items.map((item) => {
        const hidden = isHidden(item);
        if (done || (!hidden && mounted < count)) {
          if (!hidden) mounted++;
          return renderRow(item);
        }
        return hidden ? null : <div key={item.id} aria-hidden="true" className={ROW_PLACEHOLDER} />;
      })}
    </>
  );
}
