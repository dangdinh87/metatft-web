/**
 * Reader support buttons: Buy Me a Coffee for everyone, plus a MoMo QR for Vietnamese readers
 * (MoMo is a Vietnamese wallet). The QR opens in a small dialog: Esc / backdrop click close it and
 * focus returns to the button. SupportDialog is the footer's "Support" popup.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { SUPPORT_LINKS } from '../../lib/legal-content';
import { CloseIcon, CoffeeIcon, QrCodeIcon } from '../common/ui-icons';
import { track } from '../../lib/track';

const BTN =
  'inline-flex items-center gap-2 h-9 px-3.5 rounded-[8px] text-[13px] font-semibold whitespace-nowrap transition-colors';

/**
 * Small centred dialog: focus goes to the close button, Esc / backdrop click close it, page scroll is
 * locked while open and focus returns to whatever opened it.
 */
const DialogShell: React.FC<{ label: string; onClose: () => void; className?: string; children: React.ReactNode }> = ({
  label,
  onClose,
  className = 'max-w-[340px] p-3',
  children,
}) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={label} className={`relative w-full rounded-[10px] bg-[#16181F] shadow-2xl ${className}`}>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={tx('Close', 'Đóng')}
          className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-[#262A34] text-[#E4E7EC] inline-flex items-center justify-center"
        >
          <CloseIcon />
        </button>
        {children}
      </div>
    </div>,
    document.body
  );
};

const MomoQr: React.FC = () => (
  <>
    <img
      src={SUPPORT_LINKS.momoQr}
      alt={tx('MoMo QR — Nguyen Dang Dinh', 'Mã QR MoMo — Nguyễn Đăng Định')}
      width={623}
      height={1024}
      className="w-full h-auto max-h-[52vh] object-contain rounded-[8px]"
    />
    <p className="mt-2 text-center text-[12px] text-[#9CA3AF]">
      {tx('Scan with MoMo or any banking app', 'Quét bằng MoMo hoặc app ngân hàng bất kỳ')}
    </p>
  </>
);

const MomoQrDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <DialogShell label={tx('MoMo QR code', 'Mã QR MoMo')} onClose={onClose}>
    <MomoQr />
  </DialogShell>
);

/**
 * "Support MetaTFT.cc" popup (footer link, Định 11/12/2026): one line on why, Buy Me a Coffee, and on
 * the Vietnamese site the MoMo QR shown right away (no second dialog).
 */
export const SupportDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { locale } = useLanguage();
  return (
    <DialogShell label={tx('Support MetaTFT.cc', 'Ủng hộ MetaTFT.cc')} onClose={onClose} className="max-w-[380px] p-5">
      <h2 className="font-tft-display text-[22px] leading-tight text-[#F3F4F6]">{tx('Support MetaTFT.cc', 'Ủng hộ MetaTFT.cc')}</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-[#9CA3AF]">
        {tx(
          'MetaTFT.cc is free and ad-free. Optional support helps cover servers and match data.',
          'MetaTFT.cc miễn phí và không quảng cáo. Sự ủng hộ của bạn giúp duy trì máy chủ và dữ liệu trận đấu.'
        )}
      </p>
      <a
        href={SUPPORT_LINKS.buyMeACoffee}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track('support_coffee')}
        className={`${BTN} mt-4 w-full justify-center bg-[#D4A853]/15 text-[#F5D388] hover:bg-[#D4A853]/25`}
      >
        <CoffeeIcon className="w-4 h-4 shrink-0" />
        Buy Me a Coffee
      </a>
      {locale === 'vi' && (
        <div className="mt-4">
          <MomoQr />
        </div>
      )}
    </DialogShell>
  );
};

export const SupportActions: React.FC = () => {
  const { locale } = useLanguage();
  const [qrOpen, setQrOpen] = useState(false);
  const qrButton = useRef<HTMLButtonElement>(null);

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={SUPPORT_LINKS.buyMeACoffee}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track('support_coffee')}
        className={`${BTN} bg-[#D4A853]/15 text-[#F5D388] hover:bg-[#D4A853]/25`}
      >
        <CoffeeIcon className="w-4 h-4 shrink-0" />
        Buy Me a Coffee
      </a>
      {locale === 'vi' && (
        <button
          ref={qrButton}
          type="button"
          onClick={() => {
            track('support_momo');
            setQrOpen(true);
          }}
          className={`${BTN} bg-[#D82D8B]/15 text-[#F9A8D4] hover:bg-[#D82D8B]/25`}
        >
          <QrCodeIcon className="w-4 h-4 shrink-0" />
          MoMo
        </button>
      )}
      {qrOpen && (
        <MomoQrDialog
          onClose={() => {
            setQrOpen(false);
            qrButton.current?.focus();
          }}
        />
      )}
    </div>
  );
};
