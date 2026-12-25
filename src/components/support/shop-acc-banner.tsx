/**
 * "Acc ĐTCL có sẵn Tí Nị" popup for the owner's account shop (owner 10/12/2026: "banner popup").
 * Art = a real in-client "Trang bị" screen of a shop account (public/art/shop-acc/collection.webp).
 * Built like the site's other modal (ReportToTelegramModal): dimmed backdrop, flat #181B22 panel,
 * bottom sheet on phones, Esc / backdrop / X close it.
 *
 * Who sees it is decided in lib/shop-acc-banner-rules.ts (Vietnamese only, returning visitors only,
 * hidden 14 days after closing and 30 days after a contact tap, `?shopacc=1` to preview). When:
 * only while App says the visitor is browsing (tier list or player lookup, `enabled`), after
 * SHOW_AFTER_MS on the site, never over a modal (waits for it), and never in a page load that already
 * shows a Choncc bubble (one prompt per load: it tries again next visit).
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { CONTACT_TELEGRAM_URL } from '../../lib/legal-content';
import { SOCIAL_CHANNELS } from '../../lib/social-channels';
import {
  countShopAccVisit,
  hideShopAcc,
  parseShopAccMemory,
  shouldShowShopAcc,
  shouldShowShopAccCard,
  touchShopAccMemory,
  SHOP_ACC_ZALO_URL,
  type ShopAccMemory,
} from '../../lib/shop-acc-banner-rules';
import { CloseIcon } from '../common/ui-icons';
import { SocialMark } from './community-links';
import { track } from '../../lib/track';

const MEMORY_KEY = 'metatft:shop-acc';
const SESSION_KEY = 'metatft:shop-acc-visit';
/** Let the visitor read the page first */
const SHOW_AFTER_MS = 15_000;
const FORCED_SHOW_AFTER_MS = 800;
/** While a modal is open, look again this often */
const RECHECK_MS = 4_000;

/**
 * Counts this browser session once (idempotent). Called on app start so sessions that never open a
 * banner page still count, and again by the banner itself because child effects run before App's.
 * Returns null when storage is blocked: then the banner never shows, since a close could not be remembered.
 */
export function recordShopAccVisit(): ShopAccMemory | null {
  try {
    const counted = window.sessionStorage.getItem(SESSION_KEY) === '1';
    const memory = countShopAccVisit(parseShopAccMemory(window.localStorage.getItem(MEMORY_KEY)), counted, Date.now());
    if (!counted) window.sessionStorage.setItem(SESSION_KEY, '1');
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
    return memory;
  } catch {
    return null;
  }
}

/** How often an open tab says "still here": a tab opened later in the same sitting is not a return */
const TOUCH_EVERY_MS = 5 * 60_000;

/** Keeps `lastSeen` fresh while the site is open (App calls it once). Returns the cleanup. */
export function keepShopAccLastSeen(): () => void {
  const touch = () => {
    try {
      const memory = parseShopAccMemory(window.localStorage.getItem(MEMORY_KEY));
      window.localStorage.setItem(MEMORY_KEY, JSON.stringify(touchShopAccMemory(memory, Date.now())));
    } catch {
      /* storage blocked: the banner never shows anyway */
    }
  };
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') touch();
  }, TOUCH_EVERY_MS);
  const onHide = () => {
    if (document.visibilityState === 'hidden') touch();
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', touch);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', touch);
  };
}

function isForced(): boolean {
  return new URLSearchParams(window.location.search).get('shopacc') === '1';
}

function useShopAccBanner(): [boolean, (reason: 'close' | 'contact') => void] {
  const { locale } = useLanguage();
  const [memory, setMemory] = useState<ShopAccMemory | null>(() => recordShopAccVisit());
  const [forced] = useState(isForced);
  const show = memory !== null && shouldShowShopAcc({ locale, memory, now: Date.now(), forced });

  const hide = (reason: 'close' | 'contact') => {
    if (!memory) return;
    const next = hideShopAcc(memory, reason, Date.now());
    try {
      window.localStorage.setItem(MEMORY_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked: hidden for this page view only */
    }
    setMemory(next);
  };
  return [show, hide];
}

/** Five Mythic Tí Nị fanned like a hand of cards, centre one on top (crops in public/art/shop-acc/). */
/** A modal (chat, report form) is open: the visitor is busy, look again a bit later */
function modalOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}

/**
 * A Choncc bubble (patch update, community invite) is up. The site asks one thing per page load
 * (AssistantDock), so the popup gives this load to the bubble and waits for the next visit.
 */
