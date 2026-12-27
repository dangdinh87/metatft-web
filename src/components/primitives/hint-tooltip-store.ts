/**
 * One hint tooltip for the whole page (owner 12/12/2026: "tìm thư viện làm mượt hơn, ý tôi animation").
 * Every HintTooltip trigger reports here; a single layer (hint-tooltip-layer.tsx) draws the bubble, so moving
 * from one trigger to the next glides the same bubble over with a spring instead of closing one and opening
 * another. The layer mounts itself into document.body on first use (no provider to add in App).
 */
import type React from 'react';

export interface HintState {
  /** Which trigger owns the bubble (aria-describedby target id) */
  id: string;
  /** Bold first line; leave empty for a hint that is a single sentence */
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Trigger box in viewport coordinates */
  rect: DOMRect;
}

let current: HintState | null = null;
/** When the bubble last went away: a hint asked for soon after opens at once (the user is scanning a row) */
let lastHiddenAt = -Infinity;
const SKIP_DELAY_MS = 400;
/** No hint opens before this moment (see hush) */
let hushedUntil = -Infinity;
const HUSH_MS = 150;
const listeners = new Set<() => void>();
let mounted = false;
let mountLayer: (() => void) | null = null;

export const hintStore = {
  get: () => current,
  /** True while a bubble shows or just closed: the next one skips its open delay (delay group) */
  warm: () => current != null || performance.now() - lastHiddenAt < SKIP_DELAY_MS,
  /** After a press: the scanning is over, the next hint waits its full delay */
  cool() {
    lastHiddenAt = -Infinity;
  },
  /** Called right before focus is put back on a button by code (a dialog closing): nobody asked for its hint */
  hush() {
    hushedUntil = performance.now() + HUSH_MS;
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  show(next: HintState) {
    if (performance.now() < hushedUntil) return;
    if (!mounted && mountLayer) {
      mounted = true;
      mountLayer();
    }
    current = next;
    listeners.forEach((fn) => fn());
  },
  /** Hide only if `id` still owns the bubble (a later trigger may have taken it over) */
  hide(id?: string) {
    if (!current || (id && current.id !== id)) return;
    current = null;
    lastHiddenAt = performance.now();
    listeners.forEach((fn) => fn());
  },
};

/** Set by hint-tooltip-layer.tsx (kept apart so the store has no React DOM import) */
export function registerHintLayerMount(fn: () => void) {
  mountLayer = fn;
}
