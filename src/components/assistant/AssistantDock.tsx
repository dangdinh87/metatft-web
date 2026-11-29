/**
 * Assistant host: a flat 44px MetaTFT AI button in the bottom-right corner (hidden while the panel
 * is open). The panel also opens from the command palette (⌘K → "Ask the assistant", which can
 * carry the typed query over) and with Ctrl/⌘ + J from anywhere.
 * The host also owns the "Report a problem" modal (→ Telegram); it opens from the footer link
 * (OPEN_SITE_REPORT_EVENT) and from the flag in the chat header. Panel and modal are lazy chunks;
 * AnimatePresence lets them animate out before unmounting.
 */
import { AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { tx } from '../../lib/i18n/tx';
import { OPEN_ASSISTANT_EVENT, OPEN_SITE_REPORT_EVENT } from './assistant-events';
import type { ReportTarget } from './ReportToTelegramModal';

const AssistantChatPanel = lazy(() => import('./AssistantChatPanel'));
const ReportToTelegramModal = lazy(() => import('./ReportToTelegramModal'));

const preloadPanel = () => void import('./AssistantChatPanel');

export function AssistantDock() {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [report, setReport] = useState<ReportTarget | null>(null);
  /** Where focus goes when an overlay closes (the element that opened it, if still on the page). */
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const reportRef = useRef(report);
  reportRef.current = report;

  const closeChat = useCallback(() => setChatOpen(false), []);

  // Command palette → open the panel (with the typed question, if any)
  useEffect(() => {
    const onOpen = (e: Event) => {
      const from = document.activeElement;
      returnFocusRef.current = from instanceof HTMLElement && from !== document.body ? from : null;
      setChatDraft((e as CustomEvent<{ draft?: string }>).detail?.draft ?? '');
      setChatOpen(true);
    };
    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpen);
  }, []);
  const closeReport = useCallback(() => setReport(null), []);

  // Ctrl/⌘ + J toggles the chat anywhere; Esc closes it (the report modal takes Esc first)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'j') {
        if (reportRef.current) return;
        e.preventDefault();
        setChatDraft('');
        setChatOpen((open) => {
          returnFocusRef.current = null; // shortcut: leave focus where the reader is
          return !open;
        });
        return;
      }
      if (e.key === 'Escape' && chatOpen && !reportRef.current) closeChat();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chatOpen, closeChat]);

  // Footer "Report a problem" link → open the modal; focus goes back to that link on close
  useEffect(() => {
    const onOpen = () => {
      const from = document.activeElement;
      returnFocusRef.current = from instanceof HTMLButtonElement ? from : null;
      setReport({ kind: 'site' });
    };
    window.addEventListener(OPEN_SITE_REPORT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SITE_REPORT_EVENT, onOpen);
  }, []);

  // Return focus to whatever opened the overlay once it is gone
  useEffect(() => {
    if (chatOpen || report) return;
    const target = returnFocusRef.current;
    returnFocusRef.current = null;
    if (!target) return;
    requestAnimationFrame(() => {
      if (target.isConnected) target.focus({ preventScroll: true });
    });
  }, [chatOpen, report]);

  const openFromButton = (e: MouseEvent<HTMLButtonElement>) => {
    returnFocusRef.current = e.currentTarget;
    setChatDraft('');
    setChatOpen(true);
  };

  return (
    <>
      {!chatOpen && (
        <button
          type="button"
          onClick={openFromButton}
          onPointerEnter={preloadPanel}
          onFocus={preloadPanel}
          title="MetaTFT AI (Ctrl/⌘ + J)"
          aria-label={tx('Ask MetaTFT AI', 'Hỏi MetaTFT AI')}
          aria-keyshortcuts="Control+J Meta+J"
          className="fixed z-40 right-3 bottom-3 sm:right-4 sm:bottom-4 grid size-11 place-items-center rounded-xl bg-[#1A1E26]/95 backdrop-blur-sm cursor-pointer transition-[background-color,transform] duration-200 hover:bg-[#232834] hover:-translate-y-0.5"
        >
          <img src="/metatft-ai-icon.svg" alt="" width={26} height={26} className="size-[26px]" />
        </button>
      )}

      <AnimatePresence>
        {chatOpen && (
          <Suspense key="panel" fallback={null}>
            <AssistantChatPanel onClose={closeChat} onReport={setReport} initialDraft={chatDraft} />
          </Suspense>
        )}
        {report && (
          <Suspense key="report" fallback={null}>
            <ReportToTelegramModal target={report} onClose={closeReport} />
          </Suspense>
        )}
      </AnimatePresence>
    </>
  );
}
