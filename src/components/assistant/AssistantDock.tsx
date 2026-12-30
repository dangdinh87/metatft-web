/**
 * Assistant host: the mascot (Choncc) stands in the bottom-right corner as the open button,
 * hidden while the panel is open. No backing: the 68px mascot overflows the 48px hit area evenly, and its
 * die-cut light rim keeps it readable on the dark page. The panel also opens from the command palette (⌘K → "Ask Choncc", which can
 * carry the typed query over) and with Ctrl/⌘ + J from anywhere.
 * The host also owns the "Report a problem" modal (→ Telegram); it opens from the footer link
 * (OPEN_SITE_REPORT_EVENT) and from the flag in the chat header. Panel and modal are lazy chunks;
 * AnimatePresence lets them animate out before unmounting.
 * New visitors also get a one-time invite bubble to the community groups (community-invite-bubble.tsx),
 * with Choncc looking up at it; in Vietnam the Shop Acc popup takes that place (support/shop-acc-popup.tsx). An unread patch update goes first (patch-update-bubble.tsx); the two
 * never overlap: each waits while the other is up. Where the update may not open by itself (phones, tool
 * pages) the mascot carries a dot and the first tap shows the update instead of the chat.
 */
import { AnimatePresence } from 'framer-motion';
import { useTuckedOnScrollDown } from '../../lib/ui/use-tucked-on-scroll-down';
import { MOD_KEY_LABEL } from '../../lib/ui/modifier-key-label';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { StatsRegion } from '../../types/tft';
import { Mascot } from '../common/mascot';
import { OPEN_ASSISTANT_EVENT, OPEN_SITE_REPORT_EVENT } from './assistant-events';
import type { ReportTarget } from './ReportToTelegramModal';
import { CommunityInviteBubble, useCommunityInvite } from './community-invite-bubble';
import { ShopAccPopup, useShopAccPopup } from '../support/shop-acc-popup';
import { useShopAccVisible } from '../support/shop-acc-banner';
import { PatchUpdateBubble, usePatchUpdateBubble } from './patch-update-bubble';
import { preloadQuietly } from '../../lib/chunk-reload';
import { track } from '../../lib/track';
import { useBelowSm } from '../../lib/ui/use-below-sm';

const AssistantChatPanel = lazy(() => import('./AssistantChatPanel'));
const ReportToTelegramModal = lazy(() => import('./ReportToTelegramModal'));

const preloadPanel = () => preloadQuietly(() => import('./AssistantChatPanel'));

/** `region`: the stats server the reader is viewing, so Choncc quotes the same numbers the page shows. */
export function AssistantDock({ region }: { region: StatsRegion }) {
  const [chatOpen, setChatOpen] = useState(false);
  // The button is hidden on phones; its two sprite sheets (~125 KB) were downloaded there all the same
  const belowSm = useBelowSm();
  const [chatDraft, setChatDraft] = useState('');
  const [report, setReport] = useState<ReportTarget | null>(null);
  /** Where focus goes when an overlay closes (the element that opened it, if still on the page). */
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const reportRef = useRef(report);
  reportRef.current = report;

  const closeChat = useCallback(() => setChatOpen(false), []);
  useEffect(() => {
    if (chatOpen) track('choncc_open');
  }, [chatOpen]);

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

  // Phones: step out of the way while the visitor scrolls down through cards
  const tucked = useTuckedOnScrollDown();

  // A patch / mid-patch the reader has not seen: Choncc shows what changed (buffs, nerfs, fixes). Goes
  // first, but waits while the community invite is already up (slow network: both used to stack)
  const [inviteUp, setInviteUp] = useState(false);
  const patch = usePatchUpdateBubble(chatOpen || report !== null || inviteUp);
  const patchUpdate = patch.update;
  // First visit: Choncc invites the visitor to the community (Zalo + Discord in Vietnamese, Discord elsewhere). Never over the chat.
  // One bubble per page load: after (or while) an update is due the invite waits for the next visit
  const [hadPatchBubble, setHadPatchBubble] = useState(false);
  useEffect(() => {
    if (patchUpdate) setHadPatchBubble(true);
  }, [patchUpdate]);
  // Visitors who may see the account shop get its popup in the invite's place (owner 31/12/2026)
  const shopVisible = useShopAccVisible();
  const busy = chatOpen || report !== null || patch.pending || hadPatchBubble;
  const [inviteOpen, closeInvite] = useCommunityInvite(busy || shopVisible);
  const [shopOpen, closeShop] = useShopAccPopup(busy);
  useEffect(() => setInviteUp(inviteOpen || shopOpen), [inviteOpen, shopOpen]);

  // Opening the chat (button, ⌘J, palette) puts the update away for this session without marking it
  // read: the "Mới" chip and the tier list line stay until the notes are opened
  const dismissPatchUpdate = patch.dismiss;
  useEffect(() => {
    if (chatOpen) dismissPatchUpdate();
  }, [chatOpen, dismissPatchUpdate]);

  const openFromButton = (e: MouseEvent<HTMLButtonElement>) => {
    // A held update (dot on the mascot): the first tap shows it, the next one opens the chat
    if (patch.held) {
      patch.reveal();
      return;
    }
    returnFocusRef.current = e.currentTarget;
    closeInvite();
    closeShop();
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
          title={patch.held ? tx('New patch update', 'Có bản cập nhật mới') : `Choncc (${MOD_KEY_LABEL} + J)`}
          aria-label={patch.held ? tx('Choncc: see the new patch update', 'Choncc: xem bản cập nhật mới') : tx('Ask Choncc', 'Hỏi Choncc')}
          aria-keyshortcuts="Control+J Meta+J"
          // Phones: no floating mascot (owner 14/12/2026: "ẩn chocc ở mobile … khá tốn diện tích")
          className={`max-sm:hidden fixed z-40 right-5 bottom-4 sm:right-4 grid size-12 place-items-center rounded-full cursor-pointer transition-[translate,scale,opacity] duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 ${
            tucked ? 'translate-y-[calc(100%+28px)] opacity-0 pointer-events-none' : ''
          }`}
        >
          {/* The 68px sprite is bigger than the button and mostly transparent: it takes no pointer
              events, so the click area stays the 48px circle. */}
          {!belowSm && <Mascot
            size={68}
            interactive={false}
            look={(inviteOpen || shopOpen || patchUpdate) && !tucked ? 'up-left' : undefined}
            className="pointer-events-none -mx-2.5 -mt-[13px] -mb-[7px]"
          />}
          {/* Static dot (no pulse): an update is waiting behind the mascot */}
          {patch.held && <span aria-hidden className="pointer-events-none absolute right-0.5 top-0.5 size-2.5 rounded-full bg-[#F43F5E] ring-2 ring-[#111318]" />}
        </button>
      )}

      <PatchUpdateBubble update={patchUpdate} hidden={chatOpen || tucked} onClose={patch.close} onDismiss={patch.dismiss} />
      <CommunityInviteBubble open={inviteOpen} hidden={chatOpen || tucked} onClose={closeInvite} />
      <ShopAccPopup open={shopOpen} hidden={chatOpen || tucked} onClose={closeShop} />

      <AnimatePresence>
        {chatOpen && (
          <Suspense key="panel" fallback={null}>
            <AssistantChatPanel onClose={closeChat} onReport={setReport} initialDraft={chatDraft} region={region} />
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
