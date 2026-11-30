/**
 * Reader support buttons: Buy Me a Coffee for everyone, plus a MoMo QR for Vietnamese readers
 * (MoMo is a Vietnamese wallet). The QR opens in a small dialog: Esc / backdrop click close it and
 * focus returns to the button.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { SUPPORT_LINKS } from '../../lib/legal-content';
import { CloseIcon, CoffeeIcon, QrCodeIcon } from '../common/ui-icons';

const BTN =
  'inline-flex items-center gap-2 h-9 px-3.5 rounded-[8px] text-[13px] font-semibold whitespace-nowrap transition-colors';

const MomoQrDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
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
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tx('MoMo QR code', 'Mã QR MoMo')}
        className="relative w-full max-w-[340px] rounded-[10px] bg-[#16181F] p-3 shadow-2xl"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={tx('Close', 'Đóng')}
          className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-[#262A34] text-[#E4E7EC] inline-flex items-center justify-center"
        >
          <CloseIcon />
        </button>
        <img
          src={SUPPORT_LINKS.momoQr}
          alt={tx('MoMo QR — Nguyen Dang Dinh', 'Mã QR MoMo — Nguyễn Đăng Định')}
          width={623}
          height={1024}
          className="w-full h-auto rounded-[8px]"
        />
        <p className="mt-2 text-center text-[12px] text-[#9CA3AF]">
          {tx('Scan with MoMo or any banking app', 'Quét bằng MoMo hoặc app ngân hàng bất kỳ')}
        </p>
      </div>
    </div>,
    document.body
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
        className={`${BTN} bg-[#D4A853]/15 text-[#F5D388] hover:bg-[#D4A853]/25`}
      >
        <CoffeeIcon className="w-4 h-4 shrink-0" />
        Buy Me a Coffee
      </a>
      {locale === 'vi' && (
        <button
          ref={qrButton}
          type="button"
          onClick={() => setQrOpen(true)}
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
