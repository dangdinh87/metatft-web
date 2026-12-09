/**
 * "Bản cập nhật mới" said by Choncc, with the content right in it (Định 09/12/2026: "làm sao cho user
 * biết" → "show bản cập nhật mới luôn"): who got stronger, who got weaker, how many bug fixes, and a
 * link to the full notes. Same flat bubble as the community invite (community-invite-bubble.tsx),
 * which waits while this one is up.
 *
 * Shows once per update the reader has not opened (use-latest-patch-update.ts): closing it or opening
 * the notes counts as seen, so it never comes back for the same update.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildSitePath } from '../../lib/seo/site-routes';
import { midPatchWords } from '../../lib/articles/midpatch-overview';
import { CloseIcon } from '../common/ui-icons';
import { formatPatchUpdateDay, markPatchArticleRead, usePatchUpdate, type PatchUpdate } from '../articles/use-latest-patch-update';
import { navigateInApp } from './assistant-navigate';

/** Shorter than the invite's wait: this is news, not a nudge. */
const SHOW_AFTER_MS = 2500;
const MAX_NAMES = 8;

/** The update to show now (unread, data loaded), or null. Gives the dock a reason to hold the invite. */
export function usePatchUpdateBubble(blocked: boolean): [PatchUpdate | null, () => void] {
  const { update, unread } = usePatchUpdate();
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(false);
  const show = unread && update !== null && !blocked;
  useEffect(() => {
    if (!show || ready) return;
    const t = window.setTimeout(() => setReady(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [show, ready]);
  const close = () => {
    setClosed(true);
    if (update) markPatchArticleRead(update.slug);
  };
  return [show && ready && !closed ? update : null, close];
}

function NameRow({ kind, label, names }: { kind: 'buff' | 'nerf' | 'adjust'; label: string; names: string[] }) {
  if (!names.length) return null;
  const glyph = kind === 'buff' ? '▲' : kind === 'nerf' ? '▼' : '◆';
  const color = kind === 'buff' ? 'text-[#34D399]' : kind === 'nerf' ? 'text-[#FB7185]' : 'text-[#9CA3AF]';
  const shown = names.slice(0, MAX_NAMES).join(', ');
  const more = names.length - MAX_NAMES;
  return (
    <p className="text-[13px] leading-snug">
      <span className={`font-semibold ${color}`}>
        <span aria-hidden>{glyph}</span> {label}:
      </span>{' '}
      <span className="text-[#D5D9E0]">
        {shown}
        {more > 0 ? ` +${more}` : ''}
      </span>
    </p>
  );
}

export function PatchUpdateBubble({ update, hidden, onClose }: { update: PatchUpdate | null; hidden: boolean; onClose: () => void }) {
  const { locale } = useLanguage();
  const reduceMotion = useReducedMotion();
  if (!update) return null;
  const w = midPatchWords(locale);
  const date = formatPatchUpdateDay(update, locale);
  const s = update.summary;
  const title =
    update.kind === 'patch'
      ? update.patch
        ? tx('Patch {p} is out', 'Bản {p} đã ra', { p: update.patch })
        : tx('New patch notes', 'Có bản cập nhật mới')
      : tx('Patch {p} updated {date}', 'ĐTCL {p} vừa cập nhật {date}', { p: update.patch ?? '', date });
  const hasNames = !!s && s.buff.length + s.nerf.length + s.adjust.length > 0;
  const counts = s
    ? [s.rows ? tx('{n} balance changes', '{n} thay đổi cân bằng', { n: s.rows }) : '', s.fixes ? tx('{n} bug fixes', '{n} sửa lỗi', { n: s.fixes }) : '']
        .filter(Boolean)
        .join(' · ')
    : '';
  const href = `${buildSitePath({ lang: locale, tab: 'comps', detail: null, news: { slug: update.slug } }).pathname}${update.anchor ? `#${update.anchor}` : ''}`;
  return (
    <AnimatePresence>
      {!hidden && (
        <motion.div
          key={`patch-update-${update.slug}-${update.at}`}
          role="dialog"
          aria-label={title}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          style={{ transformOrigin: 'bottom right' }}
          className="fixed z-40 right-4 bottom-[76px] w-[min(340px,calc(100vw-32px))] rounded-[14px] bg-[#1C1F27] p-4 pr-10"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('Close', 'Đóng')}
            title={tx('Close', 'Đóng')}
            className="absolute right-2 top-2 grid size-8 place-items-center rounded-[8px] text-[#848B98] hover:bg-[#262A34] hover:text-[#E4E7EC] transition-colors duration-200 cursor-pointer"
          >
            <CloseIcon className="size-4" />
          </button>
          <p className="font-tft-display text-[17px] leading-tight text-[#F8FAFC]">{title}</p>
          <div className="mt-2 grid gap-1">
            {hasNames ? (
              <>
                <NameRow kind="buff" label={w.buff} names={s!.buff} />
                <NameRow kind="nerf" label={w.nerf} names={s!.nerf} />
                <NameRow kind="adjust" label={w.adjust} names={s!.adjust} />
                {s!.fixes > 0 && <p className="text-[13px] leading-snug text-[#9CA3AF]">{tx('Plus {n} bug fixes', 'Kèm {n} sửa lỗi', { n: s!.fixes })}</p>}
              </>
            ) : (
              <p className="text-[13px] leading-snug text-[#C9CDD4]">{counts || update.description || ''}</p>
            )}
          </div>
          <a
            href={href}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
              e.preventDefault();
              onClose();
              navigateInApp(href);
            }}
            className="btn-primary mt-3 h-9 px-3.5 text-[13px]"
          >
            {tx('See the changes', 'Xem chi tiết')}
          </a>
          {/* Tail pointing down at Choncc */}
          <span aria-hidden className="absolute -bottom-1.5 right-7 size-3 rotate-45 rounded-[2px] bg-[#1C1F27]" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
