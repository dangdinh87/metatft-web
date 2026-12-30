/**
 * Shop Acc popup (owner 31/12/2026: "bỏ popup cũ thay bằng popup mới này"): a card in the bottom corner, in the place of
 * Choncc's community invite for visitors who may see the shop. It never covers the page (no backdrop, no focus taken)
 * and steps aside while the visitor scrolls down. Returning visitors only, at most once every 14 days
 * (lib/shop-acc-banner-rules.ts). Phones get it too, above the tab bar, unless the install strip is there.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { shouldShowShopAccPopup } from '../../lib/shop-acc-banner-rules';
import { track } from '../../lib/track';
import { useEscape } from '../assistant/patch-update-bubble';
import { CloseIcon } from '../common/ui-icons';
import { recordShopAccVisit, ShopAccOpenLink, useShopAccVisible } from './shop-acc-banner';

const SHOWN_KEY = 'metatft:shop-popup-shown';
/** Let the visitor look around first */
const SHOW_AFTER_MS = 6000;

function readShownAt(): number {
  try {
    const at = Number(window.localStorage.getItem(SHOWN_KEY));
    return Number.isFinite(at) ? at : 0;
  } catch {
    return Date.now(); // storage blocked: never nag on every page load
  }
}

/** True while the popup is up. `blocked`: something else is talking to the visitor (chat, report, patch update). */
export function useShopAccPopup(blocked: boolean): [boolean, () => void] {
  const visible = useShopAccVisible();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open || blocked) return;
    const due = () => shouldShowShopAccPopup({ visible, memory: recordShopAccVisit(), shownAt: readShownAt(), now: Date.now() });
    if (!due()) return;
    const t = window.setTimeout(() => {
      if (document.querySelector('[aria-modal="true"], .has-install-strip') || !due()) return; // busy: next time
      try {
        window.localStorage.setItem(SHOWN_KEY, String(Date.now()));
      } catch {
        return;
      }
      track('shop_popup_show');
      setOpen(true);
    }, SHOW_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [open, blocked, visible]);
  const close = useCallback(() => setOpen(false), []);
  return [open && visible, close];
}

export function ShopAccPopup({ open, hidden, onClose }: { open: boolean; hidden: boolean; onClose: () => void }) {
  const reduceMotion = useReducedMotion();
  const dismiss = useCallback(() => {
    track('shop_popup_close');
    onClose();
  }, [onClose]);
  useEscape(open && !hidden, dismiss);
  return (
    <AnimatePresence>
      {open && !hidden && (
        <motion.div
          key="shop-acc-popup"
          role="dialog"
          aria-label="Shop Acc ĐTCL"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          style={{ transformOrigin: 'bottom right' }}
          // Phones: a low row (picture left) so the comps stay readable; from 640px a card with the picture on top
          className="fixed z-40 flex overflow-hidden rounded-[14px] bg-[#1C1F27] inset-x-3 bottom-[calc(0.75rem+var(--bottom-nav-h,0px))] sm:block sm:left-auto sm:right-[84px] sm:w-[320px] md:bottom-4"
        >
          <img src="/art/shop-acc/popup.webp" alt="" width={720} height={318} decoding="async" className="block w-[112px] shrink-0 object-cover sm:aspect-[720/318] sm:w-full" />
          <button
            type="button"
            onClick={dismiss}
            aria-label="Đóng"
            title="Đóng"
            className="absolute right-1 top-1 sm:right-2 sm:top-2 grid size-9 place-items-center rounded-[8px] text-[#C9CDD4] sm:bg-[#0B0C10]/75 sm:text-[#F3F4F6] sm:hover:bg-[#0B0C10] transition-colors duration-200 cursor-pointer focus-ring-brand"
          >
            <CloseIcon className="size-4" />
          </button>
          <div className="min-w-0 flex-1 p-3 sm:p-4">
            <p className="font-tft-display pr-8 text-[18px] sm:pr-0 sm:text-[22px] leading-tight text-[#F8FAFC]">Shop Acc ĐTCL</p>
            <p className="mt-0.5 text-[13px] leading-snug text-[#C9CDD4] sm:mt-1">
              Có sẵn linh thú, sân đấu Thần Thoại<span className="max-sm:hidden">. Có ảnh và giá từng acc</span>.
            </p>
            <ShopAccOpenLink place="popup" onOpen={onClose} className="mt-2 h-9 w-full px-4 text-[14px] sm:mt-3 sm:h-10" />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
