/**
 * "Bản cập nhật mới" said by Choncc, with the content right in it (Định 09/12/2026: "làm sao cho user
 * biết" → "show bản cập nhật mới luôn"): who got stronger, who got weaker, how many bug fixes, and a
 * link to the full notes. Same flat bubble as the community invite (community-invite-bubble.tsx),
 * which waits while this one is up.
 *
 * Shows once per update the reader has not opened (use-latest-patch-update.ts): the close button or
 * opening the notes (the update's article or its parent patch notes) counts as seen, so it never comes
 * back for the same update. Opening the chat, Esc, or focus landing on something under the bubble only
 * hide it for this browser session: the "Mới" chip and the tier list line stay (audit P2-10).
 *
 * It never opens by itself on phones (< 640px, it covered a quarter of the screen) or on the busy tool
 * pages (team builder, tools, Luyện roll): there the mascot gets a dot instead and a tap shows the bubble.
 * It sits left of the corner button column, so it never covers the report / back-to-top buttons.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { TrendIcon } from '../primitives/smooth-icons';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { patchBubbleMayAutoOpen } from '../../lib/articles/patch-update-notice';
import { buildSitePath } from '../../lib/seo/site-routes';
import { midPatchWords } from '../../lib/articles/midpatch-overview';
import { CloseIcon } from '../common/ui-icons';
import { formatPatchUpdateDay, markPatchArticleRead, usePatchUpdate, type PatchUpdate } from '../articles/use-latest-patch-update';
import { navigateInApp } from './assistant-navigate';

/** Shorter than the invite's wait: this is news, not a nudge. */
const SHOW_AFTER_MS = 2500;
const MAX_NAMES = 8;
/** sessionStorage: the update ("slug|at") hidden for this session without being read */
const SESSION_HIDDEN_KEY = 'mtft_patch_bubble_hidden';

const updateKey = (u: PatchUpdate) => `${u.slug}|${u.at}`;

function readSessionHidden(): string | null {
  try {
    return window.sessionStorage.getItem(SESSION_HIDDEN_KEY);
  } catch {
    return null;
  }
}

export interface PatchUpdateBubbleState {
  /** The update to show now, or null */
  update: PatchUpdate | null;
  /** An unread update waits behind a dot on the mascot (phone or tool page); `reveal` shows it */
  held: boolean;
  /** An unread update is shown, held or about to show: the dock keeps the community invite back */
  pending: boolean;
  /** Close button: the update counts as seen (the "Mới" chip goes too) */
  close: () => void;
  /** Chat opened, Esc, focus under the bubble: hidden for this session, still unread */
  dismiss: () => void;
  reveal: () => void;
}

/** `blocked`: something else owns the corner (chat, report form, community invite): wait. */
export function usePatchUpdateBubble(blocked: boolean): PatchUpdateBubbleState {
  const { update, unread } = usePatchUpdate();
  const [mode, setMode] = useState<'waiting' | 'shown' | 'held'>('waiting');
  const [closed, setClosed] = useState(false);
  const [hiddenKey, setHiddenKey] = useState<string | null>(() => (typeof window === 'undefined' ? null : readSessionHidden()));
  const key = update ? updateKey(update) : null;
  const pending = unread && update !== null && !closed && hiddenKey !== key;
  const show = pending && !blocked;
  useEffect(() => {
    if (!show || mode !== 'waiting') return;
    // Decided when it would appear, on the page the reader is on by then
    const t = window.setTimeout(
      () => setMode(patchBubbleMayAutoOpen(window.location.pathname, window.innerWidth, window.innerHeight) ? 'shown' : 'held'),
      SHOW_AFTER_MS
    );
    return () => window.clearTimeout(t);
  }, [show, mode]);
  const close = useCallback(() => {
    setClosed(true);
    if (update) markPatchArticleRead(update.slug);
  }, [update]);
  const dismiss = useCallback(() => {
    if (!key) return;
    setHiddenKey(key);
    try {
      window.sessionStorage.setItem(SESSION_HIDDEN_KEY, key);
    } catch {
      /* storage blocked: hidden for this page view */
    }
  }, [key]);
  const reveal = useCallback(() => setMode('shown'), []);
  return {
    update: show && mode === 'shown' ? update : null,
    held: pending && mode === 'held',
    pending,
    close,
    dismiss,
    reveal,
  };
}

/** Esc, unless a modal dialog is open (it owns Esc then). Shared with the community invite bubble. */
export function useEscape(active: boolean, onEscape: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      onEscape();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onEscape]);
}

/** WCAG 2.4.11: a control that receives focus under the bubble must not stay hidden behind it. */
function useStepAsideForFocus(active: boolean, bubble: RefObject<HTMLElement | null>, onCovered: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onFocus = (e: FocusEvent) => {
      const el = bubble.current;
      const target = e.target;
      if (!el || !(target instanceof Element) || el.contains(target)) return;
      const a = el.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      if (b.right > a.left && b.left < a.right && b.bottom > a.top && b.top < a.bottom) onCovered();
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, [active, bubble, onCovered]);
}

function NameRow({ kind, label, names }: { kind: 'buff' | 'nerf' | 'adjust'; label: string; names: string[] }) {
  if (!names.length) return null;
  const color = kind === 'buff' ? 'text-[#34D399]' : kind === 'nerf' ? 'text-[#FB7185]' : 'text-[#9CA3AF]';
  const shown = names.slice(0, MAX_NAMES).join(', ');
  const more = names.length - MAX_NAMES;
  return (
    <p className="text-[13px] leading-snug">
      <span className={`font-semibold ${color}`}>
        <TrendIcon dir={kind === 'buff' ? 'up' : kind === 'nerf' ? 'down' : 'adjust'} className="mr-1 inline-block h-[0.72em] w-[0.72em] -translate-y-px" />
        {label}:
      </span>{' '}
      <span className="text-[#D5D9E0]">
        {shown}
        {more > 0 ? ` +${more}` : ''}
      </span>
    </p>
  );
}

export function PatchUpdateBubble({
  update,
  hidden,
  onClose,
  onDismiss,
}: {
  update: PatchUpdate | null;
  hidden: boolean;
  /** Close button and "See the changes": seen */
  onClose: () => void;
  /** Esc or focus under it: hidden for the session, still unread */
  onDismiss: () => void;
}) {
  const { locale } = useLanguage();
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const visible = update !== null && !hidden;
  useEscape(visible, onDismiss);
  useStepAsideForFocus(visible, ref, onDismiss);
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
          ref={ref}
          key={`patch-update-${update.slug}-${update.at}`}
          role="dialog"
          aria-label={title}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          style={{ transformOrigin: 'bottom right' }}
          // Left of the corner column (Choncc, report, back to top: right 16-68px), pointing at Choncc
          className="max-sm:hidden fixed z-40 right-[76px] bottom-4 w-[min(340px,calc(100vw-92px))] rounded-[14px] bg-[#1C1F27] p-4 pr-10"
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
              <p className="text-[13px] leading-snug text-[#C9CDD4]">
                {counts || update.description || tx('See what changed in this patch.', 'Xem bản này thay đổi những gì.')}
              </p>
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
          {/* Tail pointing right at Choncc */}
          <span aria-hidden className="absolute -right-1.5 bottom-[18px] size-3 rotate-45 rounded-[2px] bg-[#1C1F27]" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
