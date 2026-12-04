import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { tx } from '../../lib/i18n/tx';
import { CloseIcon } from '../common/ui-icons';
import type { AcademyDifficulty } from '../../lib/roll-academy/types';
import { DifficultyPill } from './challenge-pills';
import './challenge-modal.css';

const CLOSE_MS = 200;
const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';
/** Enter keeps its own meaning on these; anywhere else in the modal it starts the exercise. */
/** Header of the setup modal: Riot art, difficulty, title and a one-line brief. */
export interface ModalHead {
  id: string;
  title: string;
  help: string;
  difficulty: AcademyDifficulty;
  art: readonly string[];
  artFocus?: number;
}

const OWN_ENTER = 'button, summary, a, [role="combobox"], [role="option"], [role="tab"], input[type="search"], input[type="checkbox"]';

/** Keeps the modal mounted while it animates out. `shown` flips a frame after mount so the entry transition runs. */
function usePresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setMounted(false), reduced ? 0 : CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open]);
  return { mounted, shown };
}

/**
 * Setup modal for one challenge: Riot art header, the quick setup (children) and Start / Cancel. It opens from the
 * tile that was clicked, traps focus, closes on Esc or a click on the scrim, starts on Enter and hands focus back
 * to the tile. The page behind is inert while it is up.
 */
export function ChallengeModal({ open, head, opener, startDisabled, onStart, onCancel, children }: {
  open: boolean;
  head: ModalHead;
  opener: HTMLElement | null;
  startDisabled: boolean;
  onStart: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const { mounted, shown } = usePresence(open);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const { title, help } = head;

  // Grow out of the tile: the panel starts nudged toward where the tile sits
  useLayoutEffect(() => {
    if (!mounted || !root.current) return;
    if (opener) returnTo.current = opener;
    const rect = opener?.getBoundingClientRect();
    const dx = rect ? (rect.left + rect.width / 2 - window.innerWidth / 2) * 0.14 : 0;
    const dy = rect ? (rect.top + rect.height / 2 - window.innerHeight / 2) * 0.14 : 0;
    root.current.style.setProperty('--rcm-dx', `${dx.toFixed(1)}px`);
    root.current.style.setProperty('--rcm-dy', `${dy.toFixed(1)}px`);
  }, [mounted, opener]);

  // The page behind must not be reachable; on the way out, focus goes back to the tile once it is reachable again
  useEffect(() => {
    if (!mounted) return;
    const app = document.getElementById('root');
    const wasInert = app?.inert ?? false;
    if (app) app.inert = true;
    return () => {
      if (app) app.inert = wasInert;
      const target = returnTo.current;
      returnTo.current = null;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, [mounted]);

  useEffect(() => {
    if (open && shown) panel.current?.focus({ preventScroll: true });
  }, [open, shown]);

  // Esc cancels (an open dropdown inside keeps it for itself)
  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest('[role="combobox"][aria-expanded="true"]')) return;
      event.stopPropagation();
      event.preventDefault();
      onCancel();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [open, onCancel]);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter') {
      if (event.repeat || event.nativeEvent.isComposing || startDisabled) return;
      if (event.target instanceof Element && event.target.closest(OWN_ENTER)) return;
      event.preventDefault();
      onStart();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((item) => item.getClientRects().length > 0);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const outside = !panel.current?.contains(active) || active === panel.current;
    if (event.shiftKey && (active === first || outside)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (active === last || outside)) { event.preventDefault(); first.focus(); }
  }, [onStart, startDisabled]);

  if (!mounted) return null;
  return createPortal(
    <div ref={root} className="rcm" data-open={shown} data-challenge-modal={head.id} onKeyDown={onKeyDown}>
      <div className="rcm-scrim" onPointerDown={(event) => { if (event.target === event.currentTarget) onCancel(); }} />
      <section ref={panel} className="rcm-panel" role="dialog" aria-modal="true" aria-labelledby="rcm-title" aria-describedby="rcm-help" tabIndex={-1}>
        <header className="rcm-head">
          <span className="rcm-art" aria-hidden="true" style={{ '--rcm-focus': `${head.artFocus ?? 22}%` } as CSSProperties}>
            {head.art.map((src) => <img key={src} src={src} alt="" width={512} height={512} decoding="async" draggable={false} />)}
          </span>
          <button type="button" className="rcm-close" aria-label={tx('Close', 'Đóng')} onClick={onCancel}>
            <CloseIcon className="size-4" />
          </button>
          <div className="rcm-head-body">
            <DifficultyPill difficulty={head.difficulty} />
            <h2 id="rcm-title">{title}</h2>
            <p id="rcm-help">{help}</p>
          </div>
        </header>
        <div className="rcm-body">{children}</div>
        <footer className="rcm-foot">
          <button type="button" className="rcm-cancel" onClick={onCancel}>
            {tx('Cancel', 'Hủy')}<kbd>Esc</kbd>
          </button>
          <button type="button" className="ra-cta rcm-start" disabled={startDisabled} onClick={onStart}>
            {tx('Start', 'Bắt đầu')}<kbd aria-hidden="true">↵</kbd>
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