function bubbleOpen(): boolean {
  return document.querySelector('[role="dialog"]:not([aria-modal="true"])') !== null;
}

export function ShopAccPopup({ enabled }: { enabled: boolean }) {
  const [eligible, hide] = useShopAccBanner();
  const [open, setOpen] = useState(false);
  const [forced] = useState(isForced);
  const titleId = useId();
  // Focus goes to the panel, not a button: no focus ring lights up on an opening nobody asked for
  const panelRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  // Timer only runs while browsing; leaving the page restarts it, so the popup never lands mid-navigation
  useEffect(() => {
    if (!eligible || !enabled || open) return;
    let timer = 0;
    // A bubble shown and closed before the timer still had this load's prompt
    let hadBubble = bubbleOpen();
    const watch = window.setInterval(() => {
      if (bubbleOpen()) hadBubble = true;
    }, 1_000);
    const tryOpen = () => {
      if (modalOpen()) timer = window.setTimeout(tryOpen, RECHECK_MS);
      else if (forced || !(hadBubble || bubbleOpen())) setOpen(true);
    };
    timer = window.setTimeout(tryOpen, forced ? FORCED_SHOW_AFTER_MS : SHOW_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(watch);
    };
  }, [eligible, enabled, open, forced]);

  const close = (reason: 'close' | 'contact') => {
    if (reason === 'close') track('shop_popup_close');
    hide(reason);
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    track('shop_popup_show');
    const before = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close('close');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
    // close() only writes storage + state; binding it once per opening is enough
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="shop-acc"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.18, ease: 'easeOut' } }}
          exit={{ opacity: 0, transition: { duration: 0.12, ease: 'easeIn' } }}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:items-center"
          onMouseDown={(e) => e.target === e.currentTarget && close('close')}
        >
          <motion.div
            initial={reduceMotion ? false : { y: 16, scale: 0.98 }}
            animate={{ y: 0, scale: 1, transition: { duration: 0.2, ease: 'easeOut' } }}
            exit={reduceMotion ? undefined : { y: 12, scale: 0.98, transition: { duration: 0.12, ease: 'easeIn' } }}
            ref={panelRef}
            tabIndex={-1}
            // flat-ui.css rings every [tabindex] on focus-visible, unlayered so it beats `outline-none`;
            // the panel only takes focus to start Tab order at the buttons, so it needs no ring
            style={{ outline: 'none' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative w-full max-w-[640px] overflow-hidden rounded-[10px] bg-[#181B22]"
          >
            <button
              type="button"
              onClick={() => close('close')}
              aria-label="Đóng, ẩn 14 ngày"
              title="Ẩn 14 ngày"
              className="absolute right-2 top-3 z-10 grid size-9 place-items-center rounded-[8px] bg-[#181B22]/85 text-[#C9CDD4] transition-colors duration-200 hover:bg-[#262A34] hover:text-[#F3F4F6] cursor-pointer"
            >
              <CloseIcon className="size-4" />
            </button>
            <img
              src="/art/shop-acc/collection.webp"
              alt="Tí Nị, sân đấu, chưởng lực và cổng dịch chuyển trong một acc của shop"
              width={1280}
              height={503}
              decoding="async"
              className="block aspect-[1280/503] w-full object-cover"
            />
            <div className="p-5 sm:p-7">
              <p className="text-[13px] text-[#9CA3AF] sm:text-[14px]">Shop acc của MetaTFT.cc</p>
              <h2 id={titleId} className="mt-1 font-tft-display text-[28px] leading-tight sm:text-[36px] text-[#F3F4F6]">
                Acc ĐTCL có sẵn Tí Nị
              </h2>
              <p className="mt-2 text-pretty text-[15px] leading-snug text-[#C9CDD4] sm:text-[17px]">
                Kèm sân đấu, linh thú. Nhắn mình Tí Nị bạn thích, mình gửi acc vừa túi tiền.
              </p>
              <div className="mt-5 grid grid-cols-[1fr_auto] gap-2.5 sm:mt-6 sm:gap-3">
                <a
                  href={SHOP_ACC_ZALO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    track('shop_click_zalo', { place: 'popup' });
                    close('contact');
                  }}
                  className="btn-primary h-12 gap-2 px-5 text-[15px] sm:h-14 sm:text-[17px]"
                >
                  <SocialMark id="zalo" size={24} />
                  Nhắn Zalo
                </a>
                <a
                  href={CONTACT_TELEGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    track('shop_click_telegram', { place: 'popup' });
                    close('contact');
                  }}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-[8px] bg-[#262A34] px-5 text-[15px] sm:h-14 sm:px-6 sm:text-[17px] font-semibold text-[#E4E7EC] transition-colors duration-200 hover:bg-[#2E333E]"
                >
                  <SocialMark id="telegram" size={22} />
                  Telegram
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** A contact tap outside the popup (footer card) keeps the popup away for the same 30 days */
function rememberShopAccContact(event: 'shop_click_zalo' | 'shop_click_telegram', place: string): void {
  track(event, { place });
  try {
    const memory = parseShopAccMemory(window.localStorage.getItem(MEMORY_KEY));
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(hideShopAcc(memory, 'contact', Date.now())));
  } catch {
    /* storage blocked */
  }
}

/**
 * Shop card beside "Hỏi Choncc" in the footer lobby strip (owner 10/12/2026: "thêm cạnh đây nữa").
 * Same dark card, type and button sizes as the Choncc card; static (never pops up), Vietnamese site only.
 */
export function ShopAccFooterCard({ className = '', style }: { className?: string; style?: CSSProperties }) {
  const { locale } = useLanguage();
  // Returning visitors only, like the popup (Owner 15/12/2026)
  const [memory] = useState<ShopAccMemory | null>(() => recordShopAccVisit());
  if (!shouldShowShopAccCard({ locale, memory })) return null;
  return (
    <div
      className={`relative z-10 flex items-center gap-4 px-4 sm:gap-5 sm:rounded-[16px] sm:bg-[#0E0F14]/92 sm:px-7 sm:py-5 sm:backdrop-blur-md sm:w-full sm:max-w-[720px] lg:w-auto lg:min-w-0 lg:max-w-none lg:flex-1 ${className}`}
      style={style}
    >
      <img
        src="/art/shop-acc/tini.webp"
        alt=""
        width={192}
        height={192}
        loading="lazy"
        decoding="async"
        className="size-[76px] shrink-0 rounded-[12px] border border-[#D4A853]/60 object-cover sm:size-[96px]"
      />
      <div className="min-w-0">
        <h2 className="font-tft-display text-[22px] leading-[1.1] text-[#F8FAFC] sm:text-[26px]">Acc ĐTCL có sẵn Tí Nị</h2>
        <p className="mt-1 text-[13px] leading-snug text-[#C9CDD4]">
          Kèm sân đấu, linh thú. Nhắn mình Tí Nị bạn thích, mình gửi acc vừa túi tiền.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a
            href={SHOP_ACC_ZALO_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => rememberShopAccContact('shop_click_zalo', 'footer')}
            className="btn-primary h-9 gap-2 px-4 text-[13px]"
          >
            <SocialMark id="zalo" size={16} />
            Nhắn Zalo
          </a>
          <a
            href={CONTACT_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => rememberShopAccContact('shop_click_telegram', 'footer')}
            className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-white/[0.08] px-3.5 text-[13px] font-semibold text-[#E5E7EB] transition-colors hover:bg-white/[0.13] focus-ring-brand"
          >
            <SocialMark id="telegram" size={16} />
            Telegram
          </a>
        </div>
      </div>
    </div>
  );
}

const ZALO_GROUP_URL = SOCIAL_CHANNELS.find((c) => c.id === 'zalo')?.url ?? null;

/**
 * Under Choncc's fixed "mua acc" answer (owner 17/12/2026: "show zalo tôi và nhóm tôi", labels "nhắn zalo admin và
 * vào group ae cờ thủ"): the admin's Zalo and the community Zalo group. Tapping the shop counts as reaching it, like the popup's button (no popup for 30 days).
 */
export function ShopAccChatLinks() {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <a
        href={SHOP_ACC_ZALO_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => rememberShopAccContact('shop_click_zalo', 'choncc')}
        className="btn-primary h-9 gap-2 px-4 text-[13px]"
      >
        <SocialMark id="zalo" size={16} />
        Nhắn Zalo admin
      </a>
      {ZALO_GROUP_URL && (
        <a
          href={ZALO_GROUP_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('community_zalo', { place: 'choncc_shop' })}
          className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-white/[0.08] px-3.5 text-[13px] font-semibold text-[#E5E7EB] transition-colors hover:bg-white/[0.13] focus-ring-brand"
        >
          <SocialMark id="zalo" size={16} />
          Vào group ae cờ thủ
        </a>
      )}
    </div>
  );
}
