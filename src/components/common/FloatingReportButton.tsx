import React from 'react';
import { tx } from '../../lib/i18n/tx';
import { useTuckedOnScrollDown } from '../../lib/ui/use-tucked-on-scroll-down';
import { openSiteReport } from '../assistant/assistant-events';
import { FlagIcon } from './ui-icons';

/**
 * "Báo lỗi / góp ý" in the bottom-right stack, right above the Choncc button (Định 08/12: the report
 * form sat two clicks deep, on /lien-he or inside the chat). Always there on wide screens; on a phone it
 * tucks away while scrolling down like the other corner buttons. Back-to-top sits above it.
 */
export const FloatingReportButton: React.FC = () => {
  const tucked = useTuckedOnScrollDown();
  const label = tx('Report a problem', 'Báo lỗi / góp ý');
  return (
    <button
      type="button"
      onClick={openSiteReport}
      aria-label={label}
      title={label}
      tabIndex={tucked ? -1 : 0}
      // Phones: hidden, "Báo lỗi" stays in the footer (owner 14/12/2026: "ẩn … report, khá tốn diện tích")
      className={`max-sm:hidden fixed z-40 right-[22px] sm:right-[18px] bottom-[72px] grid size-11 place-items-center rounded-xl bg-[#1A1E26]/95 text-[#F28B82] backdrop-blur-sm cursor-pointer transition-[opacity,transform,background-color] duration-200 hover:bg-[#232834] ${
        tucked ? 'opacity-0 translate-y-2 pointer-events-none' : 'opacity-100 translate-y-0'
      }`}
    >
      <FlagIcon className="w-5 h-5" />
    </button>
  );
};
