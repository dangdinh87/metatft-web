/**
 * First-visit invite: a speech bubble above the corner Choncc asking new Vietnamese visitors to
 * join the MetaTFT.cc Zalo group. Shows once per browser, a few seconds after the first page load,
 * and stays until the visitor joins or closes it. Zalo is Vietnamese-only, so other site languages
 * never see it. Flat fill, no border or shadow; the tail is a small rotated square in the same fill.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { SOCIAL_CHANNELS } from '../../lib/social-channels';
import { CloseIcon } from '../common/ui-icons';
import { SocialMark } from '../support/community-links';

const SEEN_KEY = 'metatft:zalo-invite-seen';
/** Let the page settle (and the visitor look around) before Choncc speaks up. */
const SHOW_AFTER_MS = 6000;

const ZALO_URL = SOCIAL_CHANNELS.find((c) => c.id === 'zalo')?.url ?? null;

function alreadySeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true; // storage blocked: never nag on every page load
  }
}

function markSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* storage blocked */
  }
}

/** True while the invite is up, so the dock can turn Choncc's head toward it. */
export function useZaloInvite(blocked: boolean): [boolean, () => void] {
  const { locale } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open || blocked || locale !== 'vi' || !ZALO_URL || alreadySeen()) return;
    const t = window.setTimeout(() => {
      // Counted as seen once shown: a visitor who ignores it is not asked again on the next visit
      markSeen();
      setOpen(true);
    }, SHOW_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [open, blocked, locale]);

  // Switching to another language hides it (Zalo is Vietnamese-only)
  useEffect(() => {
    if (locale !== 'vi') setOpen(false);
  }, [locale]);

  return [open, () => setOpen(false)];
}

export function ZaloInviteBubble({ open, hidden, onClose }: { open: boolean; hidden: boolean; onClose: () => void }) {
  const reduceMotion = useReducedMotion();
  return (
    <AnimatePresence>
      {open && !hidden && ZALO_URL && (
        <motion.div
          key="zalo-invite"
          role="dialog"
          aria-label="Mời vào nhóm Zalo"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          style={{ transformOrigin: 'bottom right' }}
          className="fixed z-40 right-4 bottom-[76px] w-[min(288px,calc(100vw-32px))] rounded-[14px] bg-[#1C1F27] p-4 pr-10"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Để sau"
            title="Để sau"
            className="absolute right-2 top-2 grid size-8 place-items-center rounded-[8px] text-[#848B98] hover:bg-[#262A34] hover:text-[#E4E7EC] transition-colors duration-200 cursor-pointer"
          >
            <CloseIcon className="size-4" />
          </button>
          <p className="font-tft-display text-[17px] leading-tight text-[#F8FAFC]">Ê, bạn mới hả!</p>
          <p className="mt-1.5 text-[13px] leading-snug text-[#C9CDD4]">
            Vào nhóm Zalo của Choncc đi, anh em hóng meta mỗi bản, khoe top 1 với chỉ nhau leo rank nè.
          </p>
          <a
            href={ZALO_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="btn-primary mt-3 h-9 gap-2 px-3.5 text-[13px]"
          >
            <SocialMark id="zalo" size={18} />
            Vào nhóm Zalo
          </a>
          {/* Tail pointing down at Choncc */}
          <span aria-hidden className="absolute -bottom-1.5 right-7 size-3 rotate-45 rounded-[2px] bg-[#1C1F27]" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
