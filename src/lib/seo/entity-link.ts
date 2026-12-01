/**
 * URL helpers for in-app entity links. The locale is fixed for the life of a page (switching
 * languages reloads), so it is read from the current pathname.
 */
import type { MouseEvent } from 'react';
import type { DetailEntityKind } from '../../components/details/detailTypes';
import { ACTIVE_SET } from '../../data/set-registry';
import { langFromPathname } from './site-config';
import { DETAIL_PARENT_TAB, buildSitePath } from './site-routes';

/** Entity detail URL for the selected locale and, for archived champions, set. */
export function entityHref(kind: DetailEntityKind, id: string): string {
  const lang = typeof window !== 'undefined' ? langFromPathname(window.location.pathname) : 'vi';
  const { pathname, fallbackDetail } = buildSitePath({
    lang,
    tab: DETAIL_PARENT_TAB[kind],
    detail: { kind, id },
  });
  // Entities without a public slug (e.g. summons) keep the legacy query form
  if (!fallbackDetail) return pathname;
  const set = kind === 'unit' && ACTIVE_SET.status === 'archive' ? `&set=${ACTIVE_SET.setNumber}` : '';
  return `${pathname}?detail=${kind}&id=${encodeURIComponent(id)}${set}`;
}

/** True when the browser should handle the click itself (new tab/window, download, …). */
export function isModifiedClick(e: MouseEvent): boolean {
  return e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;
}
