/**
 * URL helpers for in-app entity links. The locale is fixed for the life of a page (switching
 * languages reloads), so it is read from the current pathname.
 */
import type { MouseEvent } from 'react';
import type { DetailEntityKind } from '../../components/details/detailTypes';
import { langFromPathname } from './site-config';
import { DETAIL_PARENT_TAB, buildSitePath } from './site-routes';

/** Pretty URL of an entity detail page in the current locale, e.g. "/ko/champions/ahri". */
export function entityHref(kind: DetailEntityKind, id: string): string {
  const lang = typeof window !== 'undefined' ? langFromPathname(window.location.pathname) : 'vi';
  const { pathname, fallbackDetail } = buildSitePath({
    lang,
    tab: DETAIL_PARENT_TAB[kind],
    detail: { kind, id },
  });
  // Entities without a public slug (e.g. summons) keep the legacy query form
  return fallbackDetail ? `${pathname}?detail=${kind}&id=${encodeURIComponent(id)}` : pathname;
}

/** True when the browser should handle the click itself (new tab/window, download, …). */
export function isModifiedClick(e: MouseEvent): boolean {
  return e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;
}
