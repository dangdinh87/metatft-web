import type React from 'react';
import { isPbeActive } from '../../data/set-registry';
import { isModifiedClick } from '../seo/entity-link';
import { parseSitePath } from '../seo/site-routes';
import { scrollBehavior } from './scroll-behavior';

/**
 * In-app navigation for same-document links. Opening /pbe switches the dataset in place (the
 * popstate below lets set-registry.ts pick the set from the URL). Links out of the PBE set do a
 * full navigation so the saved set choice decides, as on a fresh visit.
 */
export function followSiteLink(e: React.MouseEvent<HTMLAnchorElement>, href: string): void {
  if (isModifiedClick(e)) return;
  const target = parseSitePath(href.split(/[?#]/)[0]);
  if (!target || (isPbeActive() && !target.pbe)) return; // full navigation
  e.preventDefault();
  if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== href) {
    window.history.pushState(null, '', href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  const hash = href.includes('#') ? href.slice(href.indexOf('#') + 1) : '';
  // Section links (/legal#terms) scroll after the page renders; others go to the top
  window.setTimeout(() => {
    const el = hash ? document.getElementById(hash) : null;
    if (el) el.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    else window.scrollTo({ top: 0, behavior: scrollBehavior() });
  }, 60);
}
