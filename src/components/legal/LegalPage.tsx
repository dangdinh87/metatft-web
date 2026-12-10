/**
 * /legal: privacy policy, public player data, terms of use, data sources and contact, plus the support
 * block while SUPPORT_ENABLED. Copy lives in lib/legal-content.ts (shared with the server-rendered
 * version of this page): VI and EN only, so other locales mark the English text as such (lang="en").
 * Layout follows DESIGN.md detail pages: plain sections split by hairlines, no cards.
 */
import React, { useEffect } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import {
  CONTACT_TELEGRAM_LABEL,
  CONTACT_TELEGRAM_URL,
  LEGAL_CONTACT_EMAIL,
  LEGAL_UPDATED,
  SUPPORT_ENABLED,
  legalCopy,
} from '../../lib/legal-content';
import { SupportActions } from '../support/SupportActions';

/** Turns the contact email and Telegram handle inside a paragraph into links. */
function withContactLinks(text: string): React.ReactNode {
  const links: Array<{ label: string; href: string; external?: boolean }> = [
    { label: LEGAL_CONTACT_EMAIL, href: `mailto:${LEGAL_CONTACT_EMAIL}` },
    { label: CONTACT_TELEGRAM_LABEL, href: CONTACT_TELEGRAM_URL, external: true },
  ];
  const parts: React.ReactNode[] = [];
  let rest = text;
  for (;;) {
    const hit = links
      .map((l) => ({ ...l, at: rest.indexOf(l.label) }))
      .filter((l) => l.at >= 0)
      .sort((a, b) => a.at - b.at)[0];
    if (!hit) break;
    parts.push(rest.slice(0, hit.at));
    parts.push(
      <a
        key={parts.length}
        href={hit.href}
        {...(hit.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="text-[#F5D388] hover:underline"
      >
        {hit.label}
      </a>
    );
    rest = rest.slice(hit.at + hit.label.length);
  }
  parts.push(rest);
  return <>{parts}</>;
}

export const LegalPage: React.FC = () => {
  const { locale } = useLanguage();
  const copy = legalCopy(locale);
  // The policy text exists in Vietnamese and English; other locales read the English one
  const textLang = locale === 'vi' || locale === 'en' ? undefined : 'en';

  // Deep links (/legal#terms) land on their section after the page renders
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, []);

  return (
    <article className="max-w-[760px] mx-auto py-4">
      <header>
        {/* Title in the page locale (the policy text below is VI/EN only) */}
        <h1 className="font-tft-display text-[24px] text-[#F3F4F6]">{tx('Legal information', 'Thông tin pháp lý')}</h1>
        <p className="mt-1 text-[12px] text-[#8B919C]">{copy.updated(LEGAL_UPDATED)}</p>
        <nav aria-label={copy.toc} className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px]">
          {copy.sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors">
              {s.title}
            </a>
          ))}
          {SUPPORT_ENABLED && (
            <a href="#support" className="text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors">
              {tx('Support the site', 'Ủng hộ trang')}
            </a>
          )}
        </nav>
      </header>

      {copy.sections.map((s) => (
        <section key={s.id} id={s.id} lang={textLang} className="mt-8 pt-6 scroll-mt-28">
          <h2 className="text-[15px] font-semibold text-[#F3F4F6]">{s.title}</h2>
          <div className="mt-3 space-y-3 text-[14px] leading-relaxed text-[#C9CDD4]">
            {s.paragraphs.map((p, i) => (
              <p key={i}>{withContactLinks(p)}</p>
            ))}
          </div>
        </section>
      ))}

      {SUPPORT_ENABLED && (
        <section id="support" className="mt-8 pt-6 scroll-mt-28">
          <h2 className="text-[15px] font-semibold text-[#F3F4F6]">{tx('Support the site', 'Ủng hộ trang')}</h2>
          <p className="mt-3 text-[14px] leading-relaxed text-[#C9CDD4]">
            {tx(
              'MetaTFT.cc is free and ad-free. Optional support helps cover servers and match data.',
              'MetaTFT.cc miễn phí và không quảng cáo. Sự ủng hộ của bạn giúp duy trì máy chủ và dữ liệu trận đấu.'
            )}
          </p>
          <div className="mt-4">
            <SupportActions />
          </div>
        </section>
      )}
    </article>
  );
};
