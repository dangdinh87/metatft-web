/**
 * Every `title="…"` on the site shows in the site's own hint bubble instead of the browser's
 * (owner 21/12/2026: "làm lại toàn bộ hệ thống tooltip hover của cả web site"). The browser tooltip shows
 * after ~1 s, in the OS colours, one line, mouse only — next to the site's dark cards it read as a different
 * product. 230+ components set `title`; rather than touch each one, one document listener takes them over:
 *
 * - mouse enters an element with a title → the title moves to `data-hint-title` (so the browser stays quiet)
 *   and, after the hint delay (same rules as HintTooltip: 2 s on buttons and links, none elsewhere while another
 *   hint is showing), the bubble opens against that element;
 * - keyboard focus (:focus-visible) opens it at once; leave / blur / Escape / scroll / press closes it and
 *   puts the title back, so assistive tech and copy-paste of the DOM keep it;
 * - text: a first line + more lines = bold label + sentence; a single short line = label; a single long line
 *   = plain sentence (most titles are explanations, bold paragraphs read heavy);
 * - triggers inside an open entity card still work (the bubble layer sits above the cards);
 * - touch: nothing (taps never hover; the element keeps its aria-label / visible text).
 *
 * `data-native-title="off"` on an element (or an ancestor) leaves its title to the browser.
 */
import { hintStore } from './hint-tooltip-store';
import { BUTTON_HINT_DELAY_MS, isPressTarget, TOOLTIP_OPEN_DELAY_MS } from './tooltip-timing';

const STASH = 'data-hint-title';
const LONG_LABEL = 42;

let active: { el: HTMLElement; id: string } | null = null;
/** Pressed: its hint stays quiet until the pointer has left it (a copy icon turning into a tick is no new hover) */
let pressed: HTMLElement | null = null;

/** Pointer is on a champion / item / trait / augment trigger: its card says it all, the title only goes quiet */
function onEntityTrigger(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-tft-tooltip-trigger]') != null;
}
let openTimer: number | undefined;
let seq = 0;

function split(text: string): { label?: string; description?: string } {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1) return { label: lines[0], description: lines.slice(1).join('\n') };
  const one = lines[0] ?? '';
  return one.length > LONG_LABEL ? { description: one } : { label: one };
}

function titled(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest(`[title], [${STASH}]`) as HTMLElement | null;
  if (!el || el.closest('[data-native-title="off"]')) return null;
  // SVG <title> children are elements, not attributes: closest() never returns them. An <iframe> title is
  // its accessible name, never a hover text.
  if (el.tagName === 'IFRAME') return null;
  return el;
}

function stash(el: HTMLElement): string {
  const t = el.getAttribute('title');
  if (t != null) {
    el.setAttribute(STASH, t);
    el.removeAttribute('title');
    return t;
  }
  return el.getAttribute(STASH) ?? '';
}

function restore(el: HTMLElement) {
  const t = el.getAttribute(STASH);
  if (t == null) return;
  // A re-render may have set a new title meanwhile: keep that one
  if (!el.hasAttribute('title')) el.setAttribute('title', t);
  el.removeAttribute(STASH);
}

function close() {
  window.clearTimeout(openTimer);
  openTimer = undefined;
  if (!active) return;
  const { el, id } = active;
  active = null;
  if (el.getAttribute('aria-describedby') === id) el.removeAttribute('aria-describedby');
  hintStore.hide(id);
  restore(el);
}

function begin(el: HTMLElement, immediate: boolean, silent = false) {
  if (active?.el === el) return;
  close();
  const text = stash(el).trim();
  if (silent) {
    active = { el, id: '' };
    return;
  }
  if (!text) {
    restore(el);
    return;
  }
  const id = `native-hint-${++seq}`;
  active = { el, id };
  const show = () => {
    openTimer = undefined;
    if (active?.id !== id || !el.isConnected) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    if (!el.hasAttribute('aria-describedby')) el.setAttribute('aria-describedby', id);
    hintStore.show({ id, ...split(text), rect });
  };
  const press = isPressTarget(el);
  if (immediate || (!press && hintStore.warm())) show();
  else openTimer = window.setTimeout(show, press ? BUTTON_HINT_DELAY_MS : TOOLTIP_OPEN_DELAY_MS);
}

function install() {
  const doc = document;
  doc.addEventListener(
    'pointerover',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = titled(e.target);
      if (pressed && !(e.target instanceof Node && pressed.contains(e.target))) pressed = null;
      if (el) begin(el, false, el === pressed || onEntityTrigger(e.target));
      else if (active && !(e.target instanceof Node && active.el.contains(e.target))) close();
    },
    { passive: true }
  );
  doc.addEventListener(
    'pointerout',
    (e) => {
      if (!active || e.pointerType !== 'mouse') return;
      const to = e.relatedTarget;
      if (to instanceof Node && active.el.contains(to)) return;
      close();
    },
    { passive: true }
  );
  doc.addEventListener('focusin', (e) => {
    const el = titled(e.target);
    if (!el || el !== e.target) return;
    try {
      if (!el.matches(':focus-visible')) return;
    } catch {
      /* :focus-visible unsupported: treat as keyboard */
    }
    begin(el, true);
  });
  doc.addEventListener('focusout', (e) => {
    if (active && e.target === active.el) close();
  });
  doc.addEventListener(
    'pointerdown',
    (e) => {
      pressed = titled(e.target);
      close();
      hintStore.cool();
    },
    { capture: true, passive: true }
  );
  doc.addEventListener('keydown', (e) => e.key === 'Escape' && close());
  window.addEventListener('scroll', close, { capture: true, passive: true });
  window.addEventListener('resize', close, { passive: true });
  // A trigger removed while its hint shows (route change, list re-render): the bubble must not stay behind
  new MutationObserver(() => {
    if (active && !active.el.isConnected) close();
  }).observe(doc.body, { childList: true, subtree: true });
}

let installed = false;
export function installNativeTitleHints() {
  if (installed || typeof document === 'undefined') return;
  // Touch-only devices never hover: keep the browser's behaviour (long-press shows nothing either way)
  if (window.matchMedia?.('(hover: none)').matches) return;
  installed = true;
  install();
}
