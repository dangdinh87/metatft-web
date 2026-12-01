import { useLayoutEffect, useRef } from 'react';

/**
 * Keeps a one-line name readable: text that would end in an ellipsis shrinks (down to `min` of its size) instead.
 * The scale goes into `--fit`, which the stylesheet multiplies into font-size. Re-measured when the box resizes
 * and once the fonts have loaded; `text` re-runs it when the name changes.
 */
export function useFitText<T extends HTMLElement>(text: string, min = 0.76) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const fit = () => {
      element.style.removeProperty('--fit');
      const over = element.scrollWidth / Math.max(1, element.clientWidth);
      if (over > 1.005) element.style.setProperty('--fit', Math.max(min, 1 / over).toFixed(3));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element.parentElement ?? element);
    let live = true;
    void document.fonts?.ready.then(() => { if (live) fit(); });
    return () => { live = false; observer.disconnect(); };
  }, [text, min]);
  return ref;
}
