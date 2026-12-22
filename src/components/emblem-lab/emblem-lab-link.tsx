/**
 * The way into Emblem Lab from the Team Builder, an emblem's item page and a trait page. A real link (crawlers, new
 * tabs) that a plain click follows inside the app, so the tool opens without reloading the site; the rank picked on
 * the page it leaves comes along (emblemLabHref). A way out of those pages, not their main action: a neutral
 * outlined button (DESIGN.md), 32px tall with a 44px touch area. It imports no emblem rules, so the pages that link
 * here do not load them.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { emblemLabHref } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { followSiteLink } from '../../lib/ui/follow-site-link';

export const EmblemLabLink: React.FC<{ emblemId?: string; children: React.ReactNode }> = ({ emblemId, children }) => {
  const { locale } = useLanguage();
  const setNumber = useActiveSetNumber();
  const href = emblemLabHref(locale, setNumber, typeof window === 'undefined' ? '' : window.location.search, emblemId);
  return (
    <a
      href={href}
      onClick={(e) => followSiteLink(e, href)}
      className="touch-hit inline-flex h-8 shrink-0 items-center rounded-[6px] border border-white/10 px-2.5 text-[12px] text-[#D1D5DB] transition-colors hover:border-white/25 hover:text-white"
    >
      {children}
    </a>
  );
};
