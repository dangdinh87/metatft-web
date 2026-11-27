/**
 * Floating dock, bottom-right: the MetaTFT AI button (44px) only.
 * Kept deliberately small — it floats over the comp table, so no label, glow or pulsing dot;
 * the tooltip and aria-label name it. Ctrl/⌘ + J toggles the chat from anywhere.
 * The dock also owns the "Report a problem" modal (→ Telegram); it opens from the footer link
 * (OPEN_SITE_REPORT_EVENT) and from the flag in the chat header. Panel and modal are lazy chunks; AnimatePresence
 * lets them animate out before unmounting.
 */
import { AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { OPEN_SITE_REPORT_EVENT } from './assistant-events';
import type { ReportTarget } from './ReportToTelegramModal';

const AssistantChatPanel = lazy(() => import('./AssistantChatPanel'));
const ReportToTelegramModal = lazy(() => import('./ReportToTelegramModal'));

const preloadPanel = () => void import('./AssistantChatPanel');

export function AssistantDock() {
  const [chatOpen, setChatOpen] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const chatFabRef = useRef<HTMLButtonElement>(null);
  /**
   * Where focus goes when the overlay closes. 'chat' is resolved AFTER the close render: the chat
   * button is unmounted while the panel is open, so its ref is empty at the moment we close.
   */
  const returnFocusRef = useRef<HTMLButtonElement | 'chat' | null>(null);
  const reportRef = useRef(report);
  reportRef.current = report;

  const closeChat = useCallback(() => {
    returnFocusRef.current = 'chat';
    setChatOpen(false);
  }, []);
  const closeReport = useCallback(() => setReport(null), []);

  // Ctrl/⌘ + J toggles the chat anywhere; Esc closes it (the report modal takes Esc first)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'j') {
        if (reportRef.current) return;
        e.preventDefault();
        setChatOpen((open) => {
          if (open) returnFocusRef.current = null; // shortcut close: leave focus where the reader is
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

  // Return focus to the dock button once the overlay is gone (buttons remount after close)
  useEffect(() => {
    if (chatOpen || report) return;
    const target = returnFocusRef.current;
    returnFocusRef.current = null;
    if (!target) return;
    requestAnimationFrame(() => {
      const el = target === 'chat' || !target.isConnected ? chatFabRef.current : target;
      el?.focus({ preventScroll: true });
    });
  }, [chatOpen, report]);

  return (
    <>
      {!chatOpen && (
        <div className="fixed z-40 right-3 bottom-3 sm:right-4 sm:bottom-4">
          <button
            ref={chatFabRef}
            type="button"
            onClick={() => setChatOpen(true)}
            onPointerEnter={preloadPanel}
            onFocus={preloadPanel}
            title={tx('MetaTFT AI (Ctrl/⌘ + J)', 'MetaTFT AI (Ctrl/⌘ + J)')}
            aria-label={tx('Ask MetaTFT AI', 'Hỏi MetaTFT AI')}
            aria-keyshortcuts="Control+J Meta+J"
            className="grid size-11 place-items-center rounded-xl bg-[#141A23] border border-[#263040] hover:border-[#3A4659] shadow-[0_4px_12px_rgba(0,0,0,0.4)] cursor-pointer transition-colors"
          >
            <img src="/metatft-ai-icon.svg" alt="" width={26} height={26} className="size-[26px]" />
          </button>
        </div>
      )}

      <AnimatePresence>
        {chatOpen && (
          <Suspense key="panel" fallback={null}>
            <AssistantChatPanel onClose={closeChat} onReport={setReport} />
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
