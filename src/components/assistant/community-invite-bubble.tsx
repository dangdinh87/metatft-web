/**
 * First-visit invite: a speech bubble left of the corner Choncc asking new visitors to join the
 * MetaTFT.cc chat communities (lib/social-channels.ts entries with `invite`). Vietnamese visitors get
 * Zalo (main button) + Discord; every other language gets Discord only, since Zalo is Vietnamese-only.
 * Shows once per browser, a few seconds after the first page load, and stays until the visitor joins
 * or closes it. Flat fill, no border or shadow; the tail is a small rotated square in the same fill.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { socialChannelsFor, type SocialChannel } from '../../lib/social-channels';
import { CloseIcon } from '../common/ui-icons';
import { SocialMark } from '../support/community-links';
import { useEscape } from './patch-update-bubble';
import { track } from '../../lib/track';

const SEEN_KEY = 'metatft:community-invite-seen';
/** Let the page settle (and the visitor look around) before Choncc speaks up. */
const SHOW_AFTER_MS = 6000;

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

/** Community invites live for this site language (first one is the main button). */
function useInviteChannels(): SocialChannel[] {
  const { locale } = useLanguage();
  return socialChannelsFor(locale).filter((c) => c.invite);
}

/** True while the invite is up, so the dock can turn Choncc's head toward it. */
export function useCommunityInvite(blocked: boolean): [boolean, () => void] {
  const channels = useInviteChannels();
  const hasChannels = channels.length > 0;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open || blocked || !hasChannels || alreadySeen()) return;
    const t = window.setTimeout(() => {
      // Counted as seen once shown: a visitor who ignores it is not asked again on the next visit
      markSeen();
      setOpen(true);
    }, SHOW_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [open, blocked, hasChannels]);

  return [open && hasChannels, () => setOpen(false)];
}

export function CommunityInviteBubble({ open, hidden, onClose }: { open: boolean; hidden: boolean; onClose: () => void }) {
  const { locale } = useLanguage();
  const channels = useInviteChannels();
  const reduceMotion = useReducedMotion();
  const vi = locale === 'vi';
  // Esc closes it, like the patch bubble (P2-10)
  useEscape(open && !hidden && channels.length > 0, onClose);
  return (
    <AnimatePresence>
      {open && !hidden && channels.length > 0 && (
        <motion.div
          key="community-invite"
          role="dialog"
          aria-label={tx('Join the community', 'Tham gia cộng đồng')}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          style={{ transformOrigin: 'bottom right' }}
          className="max-sm:hidden fixed z-40 right-[76px] bottom-4 w-[min(300px,calc(100vw-92px))] rounded-[14px] bg-[#1C1F27] p-4 pr-10"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('Later', 'Để sau')}
            title={tx('Later', 'Để sau')}
            className="absolute right-2 top-2 grid size-8 place-items-center rounded-[8px] text-[#848B98] hover:bg-[#262A34] hover:text-[#E4E7EC] transition-colors duration-200 cursor-pointer"
          >
            <CloseIcon className="size-4" />
          </button>
          <p className="font-tft-display text-[17px] leading-tight text-[#F8FAFC]">{tx('Hey, new here?', 'Ê, bạn mới hả!')}</p>
          <p className="mt-1.5 text-[13px] leading-snug text-[#C9CDD4]">
            {tx(
              'Come hang out with Choncc: talk meta every patch, flex your top 1s and climb ranked together.',
              'Vào nhóm của Choncc đi, anh em hóng meta mỗi bản, khoe top 1 với chỉ nhau leo rank nè.'
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {channels.map((c, i) => (
              <a
                key={c.id}
                href={c.url!}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  track(`community_${c.id}`, { place: 'choncc_bubble' });
                  onClose();
                }}
                className={
                  i === 0
                    ? 'btn-primary h-9 gap-2 px-3.5 text-[13px]'
                    : 'inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#262A34] px-3.5 text-[13px] font-semibold text-[#E4E7EC] hover:bg-[#2E333E] transition-colors duration-200'
                }
              >
                <SocialMark id={c.id} size={18} />
                {`${vi ? c.action[1] : c.action[0]} ${c.name}`}
              </a>
            ))}
          </div>
          {/* Tail pointing right at Choncc: the bubble sits left of the corner buttons, not over them (P2-10) */}
          <span aria-hidden className="absolute -right-1.5 bottom-[18px] size-3 rotate-45 rounded-[2px] bg-[#1C1F27]" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
