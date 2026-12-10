/**
 * /lien-he (VI) · /{lang}/contact: how to reach MetaTFT.cc (Telegram, email, the on-site report
 * form), the community channels and reader support (while SUPPORT_ENABLED). Contact details come from lib/legal-content.ts
 * and channels from lib/social-channels.ts, shared with the server-rendered page (page-seo.ts).
 * Flat: fill tiles and space, no borders.
 */
import React from 'react';
import { tx } from '../../lib/i18n/tx';
import { CONTACT_TELEGRAM_LABEL, CONTACT_TELEGRAM_URL, LEGAL_CONTACT_EMAIL, SUPPORT_ENABLED } from '../../lib/legal-content';
import { openSiteReport } from '../assistant/assistant-events';
import { FlagIcon } from '../common/ui-icons';
import { CommunityLinks, SocialMark } from '../support/community-links';
import { SupportActions } from '../support/SupportActions';

const tileClass =
  'flex min-w-0 items-center gap-3 rounded-[12px] bg-[#14161C] px-4 py-3.5 text-left hover:bg-[#1A1D24] transition-colors duration-200';

const MailMark: React.FC = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width={20} height={20} className="shrink-0 text-[#E9C86F]">
    <rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="currentColor" opacity=".3" />
    <path d="m4 7.5 8 5.5 8-5.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const TileText: React.FC<{ title: string; detail: string }> = ({ title, detail }) => (
  <span className="min-w-0">
    <span className="block text-[14px] font-semibold text-[#F3F4F6]">{title}</span>
    <span className="block truncate text-[13px] text-[#9CA3AF]">{detail}</span>
  </span>
);

export const ContactPage: React.FC = () => (
  <article className="max-w-[760px] mx-auto py-4">
    <header>
      <h1 className="font-tft-display text-[28px] leading-tight text-[#F3F4F6]">{tx('Contact', 'Liên hệ')}</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-[#C9CDD4]">
        {tx(
          'Feedback, bug reports, partnerships or questions about the data: message MetaTFT.cc on any channel below.',
          'Góp ý, báo lỗi, hợp tác hay hỏi về số liệu: nhắn MetaTFT.cc qua kênh nào bên dưới cũng được.'
        )}
      </p>
    </header>

    <section aria-label={tx('Contact channels', 'Kênh liên hệ')} className="mt-6 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
      <a href={CONTACT_TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className={tileClass}>
        <SocialMark id="telegram" size={20} />
        <TileText title="Telegram" detail={CONTACT_TELEGRAM_LABEL} />
      </a>
      <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className={tileClass}>
        <MailMark />
        <TileText title="Email" detail={LEGAL_CONTACT_EMAIL} />
      </a>
      <button type="button" onClick={openSiteReport} className={`${tileClass} cursor-pointer`}>
        <FlagIcon className="w-5 h-5 shrink-0 text-[#F28B82]" />
        <TileText title={tx('Report a problem', 'Báo lỗi / góp ý')} detail={tx('Send it right from the site', 'Gửi ngay trên web')} />
      </button>
    </section>

    <section className="mt-10">
      <h2 className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">{tx('Join the community', 'Tham gia cộng đồng')}</h2>
      <p className="mt-1 text-[14px] text-[#9CA3AF]">
        {tx('Daily comps, guides and new set news.', 'Đội hình mỗi ngày, hướng dẫn và tin mùa mới.')}
      </p>
      <CommunityLinks className="mt-3" />
    </section>

    {SUPPORT_ENABLED && (
      <section id="support" className="mt-10 scroll-mt-28">
        <h2 className="font-tft-display text-[20px] leading-tight text-[#F3F4F6]">{tx('Support MetaTFT.cc', 'Ủng hộ MetaTFT.cc')}</h2>
        <p className="mt-1 text-[14px] text-[#9CA3AF]">
          {tx(
            'MetaTFT.cc is free and ad-free. Optional support helps cover servers and match data.',
            'MetaTFT.cc miễn phí và không quảng cáo. Sự ủng hộ của bạn giúp duy trì máy chủ và dữ liệu trận đấu.'
          )}
        </p>
        <div className="mt-3">
          <SupportActions />
        </div>
      </section>
    )}
  </article>
);
