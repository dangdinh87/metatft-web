import type React from 'react';
import { isPbeActive } from '../../data/set-registry';
import { isModifiedClick } from '../seo/entity-link';
import { parseSitePath } from '../seo/site-routes';
import { keepViewFilters } from './keep-view-filters';
import { scrollBehavior } from './scroll-behavior';

/**
 * In-app navigation for same-document links. Opening /pbe switches the dataset in place (the
 * popstate below lets set-registry.ts pick the set from the URL). Links out of the PBE set do a
 * full navigation so the saved set choice decides, as on a fresh visit. The server and rank in view come along.
 */
export function followSiteLink(e: React.MouseEvent<HTMLAnchorElement>, href: string): void {
  if (isModifiedClick(e)) return;
  const target = parseSitePath(href.split(/[?#]/)[0]);
  if (!target || (isPbeActive() && !target.pbe)) return; // full navigation
  e.preventDefault();
  openSitePath(href);
}

function scrollToSection(id: string): boolean {
  const el = document.getElementById(id);
  el?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  return el !== null;
}

/** The section of a page whose code is still loading. Gives up when the reader moves on, or after three seconds. */
function waitForSection(id: string): void {
  const path = window.location.pathname;
  let tries = 0;
  const timer = window.setInterval(() => {
    tries += 1;
    const moved = window.location.pathname !== path || window.location.hash !== `#${id}`;
    if (moved || tries > 30 || scrollToSection(id)) window.clearInterval(timer);
  }, 100);
}

/** The same for a control that is no link (a search result) */
export function openSitePath(href: string): void {
  if (isPbeActive() && !parseSitePath(href.split(/[?#]/)[0])?.pbe) return window.location.assign(href);
  const next = keepViewFilters(href, window.location.search);
  if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== next) {
    window.history.pushState(null, '', next);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  const hash = href.includes('#') ? href.slice(href.indexOf('#') + 1) : '';
  // Section links (/legal#terms) scroll after the page renders; others go to the top
  window.setTimeout(() => {
    if (!hash || !scrollToSection(hash)) {
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
      if (hash) waitForSection(hash);
    }
  }, 60);
}
