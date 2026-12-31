import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { tx } from '../../lib/i18n/tx';
import { COPIED_MS } from '../../lib/ui/copy-text';
import { track } from '../../lib/track';
import { useInertBackground } from '../../lib/ui/use-inert-background';
import type { BoardUnit } from '../../types/tft';
import { hintStore } from '../primitives/hint-tooltip-store';
import { ButtonSpinner, LoadingStatus } from '../primitives/loading-states';
import { CheckIcon, CloseIcon, CopyIcon, ImportIcon, LinkIcon, ShareIcon } from './ui-icons';
import { ShareCardPreview } from './share-card-preview';

const BTN =
  'h-9 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-xs font-semibold text-[#E5E7EB] whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:cursor-default disabled:opacity-50 disabled:active:scale-100 motion-reduce:active:scale-100';
const BTN_PRIMARY = 'btn-primary h-9 px-3.5 text-xs disabled:cursor-default';
/** While it waits for the picture the button stays readable, spinner included; off for good, it fades like the others */
const primaryClass = (waiting: boolean) => `${BTN_PRIMARY} ${waiting ? 'disabled:opacity-80' : 'disabled:opacity-50'}`;

/** Phones hand the picture to another app (Zalo, Messenger…) through the system's share sheet; desktops paste it. */
function canSendPicture(): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare || !window.matchMedia('(pointer: coarse)').matches) return false;
  try {
    return navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}
const canCopyPicture = () => typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write);

export type SharePlace = 'list' | 'comp_page' | 'builder' | 'emblem_lab';

/**
 * "Chia sẻ" of a comp, everywhere (tier list, comp page, team builder): the share picture with what to do with it.
 * The parent wraps it in <AnimatePresence>.
 */
export const ShareCardDialog: React.FC<{
  title: string;
  units: readonly BoardUnit[];
  carryId?: string;
  imageUrl: string;
  fileName: string;
  linkUrl: string;
  linkCopied: boolean;
  onCopyLink: () => void;
  onClose: () => void;
  /** Where it was opened, for the counters */
  place: SharePlace;
  /** One more action of the page, e.g. the builder's "Chép mã game" */
  children?: React.ReactNode;
}> = ({ title, units, carryId, imageUrl, fileName, linkUrl, linkCopied, onCopyLink, onClose, place, children }) => {
  const [picture, setPicture] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  /** The picture is on screen but its bytes could not be read: saved by hand, the buttons stay off */
  const [unread, setUnread] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const waiting = !picture && !failed && !unread;
  const [copied, setCopied] = useState(false);
  const [sends] = useState(canSendPicture);
  const [copies] = useState(canCopyPicture);
  const panel = useRef<HTMLDivElement>(null);
  // Tab and screen readers stay in the dialog (portaled to <body>)
  useInertBackground(true);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    // Captured, so Escape closes this dialog only and not the full-screen comp under it
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      // Focus goes back to the button without its hint opening over the row
      hintStore.hush();
      before?.focus?.({ preventScroll: true });
    };
  }, [onClose]);

  // The <img> keeps the real address, so a long press can save it in in-app browsers; the buttons need the bytes,
  // read ahead because Safari only lets a tap copy or share what is already there
  const readPicture = async () => {
    try {
      const res = await fetch(imageUrl, { cache: 'force-cache' });
      const blob = await res.blob();
      if (!res.ok || blob.type !== 'image/png') throw new Error('not a picture');
      setPicture(blob);
    } catch {
      setUnread(true);
    }
  };

  const copyPicture = async () => {
    if (!picture) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': picture })]);
      track('share_image', { place, action: 'copy' });
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      savePicture();
    }
  };
  const savePicture = () => {
    if (!picture) return;
    const url = URL.createObjectURL(picture);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    track('share_image', { place, action: 'save' });
  };
  const sendPicture = async () => {
    if (!picture) return;
    try {
      await navigator.share({ files: [new File([picture], fileName, { type: 'image/png' })], title, text: linkUrl });
      track('share_image', { place, action: 'send' });
    } catch {
      /* closed the share sheet */
    }
  };

  const saveBtn = (
    <button type="button" onClick={savePicture} disabled={!picture} className={BTN}>
      <ImportIcon className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
      <span>{tx('Download image', 'Tải ảnh')}</span>
    </button>
  );

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-3 sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      onClick={onClose}
    >
      <motion.div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={tx('Share this comp', 'Chia sẻ đội hình')}
        className="max-h-[calc(100dvh-1.5rem)] w-full max-w-[760px] overflow-y-auto rounded-[10px] bg-[#181B22] p-3 outline-none sm:p-4"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="truncate text-[15px] font-semibold leading-tight text-[#F3F4F6]">{title}</h2>
          <LoadingStatus label={waiting ? tx('Creating image', 'Đang tạo ảnh') : picture ? tx('Image ready', 'Ảnh đã xong') : ''} />
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('Close', 'Đóng')}
            className="-mr-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <ShareCardPreview
          key={`${imageUrl}#${attempt}`}
          imageUrl={imageUrl}
          alt={title}
          units={units}
          carryId={carryId}
          failed={failed}
          onLoad={() => void readPicture()}
          onError={() => setFailed(true)}
        />

        {failed && (
          <p role="alert" className="mt-3 flex items-center justify-between gap-3 text-[13px] text-[#F3B4B4]">
            <span>{tx('The image could not be created. The link still works.', 'Chưa tạo được ảnh. Link vẫn dùng được.')}</span>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setAttempt((n) => n + 1);
              }}
              className={BTN}
            >
              {tx('Try again', 'Thử lại')}
            </button>
          </p>
        )}
        {unread && (
          <p role="status" className="mt-3 text-[13px] text-[#9CA3AF]">
            {tx('Press and hold or right-click the image to save it.', 'Nhấn giữ hoặc bấm chuột phải vào ảnh để lưu.')}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-end gap-1.5">
          {children}
          <button type="button" onClick={onCopyLink} className={BTN}>
            {linkCopied ? <CheckIcon className="h-3.5 w-3.5 text-[#F5A623]" /> : <LinkIcon className="h-3.5 w-3.5 text-[#9CA3AF]" />}
            <span>{linkCopied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}</span>
          </button>
          {saveBtn}
          {sends ? (
            <button type="button" onClick={() => void sendPicture()} disabled={!picture} aria-busy={waiting} className={primaryClass(waiting)}>
              {waiting ? <ButtonSpinner className="h-3.5 w-3.5" /> : <ShareIcon className="h-3.5 w-3.5" />}
              <span>{tx('Send image', 'Gửi ảnh')}</span>
            </button>
          ) : (
            copies && (
              <button type="button" onClick={() => void copyPicture()} disabled={!picture} aria-busy={waiting} className={primaryClass(waiting)}>
                {waiting ? <ButtonSpinner className="h-3.5 w-3.5" /> : copied ? <CheckIcon className="h-3.5 w-3.5" /> : <CopyIcon className="h-3.5 w-3.5" />}
                <span>{copied ? tx('Image copied', 'Đã chép ảnh') : tx('Copy image', 'Chép ảnh')}</span>
              </button>
            )
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
};
