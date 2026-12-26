/**
 * The owner's account shop ("Acc ĐTCL có sẵn Tí Nị"): a card in the footer lobby strip and the links under Choncc's
 * "mua acc" answer. Nothing opens by itself: the popup of 10/12/2026 covered the tier list and most people just closed it (removed
 * 27/12/2026).
 * Who sees the card is decided in lib/shop-acc-banner-rules.ts (Vietnamese only, returning visitors only).
 */
import { useState, type CSSProperties } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { CONTACT_TELEGRAM_URL } from '../../lib/legal-content';
import { SOCIAL_CHANNELS } from '../../lib/social-channels';
import {
  countShopAccVisit,
  parseShopAccMemory,
  shouldShowShopAccCard,
  touchShopAccMemory,
  SHOP_ACC_ZALO_URL,
  type ShopAccMemory,
} from '../../lib/shop-acc-banner-rules';
import { SocialMark } from './community-links';
import { track } from '../../lib/track';

const MEMORY_KEY = 'metatft:shop-acc';
const SESSION_KEY = 'metatft:shop-acc-visit';

/**
 * Counts this browser session once (idempotent). Called on app start and again by the card itself, because child
 * effects run before App's. Returns null when storage is blocked: then the card never shows.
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
      /* storage blocked: the card never shows anyway */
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

/**
 * Shop card beside "Hỏi Choncc" in the footer lobby strip (owner 10/12/2026: "thêm cạnh đây nữa").
 * Same dark card, type and button sizes as the Choncc card; static, Vietnamese site only.
 */
export function ShopAccFooterCard({ className = '', style }: { className?: string; style?: CSSProperties }) {
  const { locale } = useLanguage();
  // Returning visitors only (owner 15/12/2026)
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
            onClick={() => track('shop_click_zalo', { place: 'footer' })}
            className="btn-primary h-9 gap-2 px-4 text-[13px]"
          >
            <SocialMark id="zalo" size={16} />
            Nhắn Zalo
          </a>
          <a
            href={CONTACT_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track('shop_click_telegram', { place: 'footer' })}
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
 * vào group ae cờ thủ"): the admin's Zalo and the community Zalo group.
 */
export function ShopAccChatLinks() {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <a
        href={SHOP_ACC_ZALO_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track('shop_click_zalo', { place: 'choncc' })}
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
