/**
 * The way into Emblem Lab from the Team Builder, an emblem's item page and a trait page. A real link (crawlers, new
 * tabs) that a plain click follows inside the app, so the tool opens without reloading the site; the server and rank
 * of the page it leaves come along (emblemLabHref). A way out of those pages, not their main action: the site's
 * neutral filled button, 32px tall with a 44px touch area (an outline alone read as loose text there). It imports no
 * emblem rules, so the pages that link here do not load them.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { emblemLabHref } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { followSiteLink } from '../../lib/ui/follow-site-link';

export const EmblemLabLink: React.FC<{ emblemIds?: string | readonly string[]; children: React.ReactNode }> = ({ emblemIds, children }) => {
  const { locale } = useLanguage();
  const setNumber = useActiveSetNumber();
  const href = emblemLabHref(locale, setNumber, typeof window === 'undefined' ? '' : window.location.search, emblemIds);
  return (
    <a
      href={href}
      onClick={(e) => followSiteLink(e, href)}
      className="touch-hit inline-flex h-8 shrink-0 items-center rounded-[8px] bg-[#1F222B] px-3 text-[12px] font-semibold text-[#E5E7EB] transition-colors hover:bg-[#262A34] hover:text-white"
    >
      {children}
    </a>
  );
};
